use crate::config::{webview_profile_dir, AppConfig, Corner, Platform};
use crate::friends::{DmVideoItem, FriendsStore};
use crate::state::{PaneId, SharedState};
use std::collections::HashMap;
use std::fs;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Mutex, OnceLock};
use std::thread;
use std::time::{Duration, Instant};
use tauri::{
    AppHandle, Emitter, Manager, Monitor, PhysicalPosition, PhysicalSize, Rect, Url, Webview, WebviewBuilder, WebviewUrl, WebviewWindowBuilder, Window, WindowBuilder,
    WindowEvent,
};

pub const OVERLAY_LABEL: &str = "overlay";
pub const LOGIN_LABEL: &str = "login";
const SYNC_IG_LABEL: &str = "sync-ig";
const SYNC_TT_LABEL: &str = "sync-tt";
const FRIENDS_SLOT_LABELS: [&str; 2] = ["pane-friends-a", "pane-friends-b"];
const WATCH_IG_LABEL: &str = "watch-ig";
const INJECT_JS: &str = include_str!("inject.js");
const DM_WATCH_JS: &str = include_str!("dm_watch.js");
const IG_INBOX_ROWS_JS: &str = include_str!("ig_inbox_rows.js");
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

fn op_lock() -> &'static Mutex<()> {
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
    let store = app.state::<FriendsStore>();
    let snap = store.snapshot();
    match snap.current {
        Some(item) => serde_json::json!({
            "sender": item.sender,
            "avatar": item.sender_avatar,
            "platform": item.platform.id(),
            "index": snap.current_index + 1,
            "total": snap.total,
            "unread": snap.unread,
        })
        .to_string(),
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
        snap.unread,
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

fn handle_internal_command(app: &AppHandle, source_pane: PaneId, nav_url: &Url) {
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
            "/dm-ingest" => {
                let platform = q_param("p")
                    .and_then(|s| Platform::from_id(&s))
                    .unwrap_or(Platform::Instagram);
                if matches!(platform, Platform::Instagram | Platform::Tiktok) {
                    let id = q_param("id").unwrap_or_default();
                    let sender = q_param("sender").unwrap_or_else(|| "friend".to_string());
                    let avatar = q_param("avatar")
                        .filter(|a| a.starts_with("https://"))
                        .unwrap_or_default();
                    let url = q_param("url").unwrap_or_default();
                    let ts = q_param("ts")
                        .and_then(|v| v.parse::<u64>().ok())
                        .unwrap_or(0);
                    // Only accept real instagram.com or tiktok.com URLs
                    let url_ok = url.starts_with("https://www.instagram.com/")
                        || url.starts_with("https://www.tiktok.com/");
                    if url_ok && !id.is_empty() {
                        let store = handle.state::<FriendsStore>();
                        let was_all_done = store.current_item().is_none();
                        let changed = store.upsert_item(DmVideoItem {
                            id: format!("{}:{}", platform.id(), id),
                            platform,
                            sender,
                            sender_avatar: avatar,
                            url,
                            timestamp: ts,
                        });
                        if changed {
                            broadcast_flags_to_all(&handle);
                            if was_all_done && shared.get_active_panes().contains(&PaneId::Friends) {
                                reload_friends_pane_async(&handle);
                            }
                        }
                    }
                }
            }
            "/dm-diag" => {
                if let Some(note) = q_param("note") {
                    let store = handle.state::<FriendsStore>();
                    store.set_syncing(false, note);
                }
            }
            "/dm-watch-done" => {
                let ok = q_param("ok").as_deref() == Some("1");
                let note = q_param("note").unwrap_or_default();
                let store = handle.state::<FriendsStore>();
                let ids = q_param("ids").unwrap_or_default();
                let changed = ok
                    && store.set_waiting(ids.split('.').filter(|s| !s.is_empty()).map(String::from));
                store.set_watch_result(ok, note);
                if changed {
                    broadcast_flags_to_all(&handle);
                }
            }
            "/friends-next" => {
                let store = handle.state::<FriendsStore>();
                let _ = store.step_next();
                reload_friends_pane_async(&handle);
            }
            "/friends-prev" => {
                let store = handle.state::<FriendsStore>();
                let _ = store.step_prev();
                reload_friends_pane_async(&handle);
            }
            "/friends-mark-watched" => {
                let store = handle.state::<FriendsStore>();
                let _ = store.mark_current_watched(&handle);
                broadcast_flags_to_all(&handle);
                reload_friends_pane_async(&handle);
            }
            "/friends-refresh" => {
                trigger_friends_sync_async(&handle);
            }
            "/friends-replay" => {
                let store = handle.state::<FriendsStore>();
                let _ = store.start_replay_all();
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
fn close_and_wait(app: &AppHandle, label: &str) {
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

/// The user opened Friends: start at the first new video and collect the ones the watch noticed.
fn prepare_friends_feed(app: &AppHandle) {
    let store = app.state::<FriendsStore>();
    if store.unread_count() > 0 {
        store.reset_to_unseen();
    }
    let snap = store.snapshot();
    if snap.waiting > 0 || snap.ig_count + snap.tt_count == 0 {
        trigger_friends_sync_async(app);
    }
}

/// Refresh button: recreates the pane so the site serves a brand-new feed behind the loading screen.
/// A fresh page also drops everything the old one had accumulated in memory.
fn reload_pane(app: &AppHandle, pane: PaneId) {
    if pane == PaneId::Friends {
        trigger_friends_sync_async(app);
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

/// Short-lived background DM collector for Instagram (/direct/inbox/) and TikTok (/messages).
/// Runs silently inside the shared WebView2 profile and closes itself immediately after collecting so RAM stays clean.
pub fn trigger_friends_sync_async(app: &AppHandle) {
    let handle = app.clone();
    thread::spawn(move || {
        let store = handle.state::<FriendsStore>();
        let shared = handle.state::<SharedState>();
        let cfg = shared.get_config();
        if !cfg.friends_on() {
            return;
        }
        let ig_connected = cfg
            .platforms
            .iter()
            .any(|p| p.id == Platform::Instagram && p.connected);
        let tt_connected = cfg
            .platforms
            .iter()
            .any(|p| p.id == Platform::Tiktok && p.connected);

        if !ig_connected && !tt_connected {
            store.set_syncing(false, "no-ig-or-tt-connected");
            return;
        }
        store.set_syncing(true, "syncing");
        store.acknowledge_waiting();

        // 1. Instagram DM sync: short-lived offscreen /direct/inbox/ walker (works with modern E2EE/LightSpeed web DM + group chats)
        if ig_connected {
            if let Some(host) = handle.get_window(OVERLAY_LABEL) {
                let _guard = op_lock().lock().unwrap_or_else(|e| e.into_inner());
                if handle.get_webview(SYNC_IG_LABEL).is_none() {
                    let profile_dir = webview_profile_dir(&handle);
                    if let Ok(url) = Url::parse("https://www.instagram.com/direct/inbox/") {
                        let ig_boot = r#"
(() => {
  if (window.top !== window.self) return;
  let started = false;
  const sentQuality = new Map();
  let activeThreadName = '';
  let activeThreadAvatar = '';
  const MAX_COLLECT = 50;
  const queue = [];
  let pumping = false;
  const pump = () => {
    if (pumping || !queue.length) return;
    pumping = true;
    const x = queue.shift();
    window.location.href = 'https://vibescroll.internal/dm-ingest?p=instagram&id=' + encodeURIComponent(x.id) + '&sender=' + encodeURIComponent(x.sender) + '&avatar=' + encodeURIComponent(x.avatar || '') + '&url=' + encodeURIComponent(x.url) + '&ts=' + encodeURIComponent(String(x.ts));
    setTimeout(() => { pumping = false; pump(); }, 25);
  };
  const emitItem = (code, sender, avatar, ts, kind, quality) => {
    if (!code) return;
    const q = Number(quality) || 0;
    const prevQ = sentQuality.has(code) ? sentQuality.get(code) : -1;
    if (prevQ >= q) return;
    if (!sentQuality.has(code) && sentQuality.size >= MAX_COLLECT) return;
    sentQuality.set(code, q);
    const seg = kind === 'p' ? 'p' : 'reel';
    queue.push({
      id: code,
      sender: String(sender || activeThreadName || 'friend').replace(/^@/, '').slice(0, 32),
      avatar: (avatar && String(avatar).startsWith('https://')) ? String(avatar) : (activeThreadAvatar || ''),
      url: 'https://www.instagram.com/' + seg + '/' + code + '/',
      ts: Number(ts) || Date.now()
    });
    pump();
  };
  const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
  const mediaIdToShortcode = (idStr) => {
    try {
      const clean = String(idStr).split('_')[0];
      if (!/^\d{15,22}$/.test(clean)) return '';
      let n = BigInt(clean);
      let out = '';
      while (n > 0n) {
        out = ALPHABET[Number(n % 64n)] + out;
        n = n / 64n;
      }
      return out.length >= 8 && out.length <= 15 ? out : '';
    } catch (_) { return ''; }
  };
  const clickReal = (el) => {
    if (!el) return;
    const r = el.getBoundingClientRect();
    const cx = Math.round(r.left + r.width / 2);
    const cy = Math.round(r.top + r.height / 2);
    const opts = { bubbles: true, cancelable: true, clientX: cx, clientY: cy, view: window };
    try { el.dispatchEvent(new PointerEvent('pointerdown', opts)); } catch (_) {}
    try { el.dispatchEvent(new MouseEvent('mousedown', opts)); } catch (_) {}
    try { el.dispatchEvent(new PointerEvent('pointerup', opts)); } catch (_) {}
    try { el.dispatchEvent(new MouseEvent('mouseup', opts)); } catch (_) {}
    try { el.click(); } catch (_) {}
  };
  const dismissNotifPrompt = () => {
    const btns = document.querySelectorAll('button, [role="button"]');
    for (const b of btns) {
      const t = (b.textContent || '').trim().toLowerCase();
      if (t === 'not now' || t === 'şimdi değil' || t === 'jetzt nicht' || t === '後で') {
        clickReal(b);
      }
    }
  };
  const findMessageScroller = () => {
    let scroller = null;
    let bestArea = 0;
    for (const div of document.querySelectorAll('div')) {
      const r = div.getBoundingClientRect();
      if (r.left < 260 || r.width < 260 || r.height < 200) continue;
      if (div.scrollHeight > div.clientHeight + 30) {
        const cs = getComputedStyle(div);
        if (cs.overflowY === 'auto' || cs.overflowY === 'scroll') {
          const area = r.width * r.height;
          if (area > bestArea) { bestArea = area; scroller = div; }
        }
      }
    }
    return scroller;
  };
  const getPaneBounds = (scroller) => {
    if (scroller) {
      const sr = scroller.getBoundingClientRect();
      return { left: sr.left, right: sr.right, width: sr.width, mid: sr.left + sr.width * 0.50 };
    }
    const left = Math.min(340, window.innerWidth * 0.34);
    const right = window.innerWidth;
    return { left, right, width: right - left, mid: left + (right - left) * 0.50 };
  };
  // Strictly exclude user's own right-aligned outgoing bubbles
  const isIncomingBubble = (el, pane) => {
    const r = el.getBoundingClientRect();
    if (r.width < 40 || r.height < 40) return false;
    if (r.left < pane.left - 8) return false;
    const cx = r.left + r.width / 2;
    if (cx > pane.mid) return false;
    if (r.right > pane.right - 56 && r.left > pane.left + pane.width * 0.34) return false;
    const row = el.closest('[role="row"], [role="listitem"]');
    if (row) {
      const txt = (row.textContent || '').toLowerCase();
      if (txt.includes('sen gönderdin') || txt.includes('you sent')) return false;
    }
    return true;
  };
  const findBubbleSender = (el, fallbackName, fallbackAvatar) => {
    let sender = fallbackName || 'friend';
    let avatar = fallbackAvatar || '';
    let exact = false;
    const r = el.getBoundingClientRect();
    const rowBox = el.closest('[role="row"], [role="listitem"], [role="gridcell"]')?.parentElement || el.parentElement?.parentElement?.parentElement;
    if (rowBox) {
      for (const a of rowBox.querySelectorAll('a[href^="/"]')) {
        const ar = a.getBoundingClientRect();
        if (ar.left > r.left + 20) continue;
        const h = (a.getAttribute('href') || '').replace(/^\/|\/$/g, '');
        if (h && !h.includes('/') && !['direct','reels','reel','p','explore','accounts','stories'].includes(h)) {
          sender = h;
          exact = true;
          const aim = a.querySelector('img');
          if (aim?.src && aim.src.startsWith('https://')) avatar = aim.src;
          break;
        }
      }
      const imgs = rowBox.querySelectorAll('img');
      for (const im of imgs) {
        const ir = im.getBoundingClientRect();
        if (ir.width >= 20 && ir.width <= 44 && ir.height >= 20 && ir.height <= 44 && ir.left <= r.left + 12) {
          if (im.src && im.src.startsWith('https://')) avatar = im.src;
          if (!exact) {
            const alt = (im.getAttribute('alt') || '').trim();
            const m = alt.match(/^([^\s']+)(?:'s profile| profil| kullanıcı)/i);
            if (m && m[1]) { sender = m[1]; exact = true; }
          }
          break;
        }
      }
      if (!exact) {
        const spans = rowBox.querySelectorAll('span, h4, h5');
        for (const sp of spans) {
          const sr = sp.getBoundingClientRect();
          if (sr.bottom <= r.top + 8 && sr.top >= r.top - 44 && sr.height < 26 && sr.width < 220) {
            const txt = (sp.textContent || '').trim();
            if (txt && txt.length >= 2 && txt.length <= 32 && !/\d{1,2}:\d{2}/.test(txt) && !/gönderdi|sent|reel|video|yanıt/i.test(txt)) {
              sender = txt;
              exact = true;
              break;
            }
          }
        }
      }
    }
    return { sender, avatar, quality: exact ? 2 : 1 };
  };
  const extractFromReactTree = (el, outMap) => {
    const visited = new WeakSet();
    const visit = (obj, depth) => {
      if (!obj || depth > 9) return;
      if (typeof obj === 'string') {
        const m = obj.match(/instagram\.com\/(reel|reels|p)\/([A-Za-z0-9_-]{6,16})/);
        if (m) outMap.set(m[2], m[1] === 'p' ? 'p' : 'reel');
        else if (/^\/(reel|reels|p)\/([A-Za-z0-9_-]{6,16})/.test(obj)) {
          const m2 = obj.match(/^\/(reel|reels|p)\/([A-Za-z0-9_-]{6,16})/);
          if (m2) outMap.set(m2[2], m2[1] === 'p' ? 'p' : 'reel');
        }
        return;
      }
      if (typeof obj !== 'object') return;
      if (visited.has(obj)) return;
      visited.add(obj);
      if (Array.isArray(obj)) {
        for (let i = 0; i < Math.min(obj.length, 16); i++) visit(obj[i], depth + 1);
        return;
      }
      if (typeof obj.shortcode === 'string' && /^[A-Za-z0-9_-]{8,16}$/.test(obj.shortcode)) {
        outMap.set(obj.shortcode, 'reel');
      }
      if (typeof obj.code === 'string' && /^[A-Za-z0-9_-]{8,16}$/.test(obj.code)) {
        outMap.set(obj.code, 'reel');
      }
      for (const urlKey of ['actionUrl', 'targetUrl', 'ctaUrl', 'xmaUrl', 'href', 'url', 'linkUrl', 'defaultCtaUrl']) {
        if (typeof obj[urlKey] === 'string') visit(obj[urlKey], depth + 1);
      }
      for (const idKey of ['mediaId', 'media_id', 'igMediaId', 'attachmentFbid', 'targetId']) {
        const v = obj[idKey];
        if ((typeof v === 'string' || typeof v === 'number') && /^\d{15,22}/.test(String(v))) {
          const sc = mediaIdToShortcode(v);
          if (sc) outMap.set(sc, 'reel');
        }
      }
      let keys;
      try { keys = Object.keys(obj); } catch (_) { return; }
      for (let i = 0; i < Math.min(keys.length, 32); i++) {
        const k = keys[i];
        if (k === 'stateNode' || k === 'return' || k === 'alternate' || k === '_owner' || k === 'sibling') continue;
        try { visit(obj[k], depth + 1); } catch (_) {}
      }
    };
    for (const key of Object.keys(el)) {
      if (key.startsWith('__reactProps$') || key.startsWith('__reactFiber$')) {
        visit(el[key], 0);
      }
    }
  };
  const scanActiveThread = (fallbackSender, fallbackAvatar, orderIdx, scrollStep, pane) => {
    let sender = fallbackSender || 'friend';
    let avatar = fallbackAvatar || '';
    const headerLink = document.querySelector('[role="main"] a[href^="/"], main a[href^="/"]');
    if (headerLink) {
      const h = (headerLink.getAttribute('href') || '').replace(/^\/|\/$/g, '');
      if (h && !h.includes('/') && !['direct','reels','explore','accounts'].includes(h)) {
        sender = h;
      }
      const himg = headerLink.querySelector('img') || headerLink.closest('div')?.querySelector('img');
      if (himg?.src && himg.src.startsWith('https://')) avatar = himg.src;
    }
    activeThreadName = sender;
    if (avatar) activeThreadAvatar = avatar;
    let found = 0;
    let rank = 0;
    const baseTs = Date.now() - orderIdx * 30000 - scrollStep * 4000;
    // 1. Direct <a href="/reel/..."> or /p/ links on LEFT-aligned incoming bubbles only
    const links = document.querySelectorAll('a[href*="/reel/"], a[href*="/reels/"], a[href*="/p/"]');
    for (const a of links) {
      const href = a.getAttribute('href') || a.href || '';
      const m = href.match(/\/(reel|reels|p)\/([A-Za-z0-9_-]{5,})/);
      if (!m) continue;
      if (!isIncomingBubble(a, pane)) continue;
      const info = findBubbleSender(a, sender, avatar);
      emitItem(m[2], info.sender, info.avatar, baseTs - rank * 50, m[1] === 'p' ? 'p' : 'reel', info.quality);
      rank++;
      found++;
    }
    // 2. React fiber/props scan on LEFT-aligned incoming media cards only
    const nodes = document.querySelectorAll('[role="row"], [role="gridcell"], [role="button"], article, a, div');
    let scanned = 0;
    for (const el of nodes) {
      if (scanned > 280 || sentQuality.size >= MAX_COLLECT) break;
      const r = el.getBoundingClientRect();
      if (r.width < 90 || r.height < 90 || r.width > 400 || r.height > 540) continue;
      if (!isIncomingBubble(el, pane)) continue;
      if (!el.querySelector('img, video, svg')) continue;
      scanned++;
      const foundMap = new Map();
      extractFromReactTree(el, foundMap);
      if (foundMap.size > 0) {
        const info = findBubbleSender(el, sender, avatar);
        for (const [code, kind] of foundMap.entries()) {
          emitItem(code, info.sender, info.avatar, baseTs - rank * 50, kind, info.quality);
          rank++;
          found++;
        }
      }
    }
    return found;
  };
  const extractRowTitle = (row) => {
    for (const sp of row.querySelectorAll('span[dir="auto"], span')) {
      if (sp.children.length > 0) continue;
      const t = (sp.textContent || '').trim();
      if (t && t.length >= 2 && t.length <= 32 && !/^(aktif|active|şimdi|now|\d+[dsghm])$/i.test(t)) {
        return t;
      }
    }
    return ((row.textContent || '').trim().split('\n')[0] || 'friend').slice(0, 28).trim() || 'friend';
  };
  const walkInbox = async () => {
    if (started) return;
    started = true;
    let rows = [];
    for (let w = 0; w < 10; w++) {
      await new Promise(r => setTimeout(r, 600));
      dismissNotifPrompt();
      rows = window.__vsInboxRows();
      if (rows.length > 0) break;
    }
    const pick = rows.slice(0, 6);
    let totalFound = 0;
    let openedThreads = 0;
    for (let i = 0; i < pick.length && sentQuality.size < MAX_COLLECT; i++) {
      try {
        const row = pick[i];
        const guessSender = extractRowTitle(row);
        const rowAvatar = row.querySelector('img')?.src || '';
        activeThreadName = guessSender;
        activeThreadAvatar = rowAvatar;
        const clickTarget = row.querySelector('[role="button"], a') || row;
        clickReal(clickTarget);
        if (clickTarget !== row) clickReal(row);
        await new Promise(r => setTimeout(r, 1000));
        if (location.pathname.includes('/direct/t/')) openedThreads++;
        const scroller = findMessageScroller();
        const pane = getPaneBounds(scroller);
        totalFound += scanActiveThread(guessSender, rowAvatar, i, 0, pane);
        // Step upwards through virtualized message list to collect older incoming group/DM shares
        if (scroller) {
          for (let step = 1; step <= 7 && sentQuality.size < MAX_COLLECT; step++) {
            const prevTop = scroller.scrollTop;
            scroller.scrollTop = Math.max(0, scroller.scrollTop - 1600);
            await new Promise(r => setTimeout(r, 320));
            totalFound += scanActiveThread(guessSender, rowAvatar, i, step, pane);
            if (scroller.scrollTop === prevTop) break;
          }
        }
      } catch (_) {}
    }
    window.location.href = 'https://vibescroll.internal/dm-diag?note=' + encodeURIComponent(
      'ig:rows=' + pick.length + '/open=' + openedThreads + '/in=' + sentQuality.size
    );
  };
  window.addEventListener('load', walkInbox);
  setTimeout(walkInbox, 1500);
})();
"#;
                        let app_nav = handle.clone();
                        let mut b = WebviewBuilder::new(SYNC_IG_LABEL, WebviewUrl::External(url))
                            .data_directory(profile_dir)
                            .initialization_script(format!("{IG_INBOX_ROWS_JS}\n{ig_boot}"))
                            .on_navigation(move |nav_url| {
                                if nav_url.host_str() == Some("vibescroll.internal") {
                                    handle_internal_command(&app_nav, PaneId::Instagram, &nav_url);
                                    return false;
                                }
                                true
                            });
                        #[cfg(target_os = "windows")]
                        {
                            b = b.additional_browser_args(BROWSER_ARGS);
                        }
                        let _ = host.add_child(
                            b,
                            PhysicalPosition::new(-4000, -4000),
                            PhysicalSize::new(1500, 960),
                        );
                    }
                }
            }
            // Run Instagram and TikTok walkers sequentially so RAM never spikes with two sync webviews at once
            thread::sleep(Duration::from_secs(16));
            {
                let _guard = op_lock().lock().unwrap_or_else(|e| e.into_inner());
                close_and_wait(&handle, SYNC_IG_LABEL);
            }
        }

        // 2. TikTok DM sync: short-lived offscreen /messages collector (incoming bubbles only)
        if tt_connected {
            if let Some(host) = handle.get_window(OVERLAY_LABEL) {
                let _guard = op_lock().lock().unwrap_or_else(|e| e.into_inner());
                if handle.get_webview(SYNC_TT_LABEL).is_none() {
                    let profile_dir = webview_profile_dir(&handle);
                    if let Ok(url) = Url::parse("https://www.tiktok.com/messages") {
                        let tt_boot = r#"
(() => {
  if (window.top !== window.self) return;
  let started = false;
  const sent = new Set();
  const queue = [];
  let pumping = false;
  const pump = () => {
    if (pumping || !queue.length) return;
    pumping = true;
    const x = queue.shift();
    window.location.href = 'https://vibescroll.internal/dm-ingest?p=tiktok&id=' + encodeURIComponent(x.id) + '&sender=' + encodeURIComponent(x.sender) + '&avatar=' + encodeURIComponent(x.avatar || '') + '&url=' + encodeURIComponent(x.url) + '&ts=' + encodeURIComponent(String(x.ts));
    setTimeout(() => { pumping = false; pump(); }, 30);
  };
  const emitItem = (id, sender, avatar, url, ts) => {
    if (!id || !url || sent.has(id) || sent.size >= 50) return;
    sent.add(id);
    queue.push({
      id: String(id),
      sender: String(sender || 'friend').replace(/^@/, '').slice(0, 32),
      avatar: (avatar && String(avatar).startsWith('https://')) ? String(avatar) : '',
      url,
      ts: Number(ts) || Date.now()
    });
    pump();
  };
  const readActiveHeader = (fallbackSender, fallbackAvatar) => {
    let sender = fallbackSender || 'friend';
    let avatar = fallbackAvatar || '';
    const nick = document.querySelector('[data-e2e="chat-nickname"], [data-e2e="chat-uniqueid"], [class*="PChatNickname"], [class*="ChatHeader"] a[href*="/@"]');
    if (nick) {
      const txt = (nick.textContent || '').trim();
      if (txt && txt.length <= 36) sender = txt;
    }
    const headerLink = document.querySelector('[class*="ChatHeader"] a[href*="/@"], [class*="DivChatHeader"] a[href*="/@"], header a[href*="/@"]');
    if (headerLink) {
      const hm = (headerLink.getAttribute('href') || '').match(/\/@([^/?#]+)/);
      if (hm && hm[1] && (!sender || sender === 'friend')) sender = hm[1];
      const himg = headerLink.querySelector('img') || headerLink.parentElement?.querySelector('img');
      if (himg?.src && himg.src.startsWith('https://')) avatar = himg.src;
    }
    if (!avatar) {
      for (const im of document.querySelectorAll('img')) {
        const r = im.getBoundingClientRect();
        if (r.left > 280 && r.top < 140 && r.width >= 28 && r.width <= 64 && im.src?.startsWith('https://')) {
          avatar = im.src;
          break;
        }
      }
    }
    return { sender, avatar };
  };
  const findTtScroller = () => {
    let best = null;
    let bestArea = 0;
    for (const d of document.querySelectorAll('div')) {
      const r = d.getBoundingClientRect();
      if (r.left < 240 || r.width < 260 || r.height < 200) continue;
      if (d.scrollHeight > d.clientHeight + 30) {
        const cs = getComputedStyle(d);
        if (cs.overflowY === 'auto' || cs.overflowY === 'scroll') {
          const area = r.width * r.height;
          if (area > bestArea) { bestArea = area; best = d; }
        }
      }
    }
    return best;
  };
  const scanDom = (fallbackSender, fallbackAvatar, orderIdx, stepIdx, scroller) => {
    const hdr = readActiveHeader(fallbackSender, fallbackAvatar);
    const sr = scroller ? scroller.getBoundingClientRect() : { left: 300, right: window.innerWidth, width: window.innerWidth - 300 };
    const paneMid = sr.left + sr.width * 0.52;
    const links = document.querySelectorAll('a[href*="/video/"]');
    let rank = 0;
    for (const a of links) {
      const r = a.getBoundingClientRect();
      if (r.left < sr.left - 10) continue;
      const cx = r.left + r.width / 2;
      // Exclude user's own right-aligned outgoing bubbles
      if (cx > paneMid) continue;
      const bubbleCls = (a.closest('[class*="ChatItem"], [class*="Message"], [class*="Bubble"]')?.className || '').toString();
      if (/is-?self|is-?mine|from-?me/i.test(bubbleCls)) continue;
      const href = a.href || '';
      const m = href.match(/tiktok\.com\/@?[^/]+\/video\/(\d+)/) || href.match(/\/video\/(\d+)/);
      if (!m) continue;
      const vid = m[1];
      const cleanUrl = href.split('?')[0];
      emitItem(vid, hdr.sender, hdr.avatar, cleanUrl, Date.now() - orderIdx * 20000 - stepIdx * 3000 - rank * 100);
      rank++;
    }
  };
  const findChatRows = () => {
    const direct = Array.from(document.querySelectorAll('[data-e2e="chat-list-item"], [class*="DivItemWrapper"]'));
    if (direct.length) return direct;
    const seen = new Set();
    const out = [];
    for (const img of document.querySelectorAll('img')) {
      const ir = img.getBoundingClientRect();
      if (ir.width < 30 || ir.width > 68 || ir.height < 30 || ir.height > 68 || ir.left > 260 || ir.top < 80) continue;
      let cur = img.parentElement;
      let row = null;
      for (let up = 0; up < 6 && cur && cur !== document.body; up++) {
        const cr = cur.getBoundingClientRect();
        if (cr.width >= 150 && cr.width <= 420 && cr.height >= 46 && cr.height <= 110) {
          row = cur;
        }
        cur = cur.parentElement;
      }
      if (row && !seen.has(row)) { seen.add(row); out.push(row); }
    }
    return out;
  };
  const walkChats = async () => {
    if (started) return;
    started = true;
    await new Promise(r => setTimeout(r, 2500));
    const items = findChatRows().slice(0, 6);
    if (!items.length) {
      const sc = findTtScroller();
      scanDom('friend', '', 0, 0, sc);
      return;
    }
    for (let i = 0; i < items.length; i++) {
      try {
        const row = items[i];
        const nameEl = row.querySelector('[data-e2e="chat-list-item-nickname"], [class*="PInfoNickname"], [class*="Nickname"], p, span');
        const sender = (nameEl?.textContent || 'friend').trim().slice(0, 32);
        const avatar = row.querySelector('img')?.src || '';
        row.click();
        await new Promise(r => setTimeout(r, 1100));
        const sc = findTtScroller();
        scanDom(sender, avatar, i, 0, sc);
        if (sc) {
          for (let st = 1; st <= 2; st++) {
            sc.scrollTop = Math.max(0, sc.scrollTop - 1200);
            await new Promise(r => setTimeout(r, 400));
            scanDom(sender, avatar, i, st, sc);
          }
        }
      } catch (_) {}
    }
  };
  window.addEventListener('load', walkChats);
  setTimeout(walkChats, 2200);
})();
"#;
                        let app_nav = handle.clone();
                        let mut b = WebviewBuilder::new(SYNC_TT_LABEL, WebviewUrl::External(url))
                            .data_directory(profile_dir)
                            .initialization_script(tt_boot)
                            .on_navigation(move |nav_url| {
                                if nav_url.host_str() == Some("vibescroll.internal") {
                                    handle_internal_command(&app_nav, PaneId::Tiktok, &nav_url);
                                    return false;
                                }
                                true
                            });
                        #[cfg(target_os = "windows")]
                        {
                            b = b.additional_browser_args(BROWSER_ARGS);
                        }
                        let _ = host.add_child(
                            b,
                            PhysicalPosition::new(-4000, -4000),
                            PhysicalSize::new(1500, 960),
                        );
                    }
                }
            }
            thread::sleep(Duration::from_secs(11));
            {
                let _guard = op_lock().lock().unwrap_or_else(|e| e.into_inner());
                close_and_wait(&handle, SYNC_TT_LABEL);
            }
        }
        if store.snapshot().last_sync_note == "syncing" {
            store.set_syncing(false, "ok");
        } else {
            let note = store.snapshot().last_sync_note;
            store.set_syncing(false, note);
        }
        broadcast_flags_to_all(&handle);
    });
}

const FRIENDS_WATCH_EVERY: Duration = Duration::from_secs(300);
const FRIENDS_WATCH_BACKOFF: Duration = Duration::from_secs(30 * 60);

/// Keeps the red Friends badge current without the user pressing refresh.
/// Instagram only: TikTok has no way to list messages without opening the conversations.
pub fn start_friends_watch(app: &AppHandle) {
    let handle = app.clone();
    thread::spawn(move || {
        let mut failures = 0u32;
        loop {
            // Three misses in a row usually mean signed out or rate limited: stop knocking for a while
            thread::sleep(if failures >= 3 {
                FRIENDS_WATCH_BACKOFF
            } else {
                FRIENDS_WATCH_EVERY
            });
            let shared = handle.state::<SharedState>();
            let cfg = shared.get_config();
            let ig_connected = cfg
                .platforms
                .iter()
                .any(|p| p.id == Platform::Instagram && p.connected);
            let in_use = shared.is_overlay_visible() || crate::bubble::peek().is_some();
            let store = handle.state::<FriendsStore>();
            if !cfg.friends_on() || !ig_connected || !in_use || store.snapshot().syncing {
                continue;
            }
            failures = if check_instagram_inbox(&handle) { 0 } else { failures + 1 };
        }
    });
}

/// Loads the inbox list off-screen for a few seconds. Returns whether it could be read.
pub fn check_instagram_inbox(app: &AppHandle) -> bool {
    let store = app.state::<FriendsStore>();
    store.clear_watch_result();
    {
        let _guard = op_lock().lock().unwrap_or_else(|e| e.into_inner());
        let Some(host) = app.get_window(OVERLAY_LABEL) else {
            return false;
        };
        let Ok(url) = Url::parse("https://www.instagram.com/direct/inbox/") else {
            return false;
        };
        let app_nav = app.clone();
        #[allow(unused_mut)]
        let mut b = WebviewBuilder::new(WATCH_IG_LABEL, WebviewUrl::External(url))
            .data_directory(webview_profile_dir(app))
            .initialization_script(format!("{IG_INBOX_ROWS_JS}\n{DM_WATCH_JS}"))
            .on_navigation(move |nav_url| {
                if nav_url.host_str() == Some("vibescroll.internal") {
                    handle_internal_command(&app_nav, PaneId::Instagram, nav_url);
                    return false;
                }
                true
            });
        #[cfg(target_os = "windows")]
        {
            b = b.additional_browser_args(BROWSER_ARGS);
        }
        if host
            .add_child(b, PhysicalPosition::new(-4000, -4000), PhysicalSize::new(1500, 960))
            .is_err()
        {
            return false;
        }
    }
    let mut result = None;
    for _ in 0..100 {
        thread::sleep(Duration::from_millis(150));
        result = store.watch_result();
        if result.is_some() {
            break;
        }
    }
    let _guard = op_lock().lock().unwrap_or_else(|e| e.into_inner());
    close_and_wait(app, WATCH_IG_LABEL);
    result.is_some_and(|(ok, _)| ok)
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

/// Long enough to peek at something else and come back to the same video.
const BUBBLE_CLOSE_AFTER: Duration = Duration::from_secs(20);

/// Saver mode: a bubble that stays closes the pages, which ends every WebView2 process.
/// Opening it again loads a fresh feed.
fn close_panes_behind_bubble(app: &AppHandle) {
    static LATEST: AtomicU64 = AtomicU64::new(0);
    let turn = LATEST.fetch_add(1, Ordering::SeqCst) + 1;
    let handle = app.clone();
    thread::spawn(move || {
        thread::sleep(BUBBLE_CLOSE_AFTER);
        let _guard = op_lock().lock().unwrap_or_else(|e| e.into_inner());
        let shared = handle.state::<SharedState>();
        if LATEST.load(Ordering::SeqCst) != turn
            || crate::bubble::peek().is_none()
            || shared.is_overlay_visible()
            || !shared.get_config().saver_mode
        {
            return;
        }
        for pane in PaneId::all() {
            close_and_wait(&handle, pane_label(pane));
        }
    });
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
