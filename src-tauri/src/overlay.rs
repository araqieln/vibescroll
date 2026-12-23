use crate::config::{webview_profile_dir, AppConfig, Corner, Platform};
use crate::friends::{DmVideoItem, FriendsStore};
use crate::friends_sync::{collect_async, Collect};
use crate::state::{PaneId, SharedState};
use std::collections::HashMap;
use std::fs;
use std::sync::{Mutex, OnceLock};
use std::thread;
use std::time::{Duration, Instant};
use tauri::{
    AppHandle, Emitter, Manager, Monitor, PhysicalPosition, PhysicalSize, Rect, Url, Webview, WebviewBuilder, WebviewUrl, WebviewWindowBuilder, Window, WindowBuilder,
    WindowEvent,
};

pub const OVERLAY_LABEL: &str = "overlay";
pub const LOGIN_LABEL: &str = "login";
const FRIENDS_SLOT_LABELS: [&str; 2] = ["pane-friends-a", "pane-friends-b"];
/// One script for the page, split by topic. The parts share one scope, so their order matters.
const INJECT_JS: &str = concat!(
    include_str!("inject/01_state.js"),
    include_str!("inject/02_page.js"),
    include_str!("inject/03_stage_css.js"),
    include_str!("inject/04_splash.js"),
    include_str!("inject/05_stage.js"),
    include_str!("inject/06_comments.js"),
    include_str!("inject/07_transitions.js"),
    include_str!("inject/08_tiktok.js"),
    include_str!("inject/09_instagram.js"),
    include_str!("inject/10_youtube.js"),
    include_str!("inject/11_actions.js"),
    include_str!("inject/12_tabs.js"),
    include_str!("inject/13_friends.js"),
    include_str!("inject/14_mascot.js"),
    include_str!("inject/15_dock.js"),
    include_str!("inject/16_navigation.js"),
    include_str!("inject/17_lifecycle.js"),
);
const APP_ICON_PNG: &[u8] = include_bytes!("../icons/128x128.png");

/// Shared WebView2 browser arguments across ALL webviews (overlay panes + settings + login + sync).
/// WebView2 requires identical environment options whenever webviews share one data_directory.
/// Includes process/cache/background-networking caps to keep RAM & CPU minimal.
#[cfg(target_os = "windows")]
pub(crate) const BROWSER_ARGS: &str = "--disable-features=msWebOOUI,msPdfOOUI,msSmartScreenProtection,Translate,OptimizationHints,MediaRouter --disable-background-networking --disable-component-update --disable-extensions --disable-sync --autoplay-policy=no-user-gesture-required --renderer-process-limit=3 --disk-cache-size=67108864 --gpu-program-cache-size-kb=8192 --js-flags=--max-old-space-size=256";

const PARK_EVICT_AFTER: Duration = Duration::from_secs(45);

#[derive(Default)]
struct FriendsSlots {
    active_slot: usize,
    slot_urls: [Option<String>; 2],
}

static FRIENDS_SLOTS: OnceLock<Mutex<FriendsSlots>> = OnceLock::new();
static PARKED_AT: OnceLock<Mutex<HashMap<PaneId, Instant>>> = OnceLock::new();
static SWEEPER_STARTED: OnceLock<()> = OnceLock::new();

fn friends_slots() -> &'static Mutex<FriendsSlots> {
    FRIENDS_SLOTS.get_or_init(|| Mutex::new(FriendsSlots::default()))
}

fn parked_map() -> &'static Mutex<HashMap<PaneId, Instant>> {
    PARKED_AT.get_or_init(|| Mutex::new(HashMap::new()))
}

fn ensure_idle_sweeper(app: &AppHandle) {
    let handle = app.clone();
    SWEEPER_STARTED.get_or_init(|| {
        thread::spawn(move || loop {
            thread::sleep(Duration::from_secs(15));
            let due: Vec<PaneId> = {
                let map = parked_map().lock().unwrap_or_else(|e| e.into_inner());
                map.iter()
                    .filter(|(_, ts)| ts.elapsed() >= PARK_EVICT_AFTER)
                    .map(|(p, _)| *p)
                    .collect()
            };
            if due.is_empty() {
                continue;
            }
            let _guard = op_lock().lock().unwrap_or_else(|e| e.into_inner());
            let active = handle.state::<SharedState>().get_active_panes();
            let mut map = parked_map().lock().unwrap_or_else(|e| e.into_inner());
            for p in due {
                if active.contains(&p) {
                    map.remove(&p);
                    continue;
                }
                if map.get(&p).is_some_and(|ts| ts.elapsed() >= PARK_EVICT_AFTER) {
                    close_and_wait(&handle, pane_label(p));
                    map.remove(&p);
                }
            }
        });
    });
}

fn active_friends_webview(app: &AppHandle) -> Option<Webview> {
    let slot = friends_slots()
        .lock()
        .unwrap_or_else(|e| e.into_inner())
        .active_slot;
    app.get_webview(FRIENDS_SLOT_LABELS[slot])
        .or_else(|| app.get_webview(pane_label(PaneId::Friends)))
}

fn get_pane_webview(app: &AppHandle, pane: PaneId) -> Option<Webview> {
    if pane == PaneId::Friends {
        active_friends_webview(app)
    } else {
        app.get_webview(pane_label(pane))
    }
}

fn close_all_friends_webviews(app: &AppHandle) {
    close_and_wait(app, pane_label(PaneId::Friends));
    close_and_wait(app, FRIENDS_SLOT_LABELS[0]);
    close_and_wait(app, FRIENDS_SLOT_LABELS[1]);
    let mut slots = friends_slots().lock().unwrap_or_else(|e| e.into_inner());
    slots.active_slot = 0;
    slots.slot_urls = [None, None];
}

const EDGE_MARGIN_X: f64 = 16.0;
const EDGE_MARGIN_TOP: f64 = 16.0;
const EDGE_MARGIN_BOTTOM: f64 = 56.0;
const PANE_GAP: f64 = 2.0;

static OVERLAY_OP_LOCK: OnceLock<Mutex<()>> = OnceLock::new();

pub(crate) fn op_lock() -> &'static Mutex<()> {
    OVERLAY_OP_LOCK.get_or_init(|| Mutex::new(()))
}

fn pane_label(pane: PaneId) -> &'static str {
    match pane {
        PaneId::Instagram => "pane-instagram",
        PaneId::Tiktok => "pane-tiktok",
        PaneId::Youtube => "pane-youtube",
        PaneId::Friends => "pane-friends",
    }
}

fn percent_decode(input: &str) -> String {
    let bytes = input.as_bytes();
    let mut out = Vec::with_capacity(bytes.len());
    let mut i = 0;
    while i < bytes.len() {
        if bytes[i] == b'%' && i + 2 < bytes.len() {
            let h1 = (bytes[i + 1] as char).to_digit(16);
            let h2 = (bytes[i + 2] as char).to_digit(16);
            if let (Some(a), Some(b)) = (h1, h2) {
                out.push(((a << 4) | b) as u8);
                i += 3;
                continue;
            }
        } else if bytes[i] == b'+' {
            out.push(b' ');
            i += 1;
            continue;
        }
        out.push(bytes[i]);
        i += 1;
    }
    String::from_utf8_lossy(&out).to_string()
}

fn encode_base64(input: &[u8]) -> String {
    const TABLE: &[u8; 64] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    let mut out = String::with_capacity(((input.len() + 2) / 3) * 4);
    let mut i = 0;
    while i < input.len() {
        let b0 = input[i] as u32;
        let b1 = if i + 1 < input.len() { input[i + 1] as u32 } else { 0 };
        let b2 = if i + 2 < input.len() { input[i + 2] as u32 } else { 0 };
        let triple = (b0 << 16) | (b1 << 8) | b2;
        out.push(TABLE[((triple >> 18) & 0x3F) as usize] as char);
        out.push(TABLE[((triple >> 12) & 0x3F) as usize] as char);
        if i + 1 < input.len() {
            out.push(TABLE[((triple >> 6) & 0x3F) as usize] as char);
        } else {
            out.push('=');
        }
        if i + 2 < input.len() {
            out.push(TABLE[(triple & 0x3F) as usize] as char);
        } else {
            out.push('=');
        }
        i += 3;
    }
    out
}

fn logo_data_uri() -> &'static str {
    static CACHE: OnceLock<String> = OnceLock::new();
    CACHE.get_or_init(|| format!("data:image/png;base64,{}", encode_base64(APP_ICON_PNG)))
}

/// Monitor bounds in physical pixels.
#[derive(Debug, Clone, Copy)]
pub(crate) struct MonitorArea {
    pub x: i32,
    pub y: i32,
    pub w: i32,
    pub h: i32,
    pub scale: f64,
}

impl From<&Monitor> for MonitorArea {
    fn from(m: &Monitor) -> Self {
        Self {
            x: m.position().x,
            y: m.position().y,
            w: m.size().width as i32,
            h: m.size().height as i32,
            scale: m.scale_factor(),
        }
    }
}

/// Player window in physical pixels. Monitors can use different scale factors, so logical
/// coordinates would be converted with the wrong one while the window changes monitor.
#[derive(Debug, Clone, Copy, PartialEq)]
struct MultiPaneGeometry {
    width: u32,
    height: u32,
    x: i32,
    y: i32,
    scale: f64,
}

pub(crate) fn monitor_area_at(app: &AppHandle, x: i32, y: i32) -> Option<MonitorArea> {
    app.monitor_from_point(x as f64, y as f64)
        .ok()
        .flatten()
        .as_ref()
        .map(MonitorArea::from)
}

/// The monitor chosen in Settings. Falls back to the primary one while it is unplugged,
/// and to wherever the player already is when nothing was chosen.
fn configured_monitor(app: &AppHandle, cfg: &AppConfig) -> Option<Monitor> {
    if cfg.monitor.is_empty() {
        if let Some(m) = app
            .get_window(OVERLAY_LABEL)
            .and_then(|w| w.current_monitor().ok().flatten())
        {
            return Some(m);
        }
    } else if let Some(m) = app
        .available_monitors()
        .unwrap_or_default()
        .into_iter()
        .find(|m| m.name() == Some(&cfg.monitor))
    {
        return Some(m);
    }
    app.primary_monitor().ok().flatten()
}

fn compute_geometry(
    app: &AppHandle,
    cfg: &AppConfig,
    pane_count: usize,
    pinned_hwnd: Option<isize>,
) -> MultiPaneGeometry {
    // Follow the AI window only until the user picks a monitor
    let harness = if cfg.is_ai_mode() && cfg.pin_to_harness && cfg.monitor.is_empty() {
        pinned_hwnd.and_then(crate::win_focus::window_rect)
    } else {
        None
    };
    let area = harness
        .and_then(|r| monitor_area_at(app, (r.left + r.right) / 2, (r.top + r.bottom) / 2))
        .or_else(|| configured_monitor(app, cfg).as_ref().map(MonitorArea::from))
        .unwrap_or(MonitorArea {
            x: 0,
            y: 0,
            w: 1920,
            h: 1080,
            scale: 1.0,
        });
    place_player(cfg, pane_count, area, harness)
}

/// Sizes and positions the player inside `mon` (or inside the pinned harness window when it fits).
fn place_player(
    cfg: &AppConfig,
    pane_count: usize,
    mon: MonitorArea,
    harness: Option<crate::win_focus::WindowRect>,
) -> MultiPaneGeometry {
    let count = pane_count.clamp(1, 3) as f64;
    let scale = mon.scale;
    // Everything below is logical and relative to the monitor's top-left corner
    let (screen_w, screen_h) = (mon.w as f64 / scale, mon.h as f64 / scale);

    let raw_w = screen_w * (cfg.scale_percent as f64 / 100.0);
    let mut pane_w = raw_w.clamp(280.0, 480.0);
    let gap = if count > 1.0 { PANE_GAP } else { 0.0 };
    let max_total_w = (screen_w - EDGE_MARGIN_X * 2.0).max(320.0);
    let mut total_w = pane_w * count + gap * (count - 1.0);
    if total_w > max_total_w {
        pane_w = ((max_total_w - gap * (count - 1.0)) / count).max(240.0);
        total_w = pane_w * count + gap * (count - 1.0);
    }

    let max_h = (screen_h - EDGE_MARGIN_TOP - EDGE_MARGIN_BOTTOM).max(400.0);
    let height = (pane_w * 16.0 / 9.0).min(max_h * 0.86).min(840.0);

    let (area_x, area_y, area_w, area_h, pad_bottom) = harness
        .map(|r| {
            (
                (r.left - mon.x) as f64 / scale,
                (r.top - mon.y) as f64 / scale,
                r.width() as f64 / scale,
                r.height() as f64 / scale,
                20.0,
            )
        })
        .filter(|(_, _, w, h, _)| *w >= total_w + 40.0 && *h >= height + 40.0)
        .unwrap_or((0.0, 0.0, screen_w, screen_h, EDGE_MARGIN_BOTTOM));

    let (x, y) = match cfg.corner {
        Corner::BottomRight => (
            area_x + area_w - total_w - EDGE_MARGIN_X,
            area_y + area_h - height - pad_bottom,
        ),
        Corner::BottomLeft => (
            area_x + EDGE_MARGIN_X,
            area_y + area_h - height - pad_bottom,
        ),
        Corner::TopRight => (
            area_x + area_w - total_w - EDGE_MARGIN_X,
            area_y + EDGE_MARGIN_TOP,
        ),
        Corner::TopLeft => (area_x + EDGE_MARGIN_X, area_y + EDGE_MARGIN_TOP),
    };

    let clamped_x = x.clamp(4.0, (screen_w - total_w - 4.0).max(4.0));
    let clamped_y = y.clamp(4.0, (screen_h - height - 4.0).max(4.0));

    MultiPaneGeometry {
        width: (total_w * scale).round() as u32,
        height: (height * scale).round() as u32,
        x: mon.x + (clamped_x * scale).round() as i32,
        y: mon.y + (clamped_y * scale).round() as i32,
        scale,
    }
}

fn switcher_json(cfg: &AppConfig) -> String {
    let items: Vec<serde_json::Value> = cfg
        .switcher_platforms()
        .into_iter()
        .map(|p| {
            serde_json::json!({
                "id": p.id(),
                "label": p.label(),
                "url": p.feed_url(),
            })
        })
        .collect();
    serde_json::to_string(&items).unwrap_or_else(|_| "[]".to_string())
}

fn active_panes_json(panes: &[PaneId]) -> String {
    let ids: Vec<&str> = panes.iter().map(|p| p.id()).collect();
    serde_json::to_string(&ids).unwrap_or_else(|_| "[]".to_string())
}

/// Hidden pages keep their full caches by default; "low" lets WebView2 release them.
/// Visible panes always run at the normal level so scrolling stays smooth.
fn set_low_memory(wv: &Webview, low: bool) {
    #[cfg(target_os = "windows")]
    let _ = wv.with_webview(move |platform| unsafe {
        use webview2_com::Microsoft::Web::WebView2::Win32::{
            ICoreWebView2_19, COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_LOW,
            COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_NORMAL,
        };
        use windows_core::Interface;
        // Older WebView2 runtimes lack this interface; the hint is optional
        if let Ok(core) = platform
            .controller()
            .CoreWebView2()
            .and_then(|c| c.cast::<ICoreWebView2_19>())
        {
            let _ = core.SetMemoryUsageTargetLevel(if low {
                COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_LOW
            } else {
                COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_NORMAL
            });
        }
    });
}

/// Frees the garbage a feed page piles up while scrolling (about 2.5 MB per video on YouTube).
/// One long frame of roughly 50 ms, so the page asks for it only while the user is not scrolling.
fn collect_garbage(wv: &Webview) {
    #[cfg(target_os = "windows")]
    let _ = wv.with_webview(|platform| unsafe {
        use webview2_com::CallDevToolsProtocolMethodCompletedHandler as Done;
        if let Ok(core) = platform.controller().CoreWebView2() {
            let _ = core.CallDevToolsProtocolMethod(
                windows_core::w!("HeapProfiler.collectGarbage"),
                windows_core::w!("{}"),
                &Done::create(Box::new(|_, _| Ok(()))),
            );
        }
    });
}

fn friends_meta_json(app: &AppHandle) -> String {
    let snap = app.state::<FriendsStore>().snapshot();
    match &snap.current {
        Some(item) => friends_meta_for_item_json(item, snap.current_index, snap.total, snap.unread),
        None => "null".to_string(),
    }
}

fn ensure_host_window(
    app: &AppHandle,
    cfg: &AppConfig,
    geom: MultiPaneGeometry,
) -> Result<Window, String> {
    if let Some(win) = app.get_window(OVERLAY_LABEL) {
        return Ok(win);
    }

    let win = WindowBuilder::new(app, OVERLAY_LABEL)
        .title("VibeScroll")
        .inner_size(geom.width as f64 / geom.scale, geom.height as f64 / geom.scale)
        .position(geom.x as f64 / geom.scale, geom.y as f64 / geom.scale)
        .resizable(false)
        .maximizable(false)
        .shadow(false)
        .always_on_top(cfg.always_on_top)
        .decorations(!cfg.frameless)
        .skip_taskbar(cfg.is_ai_mode())
        .focused(false)
        .visible(false)
        .background_color(tauri::window::Color(0, 0, 0, 255))
        .build()
        .map_err(|e| format!("Failed to create overlay host window: {e}"))?;

    #[cfg(target_os = "windows")]
    if let Ok(hwnd) = win.hwnd() {
        crate::win_focus::apply_borderless_dark_chrome(hwnd.0 as isize, cfg.frameless);
    }

    let app_for_events = app.clone();
    win.on_window_event(move |event| match event {
        WindowEvent::CloseRequested { api, .. } => {
            api.prevent_close();
            let handle = app_for_events.clone();
            thread::spawn(move || {
                let shared = handle.state::<SharedState>();
                shared.manual_hide_blocking(&handle);
            });
        }
        WindowEvent::ScaleFactorChanged { .. } => {
            sync_panes_async(&app_for_events);
        }
        _ => {}
    });

    Ok(win)
}

fn friends_meta_for_item_json(item: &DmVideoItem, index: usize, total: usize, unread: usize) -> String {
    serde_json::json!({
        "id": item.id,
        "watched": item.watched,
        "sender": item.sender,
        "avatar": item.sender_avatar,
        "platform": item.platform.id(),
        "index": index + 1,
        "total": total,
        "unread": unread,
    })
    .to_string()
}

fn spawn_friends_slot(
    app: &AppHandle,
    host: &Window,
    slot_idx: usize,
    item: &DmVideoItem,
    cfg: &AppConfig,
    active_panes: &[PaneId],
    phys_x: i32,
    phys_w: u32,
    phys_h: u32,
    prewarm_hidden: bool,
) -> Result<Webview, String> {
    let label = FRIENDS_SLOT_LABELS[slot_idx];
    close_and_wait(app, label);
    let profile_dir = webview_profile_dir(app);
    let _ = fs::create_dir_all(&profile_dir);
    let friends_store = app.state::<FriendsStore>();
    let snap = friends_store.snapshot();
    let url = Url::parse(&item.url).map_err(|e| format!("Invalid DM URL: {e}"))?;
    let meta = friends_meta_for_item_json(
        item,
        snap.current_index,
        snap.total.max(1),
        snap.unread,
    );
    let start_hidden = prewarm_hidden || !app.state::<SharedState>().should_still_show();
    let boot = format!(
        "window.__VIBESCROLL_INIT__ = {{ panePlatform: \"friends\", friendsMode: true, friendsMeta: {}, friendsUnread: {}, visiblePlatforms: {}, activePanes: {}, isAudioOwner: true, aiMode: {}, updateReady: {}, saverMode: {}, multiStream: {}, friendsEnabled: {}, autoScroll: {}, unmuteOnShow: {}, alwaysOpen: {}, volume: {}, playbackRate: {}, accentHex: {:?}, language: {:?}, logoDataUri: {:?}, startHidden: {} }};\n{}",
        meta,
        friends_store.badge_count(),
        switcher_json(cfg),
        active_panes_json(active_panes),
        cfg.is_ai_mode(),
        crate::updates::is_ready(app),
        cfg.saver_mode,
        cfg.multi_on(),
        cfg.friends_on(),
        cfg.auto_scroll,
        cfg.unmute_on_show,
        cfg.always_open,
        cfg.volume,
        cfg.playback_rate,
        cfg.accent_hex(),
        cfg.language,
        logo_data_uri(),
        start_hidden,
        INJECT_JS
    );

    let app_for_nav = app.clone();
    let mut builder = WebviewBuilder::new(label, WebviewUrl::External(url))
        .data_directory(profile_dir)
        .background_color(tauri::window::Color(0, 0, 0, 255))
        .initialization_script(boot)
        .on_navigation(move |nav_url| {
            if nav_url.host_str() == Some("vibescroll.internal") {
                handle_internal_command(&app_for_nav, PaneId::Friends, &nav_url);
                return false;
            }
            true
        });

    #[cfg(target_os = "windows")]
    {
        builder = builder.additional_browser_args(BROWSER_ARGS);
    }

    let pos = if prewarm_hidden {
        PhysicalPosition::new(-4000, -4000)
    } else {
        PhysicalPosition::new(phys_x, 0)
    };
    let wv = host
        .add_child(builder, pos, PhysicalSize::new(phys_w, phys_h))
        .map_err(|e| format!("Failed to add child webview {label}: {e}"))?;
    let _ = wv.set_bounds(Rect {
        position: pos.into(),
        size: PhysicalSize::new(phys_w, phys_h).into(),
    });
    if prewarm_hidden {
        let _ = wv.hide();
    } else {
        let _ = wv.show();
    }
    Ok(wv)
}

fn ensure_friends_pingpong_webview(
    app: &AppHandle,
    host: &Window,
    cfg: &AppConfig,
    active_panes: &[PaneId],
    phys_x: i32,
    phys_w: u32,
    phys_h: u32,
) -> Result<Webview, String> {
    let friends_store = app.state::<FriendsStore>();
    let bounds = Rect {
        position: PhysicalPosition::new(phys_x, 0).into(),
        size: PhysicalSize::new(phys_w, phys_h).into(),
    };

    let Some(cur_item) = friends_store.current_item() else {
        // All caught up: tear down both video slots to free RAM and show local friends-done.html
        close_and_wait(app, FRIENDS_SLOT_LABELS[0]);
        close_and_wait(app, FRIENDS_SLOT_LABELS[1]);
        {
            let mut slots = friends_slots().lock().unwrap_or_else(|e| e.into_inner());
            slots.active_slot = 0;
            slots.slot_urls = [None, None];
        }
        let done_label = pane_label(PaneId::Friends);
        if let Some(existing) = app.get_webview(done_label) {
            let _ = existing.show();
            let _ = existing.set_bounds(bounds);
            return Ok(existing);
        }
        let profile_dir = webview_profile_dir(app);
        let _ = fs::create_dir_all(&profile_dir);
        let app_for_nav = app.clone();
        let mut builder = WebviewBuilder::new(done_label, WebviewUrl::App("friends-done.html".into()))
            .data_directory(profile_dir)
            .background_color(tauri::window::Color(0, 0, 0, 255))
            .on_navigation(move |nav_url| {
                if nav_url.host_str() == Some("vibescroll.internal") {
                    handle_internal_command(&app_for_nav, PaneId::Friends, &nav_url);
                    return false;
                }
                true
            });
        #[cfg(target_os = "windows")]
        {
            builder = builder.additional_browser_args(BROWSER_ARGS);
        }
        let wv = host
            .add_child(
                builder,
                PhysicalPosition::new(phys_x, 0),
                PhysicalSize::new(phys_w, phys_h),
            )
            .map_err(|e| format!("Failed to add friends-done webview: {e}"))?;
        let _ = wv.set_bounds(bounds);
        return Ok(wv);
    };

    // Close completion screen if it was up
    close_and_wait(app, pane_label(PaneId::Friends));

    let (hit_slot, cur_active) = {
        let slots = friends_slots().lock().unwrap_or_else(|e| e.into_inner());
        let hit = (0..2).find(|&i| {
            slots.slot_urls[i].as_deref() == Some(cur_item.url.as_str())
                && app.get_webview(FRIENDS_SLOT_LABELS[i]).is_some()
        });
        (hit, slots.active_slot)
    };

    let active_idx = if let Some(slot_i) = hit_slot {
        let other = 1 - slot_i;
        if let Some(prev_wv) = app.get_webview(FRIENDS_SLOT_LABELS[other]) {
            let _ = prev_wv.eval("window.__VIBESCROLL__?.pauseAndMute();");
            let _ = prev_wv.hide();
            let _ = prev_wv.set_bounds(Rect {
                position: PhysicalPosition::new(-4000, -4000).into(),
                size: PhysicalSize::new(1, 1).into(),
            });
        }
        let active_wv = app.get_webview(FRIENDS_SLOT_LABELS[slot_i]).unwrap();
        let _ = active_wv.set_bounds(bounds);
        let _ = active_wv.show();
        {
            let mut slots = friends_slots().lock().unwrap_or_else(|e| e.into_inner());
            slots.active_slot = slot_i;
        }
        slot_i
    } else {
        let target_i = cur_active;
        let _ = spawn_friends_slot(
            app,
            host,
            target_i,
            &cur_item,
            cfg,
            active_panes,
            phys_x,
            phys_w,
            phys_h,
            false,
        )?;
        {
            let mut slots = friends_slots().lock().unwrap_or_else(|e| e.into_inner());
            slots.active_slot = target_i;
            slots.slot_urls[target_i] = Some(cur_item.url.clone());
        }
        target_i
    };

    // Pre-warm the next video silently in the opposite slot so scrolling / clicking Watched swaps in 0ms
    let other_idx = 1 - active_idx;
    if let Some(next_item) = friends_store.peek_next_item() {
        if next_item.url != cur_item.url {
            let already_ready = {
                let slots = friends_slots().lock().unwrap_or_else(|e| e.into_inner());
                slots.slot_urls[other_idx].as_deref() == Some(next_item.url.as_str())
                    && app.get_webview(FRIENDS_SLOT_LABELS[other_idx]).is_some()
            };
            if !already_ready {
                if spawn_friends_slot(
                    app,
                    host,
                    other_idx,
                    &next_item,
                    cfg,
                    active_panes,
                    phys_x,
                    phys_w,
                    phys_h,
                    true,
                )
                .is_ok()
                {
                    let mut slots = friends_slots().lock().unwrap_or_else(|e| e.into_inner());
                    slots.slot_urls[other_idx] = Some(next_item.url);
                }
            }
        }
    } else {
        close_and_wait(app, FRIENDS_SLOT_LABELS[other_idx]);
        let mut slots = friends_slots().lock().unwrap_or_else(|e| e.into_inner());
        slots.slot_urls[other_idx] = None;
    }

    app.get_webview(FRIENDS_SLOT_LABELS[active_idx])
        .ok_or_else(|| "Active friends webview missing".to_string())
}

fn ensure_pane_webview(
    app: &AppHandle,
    host: &Window,
    pane: PaneId,
    cfg: &AppConfig,
    active_panes: &[PaneId],
    phys_x: i32,
    phys_w: u32,
    phys_h: u32,
) -> Result<Webview, String> {
    if pane == PaneId::Friends {
        return ensure_friends_pingpong_webview(app, host, cfg, active_panes, phys_x, phys_w, phys_h);
    }

    let label = pane_label(pane);
    let bounds = Rect {
        position: PhysicalPosition::new(phys_x, 0).into(),
        size: PhysicalSize::new(phys_w, phys_h).into(),
    };
    if let Some(existing) = app.get_webview(label) {
        parked_map()
            .lock()
            .unwrap_or_else(|e| e.into_inner())
            .remove(&pane);
        set_low_memory(&existing, false);
        let _ = existing.set_bounds(bounds);
        let _ = existing.show();
        return Ok(existing);
    }

    let profile_dir = webview_profile_dir(app);
    let _ = fs::create_dir_all(&profile_dir);
    let friends_store = app.state::<FriendsStore>();
    let unread = friends_store.badge_count();
    let platform = pane.as_platform().unwrap_or(Platform::Instagram);
    let url = Url::parse(platform.feed_url()).map_err(|e| format!("Invalid URL: {e}"))?;
    let boot = format!(
        "window.__VIBESCROLL_INIT__ = {{ panePlatform: {:?}, friendsMode: false, friendsMeta: null, friendsUnread: {}, visiblePlatforms: {}, activePanes: {}, isAudioOwner: true, aiMode: {}, updateReady: {}, saverMode: {}, multiStream: {}, friendsEnabled: {}, autoScroll: {}, unmuteOnShow: {}, alwaysOpen: {}, volume: {}, playbackRate: {}, accentHex: {:?}, language: {:?}, logoDataUri: {:?}, startHidden: {} }};\n{}",
        platform.id(),
        unread,
        switcher_json(cfg),
        active_panes_json(active_panes),
        cfg.is_ai_mode(),
        crate::updates::is_ready(app),
        cfg.saver_mode,
        cfg.multi_on(),
        cfg.friends_on(),
        cfg.auto_scroll,
        cfg.unmute_on_show,
        cfg.always_open,
        cfg.volume,
        cfg.playback_rate,
        cfg.accent_hex(),
        cfg.language,
        logo_data_uri(),
        !app.state::<SharedState>().should_still_show(),
        INJECT_JS
    );

    let app_for_nav = app.clone();
    let mut builder = WebviewBuilder::new(label, WebviewUrl::External(url))
        .data_directory(profile_dir)
        .background_color(tauri::window::Color(0, 0, 0, 255))
        .initialization_script(boot)
        .on_navigation(move |nav_url| {
            if nav_url.host_str() == Some("vibescroll.internal") {
                handle_internal_command(&app_for_nav, pane, &nav_url);
                return false;
            }
            true
        });

    #[cfg(target_os = "windows")]
    {
        builder = builder.additional_browser_args(BROWSER_ARGS);
    }

    let wv = host
        .add_child(
            builder,
            PhysicalPosition::new(phys_x, 0),
            PhysicalSize::new(phys_w, phys_h),
        )
        .map_err(|e| format!("Failed to add child webview {label}: {e}"))?;
    let _ = wv.set_bounds(bounds);
    let _ = wv.show();

    Ok(wv)
}

pub(crate) fn handle_internal_command(app: &AppHandle, source_pane: PaneId, nav_url: &Url) {
    let path = nav_url.path().to_string();
    let query = nav_url.query().unwrap_or("").to_string();
    let handle = app.clone();

    thread::spawn(move || {
        let shared = handle.state::<SharedState>();
        let q_param = |key: &str| -> Option<String> {
            query
                .split('&')
                .find_map(|p| p.strip_prefix(&format!("{key}=")))
                .map(percent_decode)
        };
        let dm_platform = || {
            q_param("p")
                .and_then(|s| Platform::from_id(&s))
                .filter(|p| matches!(p, Platform::Instagram | Platform::Tiktok))
        };

        match path.as_str() {
            "/open-settings" => {
                crate::show_settings_window(&handle);
            }
            "/hide-overlay" => {
                shared.manual_hide_blocking(&handle);
            }
            "/minimize" => {
                shared.minimize_to_bubble(&handle);
            }
            "/reload-pane" => {
                reload_pane(&handle, source_pane);
            }
            "/trim-memory" => {
                if shared.get_config().saver_mode {
                    if let Some(wv) = get_pane_webview(&handle, source_pane) {
                        collect_garbage(&wv);
                    }
                }
            }
            "/quit" => {
                crate::quit_app(&handle);
            }
            "/set-auto-scroll" => {
                let enabled = q_param("enabled")
                    .map(|v| v == "1" || v == "true")
                    .unwrap_or(true);
                let _ = shared.mutate_config(&handle, |c| c.auto_scroll = enabled);
                broadcast_flags_to_all(&handle);
            }
            "/set-volume" => {
                let level = q_param("level")
                    .and_then(|v| v.parse::<f32>().ok())
                    .unwrap_or(0.7)
                    .clamp(0.0, 1.0);
                let _ = shared.mutate_config(&handle, |c| c.volume = level);
            }
            "/set-speed" => {
                let rate = q_param("rate")
                    .and_then(|v| v.parse::<f32>().ok())
                    .unwrap_or(1.0);
                let clean = if rate >= 1.75 { 2.0 } else { 1.0 };
                let _ = shared.mutate_config(&handle, |c| c.playback_rate = clean);
                broadcast_flags_to_all(&handle);
            }
            "/set-always-open" => {
                let enabled = q_param("enabled")
                    .map(|v| v == "1" || v == "true")
                    .unwrap_or(false);
                shared.set_always_open(&handle, enabled);
                broadcast_flags_to_all(&handle);
            }
            "/set-platform" => {
                if let Some(target) = q_param("p").and_then(|s| PaneId::from_id(&s)) {
                    if target == PaneId::Friends {
                        prepare_friends_feed(&handle);
                    }
                    shared.switch_to_single_pane(&handle, target);
                }
            }
            "/add-pane" => {
                if let Some(target) = q_param("p").and_then(|s| PaneId::from_id(&s)) {
                    if target == PaneId::Friends {
                        prepare_friends_feed(&handle);
                    }
                    shared.add_pane(&handle, target);
                }
            }
            "/remove-pane" => {
                if let Some(target) = q_param("p").and_then(|s| PaneId::from_id(&s)) {
                    shared.remove_pane(&handle, target);
                }
            }
            "/dm-batch" => {
                if let (Some(p), Some(data)) = (dm_platform(), q_param("data")) {
                    crate::friends_sync::on_batch(&handle, p, &data);
                }
            }
            "/dm-collected" => {
                let ok = q_param("ok").as_deref() == Some("1");
                handle.state::<FriendsStore>().set_collect_result(ok, q_param("note").unwrap_or_default());
            }
            "/dm-watch-done" => {
                if let Some(p) = dm_platform() {
                    let ok = q_param("ok").as_deref() == Some("1");
                    let ids = q_param("ids").unwrap_or_default();
                    crate::friends_sync::on_watch_report(&handle, p, ok, q_param("note").unwrap_or_default(), &ids);
                }
            }
            "/friends-next" => {
                let store = handle.state::<FriendsStore>();
                store.step_next();
                reload_friends_pane_async(&handle);
            }
            "/friends-prev" => {
                let store = handle.state::<FriendsStore>();
                store.step_prev();
                reload_friends_pane_async(&handle);
            }
            "/friends-mark-watched" => {
                let store = handle.state::<FriendsStore>();
                if let Some(it) = store.current_item() {
                    store.mark_watched(&it.id);
                }
                store.step_next();
                broadcast_flags_to_all(&handle);
                reload_friends_pane_async(&handle);
            }
            // The video on screen has played long enough
            "/friends-seen" => {
                let id = q_param("id").unwrap_or_default();
                if handle.state::<FriendsStore>().mark_watched(&id) {
                    broadcast_flags_to_all(&handle);
                }
            }
            "/friends-refresh" => {
                collect_async(&handle, Collect::Latest);
            }
            "/friends-replay" => {
                let store = handle.state::<FriendsStore>();
                store.start_replay_all();
                reload_friends_pane_async(&handle);
            }
            "/claim-audio" => {
                if let Some(p) = source_pane.as_platform() {
                    shared.claim_audio(&handle, p);
                }
            }
            "/session" => {
                if q_param("state").as_deref() == Some("out") {
                    let _ = handle.emit("vibescroll:auth-needed", source_pane.id());
                }
            }
            _ => {}
        }
    });
}

fn sync_js_flags_on_webview(
    app: &AppHandle,
    wv: &Webview,
    pane: PaneId,
    cfg: &AppConfig,
    active_panes: &[PaneId],
    include_volume: bool,
) {
    let vol_field = if include_volume {
        format!("volume: {}, ", cfg.volume)
    } else {
        String::new()
    };
    let unread = app.state::<FriendsStore>().badge_count();
    let fmeta = if pane == PaneId::Friends {
        friends_meta_json(app)
    } else {
        "null".to_string()
    };
    let script = format!(
        "window.__VIBESCROLL__?.syncState({{ visiblePlatforms: {}, activePanes: {}, friendsUnread: {}, friendsMeta: {}, isAudioOwner: true, aiMode: {}, updateReady: {}, saverMode: {}, multiStream: {}, friendsEnabled: {}, autoScroll: {}, unmuteOnShow: {}, alwaysOpen: {}, {}playbackRate: {}, accentHex: {:?}, language: {:?} }});",
        switcher_json(cfg),
        active_panes_json(active_panes),
        unread,
        fmeta,
        cfg.is_ai_mode(),
        crate::updates::is_ready(app),
        cfg.saver_mode,
        cfg.multi_on(),
        cfg.friends_on(),
        cfg.auto_scroll,
        cfg.unmute_on_show,
        cfg.always_open,
        vol_field,
        cfg.playback_rate,
        cfg.accent_hex(),
        cfg.language
    );
    let _ = wv.eval(&script);
}

pub fn broadcast_flags_to_all(app: &AppHandle) {
    let shared = app.state::<SharedState>();
    let cfg = shared.get_config();
    crate::bubble::set_unread(cfg.friends_on() && app.state::<FriendsStore>().badge_count() > 0);
    let active_panes = shared.get_active_panes();
    for p in &active_panes {
        if let Some(wv) = get_pane_webview(app, *p) {
            sync_js_flags_on_webview(app, &wv, *p, &cfg, &active_panes, false);
        }
    }
}

pub fn broadcast_audio_owner_async(_app: &AppHandle, _owner: Platform) {}

/// Safely closes a child webview and waits until Tauri removes it from the registry
/// so a subsequent `ensure_pane_webview` never grabs a dying webview handle.
/// IMPORTANT: Never call on the main thread (always run inside a worker thread under `op_lock`).
pub(crate) fn close_and_wait(app: &AppHandle, label: &str) {
    if let Some(wv) = app.get_webview(label) {
        let _ = wv.eval("window.__VIBESCROLL__?.pauseAndMute();");
        let _ = wv.close();
        for _ in 0..50 {
            if app.get_webview(label).is_none() {
                break;
            }
            thread::sleep(Duration::from_millis(20));
        }
    }
}

/// The user opened Friends: start at the newest unwatched video and collect the ones the watch noticed.
fn prepare_friends_feed(app: &AppHandle) {
    app.state::<FriendsStore>().start_visit();
    collect_async(app, Collect::Noticed);
}

/// Refresh button: recreates the pane so the site serves a brand-new feed behind the loading screen.
/// A fresh page also drops everything the old one had accumulated in memory.
fn reload_pane(app: &AppHandle, pane: PaneId) {
    if pane == PaneId::Friends {
        collect_async(app, Collect::Latest);
        return;
    }
    {
        let _guard = op_lock().lock().unwrap_or_else(|e| e.into_inner());
        close_and_wait(app, pane_label(pane));
    }
    sync_panes_async(app);
}

/// Transitions the Friends pane cleanly to the current DM video (using 0ms ping-pong swap when pre-warmed).
pub fn reload_friends_pane_async(app: &AppHandle) {
    let handle = app.clone();
    thread::spawn(move || {
        let _guard = op_lock().lock().unwrap_or_else(|e| e.into_inner());
        let shared = handle.state::<SharedState>();
        let active_panes = shared.get_active_panes();
        if !active_panes.contains(&PaneId::Friends) {
            return;
        }
        let Some(host) = handle.get_window(OVERLAY_LABEL) else {
            return;
        };
        let cfg = shared.get_config();
        let pinned_hwnd = shared.get_pinned_hwnd();
        let visible = shared.is_overlay_visible();
        let geom = compute_geometry(&handle, &cfg, active_panes.len(), pinned_hwnd);
        let _ = reconcile_panes_locked(&handle, &host, &cfg, &active_panes, geom, visible, false);
    });
}

fn reconcile_panes_locked(
    app: &AppHandle,
    host: &Window,
    cfg: &AppConfig,
    active_panes: &[PaneId],
    geom: MultiPaneGeometry,
    visible: bool,
    sync_volume: bool,
) -> Result<(), String> {
    ensure_idle_sweeper(app);

    // 1. Park inactive platform panes hidden & muted for instant <45s switching, then evict idle ones to save RAM.
    //    Close Friends ping-pong slots immediately whenever leaving the Friends tab.
    for candidate in PaneId::all() {
        if active_panes.contains(&candidate) {
            continue;
        }
        if candidate == PaneId::Friends {
            close_all_friends_webviews(app);
        } else if cfg.saver_mode {
            close_and_wait(app, pane_label(candidate));
            parked_map()
                .lock()
                .unwrap_or_else(|e| e.into_inner())
                .remove(&candidate);
        } else if let Some(wv) = app.get_webview(pane_label(candidate)) {
            let _ = wv.eval("window.__VIBESCROLL__?.pauseAndMute();");
            let _ = wv.hide();
            let _ = wv.set_bounds(Rect {
                position: PhysicalPosition::new(-4000, -4000).into(),
                size: PhysicalSize::new(1, 1).into(),
            });
            set_low_memory(&wv, true);
            parked_map()
                .lock()
                .unwrap_or_else(|e| e.into_inner())
                .entry(candidate)
                .or_insert_with(Instant::now);
        }
    }

    // 2. Resize & position host window
    let _ = host.set_resizable(false);
    let _ = host.set_maximizable(false);
    let _ = host.set_skip_taskbar(cfg.is_ai_mode());
    let want_topmost = cfg.always_on_top || (cfg.is_ai_mode() && cfg.pin_to_harness);
    let _ = host.set_always_on_top(want_topmost);
    // Position first: entering a monitor with another scale factor makes Windows resize the window
    let _ = host.set_position(PhysicalPosition::new(geom.x, geom.y));
    let _ = host.set_size(PhysicalSize::new(geom.width, geom.height));

    #[cfg(target_os = "windows")]
    {
        let frameless = cfg.frameless;
        let host_for_style = host.clone();
        if let Ok(hwnd) = host.hwnd() {
            crate::hotkey::set_overlay_state(true, hwnd.0 as isize);
        }
        let _ = app.run_on_main_thread(move || {
            if let Ok(hwnd) = host_for_style.hwnd() {
                crate::win_focus::apply_borderless_dark_chrome(hwnd.0 as isize, frameless);
            }
        });
    }

    let scale = host.scale_factor().unwrap_or(1.0);
    let inner_phys = host
        .inner_size()
        .unwrap_or(PhysicalSize::new(geom.width, geom.height));
    let total_w = inner_phys.width.max(1);
    let total_h = inner_phys.height.max(1);
    let count = active_panes.len().max(1) as u32;
    let gap_px = if count > 1 {
        (PANE_GAP * scale).round().max(1.0) as u32
    } else {
        0
    };
    let usable_w = total_w.saturating_sub(gap_px * (count - 1));
    let base_pane_w = (usable_w / count).max(1);

    // 3. Ensure active panes sequentially (never create WebView2 instances in parallel)
    for (idx, pane) in active_panes.iter().copied().enumerate() {
        let i = idx as u32;
        let phys_x = (i * (base_pane_w + gap_px)) as i32;
        let phys_w = if i == count - 1 {
            total_w.saturating_sub(phys_x as u32).max(1)
        } else {
            base_pane_w
        };
        let wv = ensure_pane_webview(
            app,
            host,
            pane,
            cfg,
            active_panes,
            phys_x,
            phys_w,
            total_h,
        )?;
        sync_js_flags_on_webview(app, &wv, pane, cfg, active_panes, sync_volume);
        if visible {
            let resume_js = format!(
                "window.__VIBESCROLL__?.resumePlayback({});",
                cfg.unmute_on_show
            );
            let _ = wv.eval(&resume_js);
        }
    }

    Ok(())
}

pub fn show_overlay_sync(app: &AppHandle, focus: bool) -> Result<(), String> {
    let _guard = op_lock().lock().unwrap_or_else(|e| e.into_inner());
    let shared = app.state::<SharedState>();

    if !shared.should_still_show() {
        shared.mark_show_finished();
        return Ok(());
    }

    let cfg = shared.get_config();
    let active_panes = shared.get_active_panes();
    let pinned_hwnd = shared.get_pinned_hwnd();
    let geom = compute_geometry(app, &cfg, active_panes.len(), pinned_hwnd);

    let host = match ensure_host_window(app, &cfg, geom) {
        Ok(w) => w,
        Err(err) => {
            shared.set_error(Some(err.clone()));
            shared.mark_show_finished();
            return Err(err);
        }
    };

    if let Err(err) =
        reconcile_panes_locked(app, &host, &cfg, &active_panes, geom, false, false)
    {
        shared.set_error(Some(err.clone()));
        shared.mark_show_finished();
        return Err(err);
    }

    if !shared.should_still_show() {
        for p in &active_panes {
            if let Some(wv) = get_pane_webview(app, *p) {
                let _ = wv.eval("window.__VIBESCROLL__?.pauseAndMute();");
                let _ = wv.hide();
            }
        }
        let _ = host.hide();
        shared.set_overlay_visible(false);
        shared.mark_show_finished();
        return Ok(());
    }

    // Coming back from the bubble: start at its rectangle and grow into place
    let bubble = crate::bubble::take().map(|(rect, _)| rect);
    #[cfg(target_os = "windows")]
    if let (Some(b), Ok(hwnd)) = (bubble, host.hwnd()) {
        crate::win_focus::set_window_rect(hwnd.0 as isize, (b.x, b.y, b.size, b.size));
    }
    let _ = host.unminimize();
    if let Err(e) = host.show() {
        shared.mark_show_finished();
        return Err(format!("Failed to show overlay: {e}"));
    }
    #[cfg(target_os = "windows")]
    {
        let frameless = cfg.frameless;
        let host_for_style = host.clone();
        if let Ok(hwnd) = host.hwnd() {
            crate::hotkey::set_overlay_state(true, hwnd.0 as isize);
        }
        let _ = app.run_on_main_thread(move || {
            if let Ok(hwnd) = host_for_style.hwnd() {
                crate::win_focus::apply_borderless_dark_chrome(hwnd.0 as isize, frameless);
            }
        });
    }
    if focus {
        let _ = host.set_focus();
    }

    for p in &active_panes {
        if let Some(wv) = get_pane_webview(app, *p) {
            set_low_memory(&wv, false);
            let _ = wv.show();
            sync_js_flags_on_webview(app, &wv, *p, &cfg, &active_panes, false);
            let resume_js = format!(
                "window.__VIBESCROLL__?.resumePlayback({});",
                cfg.unmute_on_show
            );
            let _ = wv.eval(&resume_js);
        }
    }
    #[cfg(target_os = "windows")]
    if let (Some(b), Ok(hwnd)) = (bubble, host.hwnd()) {
        crate::win_focus::animate_window_rect(
            hwnd.0 as isize,
            (b.x, b.y, b.size, b.size),
            (geom.x, geom.y, geom.width as i32, geom.height as i32),
        );
    }

    shared.set_overlay_visible(true);
    shared.mark_show_finished();
    shared.set_error(None);
    Ok(())
}

pub fn hide_overlay_sync(app: &AppHandle) {
    hide_overlay_internal(app, true);
}

pub fn suspend_overlay_sync(app: &AppHandle) {
    hide_overlay_internal(app, false);
}

pub fn suspend_overlay_async(app: &AppHandle) {
    let app_handle = app.clone();
    thread::spawn(move || {
        hide_overlay_internal(&app_handle, false);
    });
}

fn hide_overlay_internal(app: &AppHandle, clear_manual: bool) {
    let _guard = op_lock().lock().unwrap_or_else(|e| e.into_inner());
    for p in PaneId::all() {
        if let Some(wv) = get_pane_webview(app, p) {
            let _ = wv.eval("window.__VIBESCROLL__?.pauseAndMute();");
            let _ = wv.hide();
            set_low_memory(&wv, true);
        }
    }
    for slot_label in FRIENDS_SLOT_LABELS {
        if let Some(wv) = app.get_webview(slot_label) {
            let _ = wv.eval("window.__VIBESCROLL__?.pauseAndMute();");
            let _ = wv.hide();
        }
    }
    if let Some(host) = app.get_window(OVERLAY_LABEL) {
        let _ = host.hide();
    }
    crate::hotkey::set_overlay_state(false, 0);
    let shared = app.state::<SharedState>();
    shared.set_overlay_visible(false);
    shared.mark_show_finished();
    if clear_manual {
        shared.clear_manual_pin();
    }
}

/// Where the bubble was last left, valid while the player still belongs to the same corner and monitor.
static BUBBLE_SPOT: Mutex<Option<(i32, i32, Corner, String)>> = Mutex::new(None);

/// Shrinks the player into the floating mascot bubble. Call through `SharedState::minimize_to_bubble`.
pub fn minimize_to_bubble_sync(app: &AppHandle) {
    let cfg = app.state::<SharedState>().get_config();
    let mut spot = None;
    if let Some(host) = app.get_window(OVERLAY_LABEL) {
        let _guard = op_lock().lock().unwrap_or_else(|e| e.into_inner());
        if let (Ok(pos), Ok(size)) = (host.outer_position(), host.outer_size()) {
            let scale = host.scale_factor().unwrap_or(1.0);
            let (w, h) = (size.width as i32, size.height as i32);
            let side = (crate::bubble::DIAMETER * scale).round() as i32;
            let remembered = BUBBLE_SPOT
                .lock()
                .unwrap_or_else(|e| e.into_inner())
                .clone()
                .filter(|(_, _, corner, monitor)| *corner == cfg.corner && *monitor == cfg.monitor);
            let (x, y) = match (remembered, cfg.corner) {
                (Some((x, y, _, _)), _) => (x, y),
                (None, Corner::BottomRight) => (pos.x + w - side, pos.y + h - side),
                (None, Corner::BottomLeft) => (pos.x, pos.y + h - side),
                (None, Corner::TopRight) => (pos.x + w - side, pos.y),
                (None, Corner::TopLeft) => (pos.x, pos.y),
            };
            for p in PaneId::all() {
                if let Some(wv) = get_pane_webview(app, p) {
                    let _ = wv.eval("window.__VIBESCROLL__?.pauseAndMute();");
                }
            }
            #[cfg(target_os = "windows")]
            if let Ok(hwnd) = host.hwnd() {
                crate::win_focus::animate_window_rect(
                    hwnd.0 as isize,
                    (pos.x, pos.y, w, h),
                    (x, y, side, side),
                );
            }
            spot = Some((x, y, scale));
        }
    }
    hide_overlay_internal(app, false);
    let unread = cfg.friends_on() && app.state::<FriendsStore>().badge_count() > 0;
    let shown = spot.is_some_and(|(x, y, scale)| {
        crate::bubble::show(app, x, y, scale, cfg.accent_hex(), unread)
    });
    if !shown {
        // Never leave the user without a way back
        let _ = app.state::<SharedState>().toggle_boss_hide(app);
    } else if cfg.saver_mode {
        close_panes_behind_bubble(app);
    }
}

/// Saver mode: the bubble closes the pages at once, which ends every WebView2 process.
/// Opening it again loads a fresh feed behind the loading screen.
fn close_panes_behind_bubble(app: &AppHandle) {
    let _guard = op_lock().lock().unwrap_or_else(|e| e.into_inner());
    // The bubble may already have been clicked again
    if crate::bubble::peek().is_none() || app.state::<SharedState>().is_overlay_visible() {
        return;
    }
    for pane in PaneId::all() {
        close_and_wait(app, pane_label(pane));
    }
}

/// Bubble click: reopen the player, in the corner the bubble was dragged to.
pub fn restore_from_bubble(app: &AppHandle) {
    let Some((rect, dragged)) = crate::bubble::peek() else {
        return;
    };
    let shared = app.state::<SharedState>();
    if dragged {
        let (cx, cy) = (rect.x + rect.size / 2, rect.y + rect.size / 2);
        if let Ok(Some(m)) = app.monitor_from_point(cx as f64, cy as f64) {
            let corner = nearest_corner(MonitorArea::from(&m), cx, cy);
            let name = m.name().cloned().unwrap_or_default();
            *BUBBLE_SPOT.lock().unwrap_or_else(|e| e.into_inner()) =
                Some((rect.x, rect.y, corner, name.clone()));
            let _ = shared.mutate_config(app, |c| {
                c.corner = corner;
                c.monitor = name;
            });
        }
    }
    let _ = shared.toggle_boss_hide(app);
}

fn nearest_corner(mon: MonitorArea, x: i32, y: i32) -> Corner {
    match (x < mon.x + mon.w / 2, y < mon.y + mon.h / 2) {
        (true, true) => Corner::TopLeft,
        (false, true) => Corner::TopRight,
        (true, false) => Corner::BottomLeft,
        (false, false) => Corner::BottomRight,
    }
}

pub fn show_overlay_async(app: &AppHandle, focus: bool) {
    let app_handle = app.clone();
    thread::spawn(move || {
        if let Err(err) = show_overlay_sync(&app_handle, focus) {
            eprintln!("[vibescroll] overlay show error: {err}");
        }
    });
}

pub fn hide_overlay_async(app: &AppHandle) {
    let app_handle = app.clone();
    thread::spawn(move || {
        hide_overlay_sync(&app_handle);
    });
}

pub fn sync_panes_async(app: &AppHandle) {
    sync_panes_internal(app, false);
}

pub fn sync_panes_with_volume_async(app: &AppHandle) {
    sync_panes_internal(app, true);
}

fn sync_panes_internal(app: &AppHandle, sync_volume: bool) {
    let app_handle = app.clone();
    thread::spawn(move || {
        let _guard = op_lock().lock().unwrap_or_else(|e| e.into_inner());
        let Some(host) = app_handle.get_window(OVERLAY_LABEL) else {
            return;
        };
        let shared = app_handle.state::<SharedState>();
        let cfg = shared.get_config();
        let active_panes = shared.get_active_panes();
        let pinned_hwnd = shared.get_pinned_hwnd();
        let visible = shared.is_overlay_visible();
        let geom = compute_geometry(&app_handle, &cfg, active_panes.len(), pinned_hwnd);
        if let Err(err) = reconcile_panes_locked(
            &app_handle,
            &host,
            &cfg,
            &active_panes,
            geom,
            visible,
            sync_volume,
        ) {
            eprintln!("[vibescroll] sync_panes error: {err}");
            shared.set_error(Some(err));
        }
    });
}

pub fn next_video_async(app: &AppHandle) {
    navigate_video_async(app, 1);
}

pub fn navigate_video_async(app: &AppHandle, direction: i32) {
    eval_step_async(app, "navigate", direction);
}

/// Game Mode wheel: panes the user has paused stay where they are.
pub fn global_wheel_async(app: &AppHandle, direction: i32) {
    eval_step_async(app, "globalWheel", direction);
}

fn eval_step_async(app: &AppHandle, method: &'static str, direction: i32) {
    let app_handle = app.clone();
    let dir = if direction >= 0 { 1 } else { -1 };
    thread::spawn(move || {
        let shared = app_handle.state::<SharedState>();
        let panes = shared.get_active_panes();
        let js = format!("window.__VIBESCROLL__?.{method}({dir});");
        for p in panes {
            if let Some(wv) = get_pane_webview(&app_handle, p) {
                let _ = wv.eval(&js);
            }
        }
    });
}

pub fn reassert_topmost_async(app: &AppHandle) {
    let app_handle = app.clone();
    thread::spawn(move || {
        #[cfg(target_os = "windows")]
        if let Some(host) = app_handle.get_window(OVERLAY_LABEL) {
            if let Ok(hwnd) = host.hwnd() {
                crate::win_focus::reassert_topmost_noactivate(hwnd.0 as isize);
            }
        }
    });
}

fn has_auth_cookie(platform: Platform, cookies: &[tauri::webview::Cookie<'static>]) -> bool {
    let names: &[&str] = match platform {
        Platform::Instagram | Platform::LegacyOther => &["sessionid"],
        Platform::Tiktok => &["sessionid", "sid_tt", "sessionid_ss"],
        Platform::Youtube => &["LOGIN_INFO", "SAPISID", "__Secure-3PAPISID"],
    };
    cookies.iter().any(|c| {
        let name = c.name();
        let val = c.value();
        names.iter().any(|n| n.eq_ignore_ascii_case(name)) && !val.trim().is_empty()
    })
}

pub fn open_login_window_async(app: &AppHandle, platform: Platform) {
    let handle = app.clone();
    thread::spawn(move || {
        if let Some(prev) = handle.get_webview_window(LOGIN_LABEL) {
            let _ = prev.close();
            thread::sleep(Duration::from_millis(120));
        }

        let Ok(url) = Url::parse(platform.login_url()) else {
            return;
        };
        let profile_dir = webview_profile_dir(&handle);
        let _ = fs::create_dir_all(&profile_dir);

        let title = format!("VibeScroll — {} Login", platform.label());
        let mut builder = WebviewWindowBuilder::new(&handle, LOGIN_LABEL, WebviewUrl::External(url))
            .title(title)
            .inner_size(520.0, 740.0)
            .center()
            .resizable(true)
            .decorations(true)
            .always_on_top(false)
            .focused(true)
            .data_directory(profile_dir);

        #[cfg(target_os = "windows")]
        {
            builder = builder.additional_browser_args(BROWSER_ARGS);
        }

        let Ok(_login_win) = builder.build() else {
            return;
        };

        let probe_url = match Url::parse(platform.cookie_probe_url()) {
            Ok(u) => u,
            Err(_) => return,
        };

        let poll_handle = handle.clone();
        thread::spawn(move || {
            for _ in 0..250 {
                thread::sleep(Duration::from_millis(1200));
                let Some(win) = poll_handle.get_webview_window(LOGIN_LABEL) else {
                    break;
                };
                if let Ok(cookies) = win.cookies_for_url(probe_url.clone()) {
                    if has_auth_cookie(platform, &cookies) {
                        let shared = poll_handle.state::<SharedState>();
                        let _ = shared.mutate_config(&poll_handle, |c| {
                            if let Some(entry) = c.platforms.iter_mut().find(|p| p.id == platform) {
                                entry.connected = true;
                                entry.visible = true;
                            }
                        });
                        sync_panes_async(&poll_handle);
                        let _ = poll_handle.emit("vibescroll:platform-connected", platform.id());
                        let _ = win.close();
                        crate::show_settings_window(&poll_handle);
                        break;
                    }
                }
            }
        });
    });
}

#[cfg(test)]
mod tests {
    use super::*;

    const PRIMARY: MonitorArea = MonitorArea { x: 0, y: 0, w: 3840, h: 2160, scale: 1.5 };
    const RIGHT: MonitorArea = MonitorArea { x: 3840, y: 576, w: 1920, h: 1080, scale: 1.0 };
    const LEFT_PORTRAIT: MonitorArea = MonitorArea { x: -1080, y: 0, w: 1080, h: 1920, scale: 1.0 };

    #[test]
    fn player_stays_inside_the_chosen_monitor_in_every_corner() {
        for mon in [PRIMARY, RIGHT, LEFT_PORTRAIT] {
            for corner in [Corner::BottomRight, Corner::BottomLeft, Corner::TopRight, Corner::TopLeft] {
                for panes in 1..=3 {
                    let cfg = AppConfig { corner, scale_percent: 35, ..Default::default() };
                    let g = place_player(&cfg, panes, mon, None);
                    let ctx = format!("{mon:?} {corner:?} {panes} {g:?}");
                    assert!(g.x >= mon.x && g.x + g.width as i32 <= mon.x + mon.w, "{ctx}");
                    assert!(g.y >= mon.y && g.y + g.height as i32 <= mon.y + mon.h, "{ctx}");
                    let center = (g.x + g.width as i32 / 2, g.y + g.height as i32 / 2);
                    if panes == 1 {
                        assert_eq!(nearest_corner(mon, center.0, center.1), corner, "{ctx}");
                    }
                }
            }
        }
    }
}
