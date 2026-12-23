use crate::config::{AppConfig, AppMode, Platform};
use crate::overlay::{
    hide_overlay_async, hide_overlay_sync, reassert_topmost_async, show_overlay_async,
    show_overlay_sync, suspend_overlay_async, sync_panes_async,
};
use crate::win_focus;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::sync::{Arc, Mutex};
use std::thread;
use std::time::{Duration, Instant};
use tauri::AppHandle;

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq, Hash)]
#[serde(rename_all = "kebab-case")]
pub enum PaneId {
    Instagram,
    Tiktok,
    Youtube,
    X,
    Friends,
}

impl PaneId {
    pub fn from_platform(p: Platform) -> Self {
        match p {
            Platform::Instagram | Platform::LegacyOther => PaneId::Instagram,
            Platform::Tiktok => PaneId::Tiktok,
            Platform::Youtube => PaneId::Youtube,
            Platform::X => PaneId::X,
        }
    }

    pub fn as_platform(self) -> Option<Platform> {
        match self {
            PaneId::Instagram => Some(Platform::Instagram),
            PaneId::Tiktok => Some(Platform::Tiktok),
            PaneId::Youtube => Some(Platform::Youtube),
            PaneId::X => Some(Platform::X),
            PaneId::Friends => None,
        }
    }

    pub fn from_id(s: &str) -> Option<Self> {
        match s {
            "friends" => Some(PaneId::Friends),
            other => Platform::from_id(other).map(PaneId::from_platform),
        }
    }

    pub fn id(self) -> &'static str {
        match self {
            PaneId::Instagram => "instagram",
            PaneId::Tiktok => "tiktok",
            PaneId::Youtube => "youtube",
            PaneId::X => "x",
            PaneId::Friends => "friends",
        }
    }

    pub fn all() -> [PaneId; 5] {
        [
            PaneId::Instagram,
            PaneId::Tiktok,
            PaneId::Youtube,
            PaneId::X,
            PaneId::Friends,
        ]
    }
}

#[derive(Debug, Clone, Serialize)]
pub struct StatusSnapshot {
    pub phase: String,
    pub mode: AppMode,
    pub active_sessions: Vec<String>,
    pub active_panes: Vec<PaneId>,
    pub audio_owner: Platform,
    pub overlay_visible: bool,
    pub boss_hidden: bool,
    pub exclusive_fullscreen: bool,
    pub manual_pin: bool,
    pub enabled: bool,
    pub platform: Platform,
    pub port: u16,
    pub debounce_ms: u64,
    pub pinned_process: Option<String>,
    pub last_event: String,
    pub last_error: Option<String>,
}

const MAX_ACTIVE_SESSIONS: usize = 64;

struct InnerState {
    config: AppConfig,
    active_panes: Vec<PaneId>,
    audio_owner: Platform,
    sessions: HashMap<String, Instant>,
    debounce_until: Option<Instant>,
    overlay_visible: bool,
    boss_hidden: bool,
    /// The user hid the player while the AI was working: stay away until it has finished.
    dismissed: bool,
    show_pending: bool,
    manual_pin: bool,
    pinned_hwnd: Option<isize>,
    focus_suppressed: bool,
    away_ticks: u8,
    last_fg_hwnd: Option<isize>,
    last_event: String,
    last_error: Option<String>,
}

#[derive(Clone)]
pub struct SharedState {
    inner: Arc<Mutex<InnerState>>,
}

impl SharedState {
    fn lock_state(&self) -> std::sync::MutexGuard<'_, InnerState> {
        self.inner.lock().unwrap_or_else(|e| e.into_inner())
    }

    pub fn new(config: AppConfig) -> Self {
        let initial_platform = config.platform;
        Self {
            inner: Arc::new(Mutex::new(InnerState {
                config,
                active_panes: vec![PaneId::from_platform(initial_platform)],
                audio_owner: initial_platform,
                sessions: HashMap::new(),
                debounce_until: None,
                overlay_visible: false,
                boss_hidden: false,
                dismissed: false,
                show_pending: false,
                manual_pin: false,
                pinned_hwnd: None,
                focus_suppressed: false,
                away_ticks: 0,
                last_fg_hwnd: None,
                last_event: "ready".to_string(),
                last_error: None,
            })),
        }
    }

    pub fn get_config(&self) -> AppConfig {
        self.lock_state().config.clone()
    }

    pub fn get_active_panes(&self) -> Vec<PaneId> {
        self.lock_state().active_panes.clone()
    }

    pub fn get_pinned_hwnd(&self) -> Option<isize> {
        self.lock_state().pinned_hwnd
    }

    /// The assigned controller button, while there is a visible player to control.
    pub fn active_gamepad_binding(&self) -> Option<crate::gamepad::Binding> {
        let st = self.lock_state();
        if !st.config.gamepad_enabled || !st.overlay_visible {
            return None;
        }
        crate::gamepad::Binding::parse(&st.config.gamepad_button)
    }

    pub fn is_overlay_visible(&self) -> bool {
        self.lock_state().overlay_visible
    }

    /// Single source of truth for whether the overlay window should be shown right now.
    fn wants_overlay_inner(st: &InnerState) -> bool {
        if st.boss_hidden {
            return false;
        }
        if st.config.mode == AppMode::Free {
            return st.manual_pin;
        }
        if st.focus_suppressed {
            return false;
        }
        st.config.always_open
            || st.manual_pin
            || (st.config.enabled
                && !st.dismissed
                && !st.sessions.is_empty()
                && st.debounce_until.is_none())
    }

    pub fn should_still_show(&self) -> bool {
        let st = self.lock_state();
        Self::wants_overlay_inner(&st)
    }

    pub fn mark_show_finished(&self) {
        self.lock_state().show_pending = false;
    }

    pub fn capture_foreground_harness(&self) {
        if !self.get_config().is_ai_mode() {
            return;
        }
        if let Some(target) = win_focus::detect_harness_window() {
            let mut st = self.lock_state();
            st.pinned_hwnd = Some(target);
        }
    }

    /// Atomic read-modify-sanitize-save under one mutex so rapid HUD & Settings writes never race.
    pub fn mutate_config<F>(&self, app: &AppHandle, mutator: F) -> Result<AppConfig, String>
    where
        F: FnOnce(&mut AppConfig),
    {
        let clean = {
            let mut st = self.lock_state();
            let mut draft = st.config.clone();
            mutator(&mut draft);
            let clean = draft.sanitized();

            // Keep active panes aligned with visible/connected platforms and user ordering
            let allowed: Vec<PaneId> = clean
                .switcher_platforms()
                .into_iter()
                .map(PaneId::from_platform)
                .collect();
            let had_friends = st.active_panes.contains(&PaneId::Friends);
            let mut next_panes: Vec<PaneId> = allowed
                .iter()
                .copied()
                .filter(|p| st.active_panes.contains(p))
                .collect();
            if had_friends && clean.friends_on() && next_panes.len() < 3 {
                next_panes.push(PaneId::Friends);
            }
            if !clean.multi_on() {
                next_panes.truncate(1);
            }
            if next_panes.is_empty() {
                next_panes.push(PaneId::from_platform(clean.platform));
            }
            st.active_panes = next_panes;
            if let Some(first_plat) = st.active_panes.iter().find_map(|p| p.as_platform()) {
                if !st.active_panes.contains(&PaneId::from_platform(st.audio_owner)) {
                    st.audio_owner = first_plat;
                }
            }

            if !clean.is_ai_mode() || !clean.pin_to_harness {
                st.focus_suppressed = false;
            }
            st.config = clean.clone();
            clean
        };

        crate::config::save_config(app, &clean)?;
        Ok(clean)
    }

    pub fn add_pane(&self, app: &AppHandle, pane: PaneId) -> Vec<PaneId> {
        let (panes, changed) = {
            let mut st = self.lock_state();
            if st.active_panes.contains(&pane)
                || st.active_panes.len() >= 3
                || !st.config.multi_on()
                || (pane == PaneId::Friends && !st.config.friends_on())
            {
                (st.active_panes.clone(), false)
            } else {
                let order: Vec<PaneId> = st
                    .config
                    .switcher_platforms()
                    .into_iter()
                    .map(PaneId::from_platform)
                    .collect();
                let mut next = st.active_panes.clone();
                next.push(pane);
                next.sort_by_key(|p| {
                    if *p == PaneId::Friends {
                        usize::MAX - 1
                    } else {
                        order.iter().position(|o| o == p).unwrap_or(usize::MAX)
                    }
                });
                st.active_panes = next.clone();
                st.last_event = format!("pane:add:{}", pane.id());
                (next, true)
            }
        };
        if changed {
            sync_panes_async(app);
        }
        panes
    }

    pub fn remove_pane(&self, app: &AppHandle, pane: PaneId) -> Vec<PaneId> {
        let (panes, changed, persist_primary) = {
            let mut st = self.lock_state();
            if st.active_panes.len() <= 1 || !st.active_panes.contains(&pane) {
                (st.active_panes.clone(), false, None)
            } else {
                st.active_panes.retain(|p| *p != pane);
                let mut persist = None;
                if let Some(first_plat) = st.active_panes.iter().find_map(|p| p.as_platform()) {
                    if pane.as_platform() == Some(st.audio_owner) {
                        st.audio_owner = first_plat;
                    }
                    if pane.as_platform() == Some(st.config.platform) {
                        st.config.platform = first_plat;
                        persist = Some(st.config.clone());
                    }
                }
                st.last_event = format!("pane:remove:{}", pane.id());
                (st.active_panes.clone(), true, persist)
            }
        };
        if let Some(cfg) = persist_primary {
            let _ = crate::config::save_config(app, &cfg);
        }
        if changed {
            sync_panes_async(app);
        }
        panes
    }

    pub fn switch_to_single_pane(&self, app: &AppHandle, pane: PaneId) {
        let persist_cfg = {
            let mut st = self.lock_state();
            if pane == PaneId::Friends && !st.config.friends_on() {
                return;
            }
            st.active_panes = vec![pane];
            st.last_event = format!("pane:{}", pane.id());
            if let Some(p) = pane.as_platform() {
                st.config.platform = p;
                st.audio_owner = p;
                Some(st.config.clone())
            } else {
                None
            }
        };
        if let Some(cfg) = persist_cfg {
            let _ = crate::config::save_config(app, &cfg);
        }
        sync_panes_async(app);
    }

    pub fn claim_audio(&self, app: &AppHandle, platform: Platform) {
        let pane = PaneId::from_platform(platform);
        let changed = {
            let mut st = self.lock_state();
            if st.active_panes.contains(&pane) && st.audio_owner != platform {
                st.audio_owner = platform;
                st.last_event = format!("audio:{}", platform.id());
                true
            } else {
                false
            }
        };
        if changed {
            crate::overlay::broadcast_audio_owner_async(app, platform);
        }
    }

    pub fn set_always_open(&self, app: &AppHandle, enabled: bool) {
        let (cfg_to_save, action) = {
            let mut st = self.lock_state();
            st.config.always_open = enabled;
            st.last_event = if enabled {
                "lock:open".to_string()
            } else {
                "lock:auto".to_string()
            };
            let act = if !st.config.is_ai_mode() {
                0
            } else if enabled {
                if !st.overlay_visible && !st.show_pending && !st.boss_hidden {
                    st.show_pending = true;
                    1 // show
                } else {
                    0
                }
            } else {
                st.manual_pin = false;
                if st.sessions.is_empty() && st.overlay_visible {
                    2 // hide
                } else {
                    0
                }
            };
            (st.config.clone(), act)
        };
        let _ = crate::config::save_config(app, &cfg_to_save);
        if action == 1 {
            show_overlay_async(app, false);
        } else if action == 2 {
            hide_overlay_async(app);
        }
    }

    pub fn set_error(&self, err: Option<String>) {
        let mut st = self.lock_state();
        st.last_error = err;
    }

    pub fn set_overlay_visible(&self, visible: bool) {
        let mut st = self.lock_state();
        st.overlay_visible = visible;
    }

    pub fn clear_manual_pin(&self) {
        let mut st = self.lock_state();
        st.manual_pin = false;
        st.focus_suppressed = false;
    }

    /// Global Boss-Key toggle: hides/mutes all active streams without altering config or active panes;
    /// pressing again restores the exact same streams.
    pub fn toggle_boss_hide(&self, app: &AppHandle) -> StatusSnapshot {
        let action = {
            let mut st = self.lock_state();
            if st.overlay_visible {
                st.boss_hidden = true;
                st.last_event = "boss:hide".to_string();
                1 // hide without clearing manual_pin or active_panes
            } else {
                st.boss_hidden = false;
                st.focus_suppressed = false;
                st.manual_pin = true;
                st.show_pending = true;
                st.last_event = "boss:show".to_string();
                2 // show without stealing game focus
            }
        };
        if action == 1 {
            crate::overlay::suspend_overlay_sync(app);
        } else {
            let _ = show_overlay_sync(app, false);
        }
        self.snapshot()
    }

    /// Shrinks the player into the floating mascot bubble. Playback state is kept exactly like
    /// the boss key does, so clicking the bubble restores the same streams.
    pub fn minimize_to_bubble(&self, app: &AppHandle) {
        {
            let mut st = self.lock_state();
            if !st.overlay_visible {
                return;
            }
            st.boss_hidden = true;
            st.last_event = "bubble:minimize".to_string();
        }
        crate::overlay::minimize_to_bubble_sync(app);
    }

    fn check_harness_foreground(st: &InnerState) -> Option<bool> {
        // A player the user opened themself stays, whichever window is in front
        if !st.config.is_ai_mode() || !st.config.pin_to_harness || st.manual_pin {
            return Some(true);
        }
        let Some(target) = st.pinned_hwnd else {
            return Some(true);
        };
        let fg = match win_focus::foreground_window() {
            Some(h) => h,
            None => return None,
        };
        if win_focus::is_own_window(fg) {
            return Some(true);
        }
        if win_focus::is_transient_os_switcher(fg) {
            return None;
        }
        if !win_focus::is_window_usable(target) {
            return Some(false);
        }
        Some(fg == target)
    }

    fn is_harness_foreground(st: &InnerState) -> bool {
        Self::check_harness_foreground(st).unwrap_or(true)
    }

    pub fn mark_busy_immediate(&self, app: &AppHandle, session: String) -> StatusSnapshot {
        self.capture_foreground_harness();
        let show_now = {
            let mut st = self.lock_state();
            if !st.config.is_ai_mode() || !st.config.enabled {
                return self.snapshot_locked(&st);
            }
            let now = Instant::now();
            if st.sessions.contains_key(&session) || st.sessions.len() < MAX_ACTIVE_SESSIONS {
                st.sessions.insert(session.clone(), now);
            }
            st.last_event = format!("busy-cold:{session}");
            st.debounce_until = None;
            st.boss_hidden = false;
            if st.overlay_visible || st.show_pending {
                false
            } else if Self::is_harness_foreground(&st) {
                st.focus_suppressed = false;
                st.show_pending = true;
                true
            } else {
                st.focus_suppressed = true;
                false
            }
        };
        if show_now {
            show_overlay_async(app, false);
        }
        self.snapshot()
    }

    pub fn mark_busy(&self, app: &AppHandle, session: String) -> StatusSnapshot {
        self.capture_foreground_harness();
        let show_now = {
            let mut st = self.lock_state();
            if !st.config.is_ai_mode() || !st.config.enabled {
                return self.snapshot_locked(&st);
            }
            let now = Instant::now();
            let was_empty = st.sessions.is_empty();
            if st.sessions.contains_key(&session) || st.sessions.len() < MAX_ACTIVE_SESSIONS {
                st.sessions.insert(session.clone(), now);
            }
            st.last_event = format!("busy:{session}");

            if st.boss_hidden || st.dismissed || st.overlay_visible || st.show_pending {
                false
            } else if st.config.debounce_ms == 0 {
                st.debounce_until = None;
                if Self::is_harness_foreground(&st) {
                    st.focus_suppressed = false;
                    st.show_pending = true;
                    true
                } else {
                    st.focus_suppressed = true;
                    false
                }
            } else {
                if was_empty || st.debounce_until.is_none() {
                    st.debounce_until = Some(now + Duration::from_millis(st.config.debounce_ms));
                }
                false
            }
        };

        if show_now {
            show_overlay_async(app, false);
        }
        self.snapshot()
    }

    pub fn mark_idle(&self, app: &AppHandle, session: Option<String>, clear_all: bool) -> StatusSnapshot {
        let should_hide = {
            let mut st = self.lock_state();
            if !st.config.is_ai_mode() {
                return self.snapshot_locked(&st);
            }
            if clear_all {
                st.sessions.clear();
                st.last_event = "idle:all".to_string();
            } else if let Some(sid) = session {
                st.sessions.remove(&sid);
                st.last_event = format!("idle:{sid}");
            } else {
                st.sessions.clear();
                st.last_event = "idle:default".to_string();
            }

            if st.sessions.is_empty() {
                st.debounce_until = None;
                st.focus_suppressed = false;
                st.dismissed = false;
                !st.manual_pin && !st.config.always_open
            } else {
                false
            }
        };

        if should_hide {
            hide_overlay_async(app);
        }
        self.snapshot()
    }

    pub fn manual_show_blocking(&self, app: &AppHandle, focus: bool) -> StatusSnapshot {
        self.capture_foreground_harness();
        {
            let mut st = self.lock_state();
            st.manual_pin = true;
            st.boss_hidden = false;
            st.dismissed = false;
            st.focus_suppressed = false;
            st.debounce_until = None;
            st.show_pending = true;
            st.last_event = "manual:show".to_string();
        }
        let _ = show_overlay_sync(app, focus);
        self.snapshot()
    }

    pub fn manual_hide_blocking(&self, app: &AppHandle) -> StatusSnapshot {
        let mut persist_cfg = None;
        {
            let mut st = self.lock_state();
            st.manual_pin = false;
            st.boss_hidden = false;
            st.focus_suppressed = false;
            st.debounce_until = None;
            st.dismissed = st.config.is_ai_mode() && !st.sessions.is_empty();
            st.sessions.clear();
            if st.config.is_ai_mode() && st.config.always_open {
                st.config.always_open = false;
                persist_cfg = Some(st.config.clone());
            }
            st.last_event = "manual:hide".to_string();
        }
        crate::bubble::take();
        if let Some(cfg) = persist_cfg {
            let _ = crate::config::save_config(app, &cfg);
        }
        hide_overlay_sync(app);
        self.snapshot()
    }

    pub fn manual_show(&self, app: &AppHandle, focus: bool) -> StatusSnapshot {
        self.capture_foreground_harness();
        {
            let mut st = self.lock_state();
            st.manual_pin = true;
            st.boss_hidden = false;
            st.dismissed = false;
            st.focus_suppressed = false;
            st.debounce_until = None;
            st.show_pending = true;
            st.last_event = "manual:show".to_string();
        }
        show_overlay_async(app, focus);
        self.snapshot()
    }

    pub fn manual_hide(&self, app: &AppHandle) -> StatusSnapshot {
        let mut persist_cfg = None;
        {
            let mut st = self.lock_state();
            st.manual_pin = false;
            st.boss_hidden = false;
            st.focus_suppressed = false;
            st.debounce_until = None;
            st.dismissed = st.config.is_ai_mode() && !st.sessions.is_empty();
            st.sessions.clear();
            if st.config.is_ai_mode() && st.config.always_open {
                st.config.always_open = false;
                persist_cfg = Some(st.config.clone());
            }
            st.last_event = "manual:hide".to_string();
        }
        crate::bubble::take();
        if let Some(cfg) = persist_cfg {
            let _ = crate::config::save_config(app, &cfg);
        }
        hide_overlay_async(app);
        self.snapshot()
    }

    fn snapshot_locked(&self, st: &InnerState) -> StatusSnapshot {
        let phase = if st.boss_hidden {
            "hidden"
        } else if st.overlay_visible {
            if st.config.mode == AppMode::Free || st.manual_pin || st.config.always_open {
                "manual"
            } else {
                "scrolling"
            }
        } else if st.config.is_ai_mode() && !st.config.enabled && !st.config.always_open {
            "paused"
        } else if st.focus_suppressed {
            "background"
        } else if st.debounce_until.is_some() && !st.sessions.is_empty() {
            "debouncing"
        } else {
            "idle"
        };

        let mut active_sessions: Vec<String> = st.sessions.keys().cloned().collect();
        active_sessions.sort();

        StatusSnapshot {
            phase: phase.to_string(),
            mode: st.config.mode,
            active_sessions,
            active_panes: st.active_panes.clone(),
            audio_owner: st.audio_owner,
            overlay_visible: st.overlay_visible,
            boss_hidden: st.boss_hidden,
            exclusive_fullscreen: false,
            manual_pin: st.manual_pin,
            enabled: st.config.enabled,
            platform: st.config.platform,
            port: st.config.port,
            debounce_ms: st.config.debounce_ms,
            pinned_process: None,
            last_event: st.last_event.clone(),
            last_error: st.last_error.clone(),
        }
    }

    pub fn snapshot(&self) -> StatusSnapshot {
        let (mut snap, pinned_hwnd) = {
            let st = self.lock_state();
            (self.snapshot_locked(&st), st.pinned_hwnd)
        };
        // Run Win32 lookups outside the mutex
        snap.pinned_process = pinned_hwnd.and_then(win_focus::window_process_name);
        snap.exclusive_fullscreen = win_focus::is_exclusive_fullscreen();
        snap
    }

    pub fn spawn_watchdog(&self, app: AppHandle) {
        let shared = self.clone();
        thread::spawn(move || loop {
            thread::sleep(Duration::from_millis(120));

            enum Action {
                None,
                Show,
                Hide,
                Suspend,
                ReassertTopmost,
            }

            let action = {
                let mut st = shared.lock_state();
                let now = Instant::now();

                if st.config.mode == AppMode::Free {
                    // In Free mode: keep overlay smoothly above borderless games whenever foreground changes
                    if st.overlay_visible && st.config.always_on_top && !st.boss_hidden {
                        let fg = win_focus::foreground_window();
                        if fg != st.last_fg_hwnd {
                            st.last_fg_hwnd = fg;
                            if let Some(h) = fg {
                                if !win_focus::is_own_window(h) && !win_focus::is_transient_os_switcher(h) {
                                    Action::ReassertTopmost
                                } else {
                                    Action::None
                                }
                            } else {
                                Action::None
                            }
                        } else {
                            Action::None
                        }
                    } else {
                        Action::None
                    }
                } else {
                    // AI Coding mode: stale session prune, debounce, and harness pinning
                    let stale_limit = Duration::from_secs(st.config.stale_timeout_secs);
                    let before_len = st.sessions.len();
                    st.sessions
                        .retain(|_, ts| now.duration_since(*ts) < stale_limit);
                    let pruned_to_empty = before_len > 0 && st.sessions.is_empty();

                    if pruned_to_empty {
                        st.debounce_until = None;
                        st.focus_suppressed = false;
                        st.dismissed = false;
                        st.last_event = "timeout:stale-session".to_string();
                    }

                    if pruned_to_empty
                        && st.overlay_visible
                        && !st.manual_pin
                        && !st.config.always_open
                    {
                        Action::Hide
                    } else {
                        if st.config.enabled && !st.sessions.is_empty() {
                            if let Some(deadline) = st.debounce_until {
                                if now >= deadline {
                                    st.debounce_until = None;
                                    st.focus_suppressed = !Self::is_harness_foreground(&st);
                                }
                            }
                        }

                        if Self::wants_overlay_inner(&st) {
                            match Self::check_harness_foreground(&st) {
                                None => Action::None,
                                Some(true) => {
                                    st.away_ticks = 0;
                                    st.focus_suppressed = false;
                                    if !st.overlay_visible && !st.show_pending {
                                        st.show_pending = true;
                                        Action::Show
                                    } else {
                                        Action::None
                                    }
                                }
                                Some(false) => {
                                    st.away_ticks = st.away_ticks.saturating_add(1);
                                    if st.away_ticks >= 3 {
                                        st.focus_suppressed = true;
                                        if st.overlay_visible {
                                            Action::Suspend
                                        } else {
                                            Action::None
                                        }
                                    } else {
                                        Action::None
                                    }
                                }
                            }
                        } else {
                            st.away_ticks = 0;
                            Action::None
                        }
                    }
                }
            };

            match action {
                Action::Show => show_overlay_async(&app, false),
                Action::Hide => hide_overlay_async(&app),
                Action::Suspend => suspend_overlay_async(&app),
                Action::ReassertTopmost => reassert_topmost_async(&app),
                Action::None => {}
            }
        });
    }
}
