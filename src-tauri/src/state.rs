use crate::config::{AppConfig, Platform};
use crate::overlay::{
    hide_overlay_async, hide_overlay_sync, show_overlay_async, show_overlay_sync,
    suspend_overlay_async,
};
use crate::win_focus;
use serde::Serialize;
use std::collections::HashMap;
use std::sync::{Arc, Mutex};
use std::thread;
use std::time::{Duration, Instant};
use tauri::AppHandle;

#[derive(Debug, Clone, Serialize)]
pub struct StatusSnapshot {
    pub phase: String,
    pub active_sessions: Vec<String>,
    pub overlay_visible: bool,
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
    sessions: HashMap<String, Instant>,
    debounce_until: Option<Instant>,
    overlay_visible: bool,
    show_pending: bool,
    pending_url: Option<String>,
    manual_pin: bool,
    pinned_hwnd: Option<isize>,
    focus_suppressed: bool,
    away_ticks: u8,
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
        Self {
            inner: Arc::new(Mutex::new(InnerState {
                config,
                sessions: HashMap::new(),
                debounce_until: None,
                overlay_visible: false,
                show_pending: false,
                pending_url: None,
                manual_pin: false,
                pinned_hwnd: None,
                focus_suppressed: false,
                away_ticks: 0,
                last_event: "ready".to_string(),
                last_error: None,
            })),
        }
    }

    pub fn get_config(&self) -> AppConfig {
        self.lock_state().config.clone()
    }

    pub fn get_pinned_hwnd(&self) -> Option<isize> {
        self.lock_state().pinned_hwnd
    }

    pub fn is_overlay_visible(&self) -> bool {
        self.lock_state().overlay_visible
    }

    pub fn should_still_show(&self) -> bool {
        let st = self.lock_state();
        if st.config.standalone_mode {
            return st.manual_pin;
        }
        if st.focus_suppressed {
            return false;
        }
        st.config.always_open
            || st.manual_pin
            || (st.config.enabled && !st.sessions.is_empty() && st.debounce_until.is_none())
    }

    pub fn mark_show_finished(&self) {
        self.lock_state().show_pending = false;
    }

    pub fn set_pending_url(&self, url: Option<String>) {
        self.lock_state().pending_url = url;
    }

    pub fn take_pending_url(&self) -> Option<String> {
        self.lock_state().pending_url.take()
    }

    pub fn capture_foreground_harness(&self) {
        if let Some(target) = win_focus::detect_harness_window() {
            let mut st = self.lock_state();
            st.pinned_hwnd = Some(target);
        }
    }

    pub fn update_config(&self, cfg: AppConfig) {
        let mut st = self.lock_state();
        st.config = cfg;
        if !st.config.pin_to_harness || st.config.standalone_mode {
            st.focus_suppressed = false;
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
            let act = if enabled {
                if !st.overlay_visible && !st.show_pending {
                    st.show_pending = true;
                    1 // show
                } else {
                    0
                }
            } else {
                // Locked to AI-only mode: drop manual_pin so overlay hides immediately if no AI session is busy
                st.manual_pin = false;
                if !st.config.standalone_mode && st.sessions.is_empty() && st.overlay_visible {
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

    pub fn set_enabled(&self, app: &AppHandle, enabled: bool) {
        let should_hide = {
            let mut st = self.lock_state();
            st.config.enabled = enabled;
            st.last_event = if enabled {
                "automation enabled".to_string()
            } else {
                "automation paused".to_string()
            };
            if !enabled {
                st.debounce_until = None;
                st.focus_suppressed = false;
                st.overlay_visible && !st.manual_pin && !st.config.always_open
            } else {
                false
            }
        };
        if should_hide {
            hide_overlay_async(app);
        }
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

    /// Three-state foreground check:
    /// - Some(true)  => pinned harness or VibeScroll itself is active
    /// - Some(false) => a different real application window is active
    /// - None        => transient OS UI (Alt+Tab switcher, Task View, taskbar) — keep current state!
    fn check_harness_foreground(st: &InnerState) -> Option<bool> {
        if st.config.standalone_mode || !st.config.pin_to_harness {
            return Some(true);
        }
        let Some(target) = st.pinned_hwnd else {
            return Some(true);
        };
        let fg = match win_focus::foreground_window() {
            Some(h) => h,
            None => return None,
        };
        // Check own process BEFORE calling GetWindowTextW/GetClassNameW to avoid WM_GETTEXT deadlock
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
            let now = Instant::now();
            if st.sessions.contains_key(&session) || st.sessions.len() < MAX_ACTIVE_SESSIONS {
                st.sessions.insert(session.clone(), now);
            }
            st.last_event = format!("busy-cold:{session}");
            st.debounce_until = None;
            if st.config.standalone_mode || !st.config.enabled || st.overlay_visible || st.show_pending {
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
            let now = Instant::now();
            let was_empty = st.sessions.is_empty();
            if st.sessions.contains_key(&session) || st.sessions.len() < MAX_ACTIVE_SESSIONS {
                st.sessions.insert(session.clone(), now);
            }
            st.last_event = format!("busy:{session}");

            if st.config.standalone_mode || !st.config.enabled {
                false
            } else if st.overlay_visible || st.show_pending {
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

            if st.config.standalone_mode {
                false
            } else if st.sessions.is_empty() {
                st.debounce_until = None;
                st.focus_suppressed = false;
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
            st.focus_suppressed = false;
            st.debounce_until = None;
            st.sessions.clear();
            if !st.config.standalone_mode && st.config.always_open {
                st.config.always_open = false;
                persist_cfg = Some(st.config.clone());
            }
            st.last_event = "manual:hide".to_string();
        }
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
            st.focus_suppressed = false;
            st.debounce_until = None;
            st.sessions.clear();
            if !st.config.standalone_mode && st.config.always_open {
                st.config.always_open = false;
                persist_cfg = Some(st.config.clone());
            }
            st.last_event = "manual:hide".to_string();
        }
        if let Some(cfg) = persist_cfg {
            let _ = crate::config::save_config(app, &cfg);
        }
        hide_overlay_async(app);
        self.snapshot()
    }

    pub fn toggle_overlay(&self, app: &AppHandle) -> StatusSnapshot {
        let visible = self.lock_state().overlay_visible;
        if visible {
            self.manual_hide(app)
        } else {
            self.manual_show(app, true)
        }
    }

    pub fn snapshot(&self) -> StatusSnapshot {
        let (
            phase,
            active_sessions,
            overlay_visible,
            manual_pin,
            enabled,
            platform,
            port,
            debounce_ms,
            pinned_hwnd,
            last_event,
            last_error,
        ) = {
            let st = self.lock_state();
            let phase = if !st.config.enabled && !st.config.always_open {
                "paused"
            } else if st.overlay_visible {
                if st.manual_pin || st.config.always_open {
                    "manual"
                } else {
                    "scrolling"
                }
            } else if st.focus_suppressed {
                "background"
            } else if st.debounce_until.is_some() && !st.sessions.is_empty() {
                "debouncing"
            } else {
                "idle"
            };

            let mut active_sessions: Vec<String> = st.sessions.keys().cloned().collect();
            active_sessions.sort();

            (
                phase.to_string(),
                active_sessions,
                st.overlay_visible,
                st.manual_pin,
                st.config.enabled,
                st.config.platform.clone(),
                st.config.port,
                st.config.debounce_ms,
                st.pinned_hwnd,
                st.last_event.clone(),
                st.last_error.clone(),
            )
        };

        // Run Win32 OpenProcess lookup outside the mutex to minimize lock hold time
        let pinned_process = pinned_hwnd.and_then(win_focus::window_process_name);

        StatusSnapshot {
            phase,
            active_sessions,
            overlay_visible,
            manual_pin,
            enabled,
            platform,
            port,
            debounce_ms,
            pinned_process,
            last_event,
            last_error,
        }
    }

    pub fn spawn_watchdog(&self, app: AppHandle) {
        let shared = self.clone();
        thread::spawn(move || loop {
            thread::sleep(Duration::from_millis(80));

            enum Action {
                None,
                Show,
                Hide,
                Suspend,
            }

            let action = {
                let mut st = shared.lock_state();
                let now = Instant::now();

                // Prune stale sessions if a harness crashed before sending /idle
                let stale_limit = Duration::from_secs(st.config.stale_timeout_secs);
                let before_len = st.sessions.len();
                st.sessions.retain(|_, ts| now.duration_since(*ts) < stale_limit);
                let pruned_to_empty = before_len > 0 && st.sessions.is_empty();

                if pruned_to_empty {
                    st.debounce_until = None;
                    st.focus_suppressed = false;
                    st.last_event = "timeout:stale-session".to_string();
                }

                if pruned_to_empty && st.overlay_visible && !st.manual_pin && !st.config.always_open {
                    Action::Hide
                } else {
                    // Check if debounce timer matured
                    if st.config.enabled && !st.sessions.is_empty() {
                        if let Some(deadline) = st.debounce_until {
                            if now >= deadline {
                                st.debounce_until = None;
                                st.focus_suppressed = !Self::is_harness_foreground(&st);
                            }
                        }
                    }

                    let wants_overlay = if st.config.standalone_mode {
                        st.manual_pin
                    } else {
                        st.config.always_open
                            || st.manual_pin
                            || (st.config.enabled
                                && !st.sessions.is_empty()
                                && st.debounce_until.is_none())
                    };

                    if wants_overlay {
                        match Self::check_harness_foreground(&st) {
                            None => {
                                // Alt+Tab or transient OS switcher active: do nothing!
                                Action::None
                            }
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
                                // Require 2 consecutive ticks (~300ms) on a real external app
                                // so quick Alt+Tab flicks never cause flicker or hide bugs.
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
            };

            match action {
                Action::Show => show_overlay_async(&app, false),
                Action::Hide => hide_overlay_async(&app),
                Action::Suspend => suspend_overlay_async(&app),
                Action::None => {}
            }
        });
    }
}
