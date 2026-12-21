use crate::config::{webview_profile_dir, AppConfig, Corner, Platform};
use crate::state::SharedState;
use std::fs;
use std::sync::{Mutex, OnceLock};
use std::thread;
use std::time::Duration;
use tauri::{
    AppHandle, Emitter, LogicalPosition, LogicalSize, Manager, PhysicalPosition, PhysicalSize,
    Rect, Url, Webview, WebviewBuilder, WebviewUrl, WebviewWindowBuilder, Window, WindowBuilder,
    WindowEvent,
};

pub const OVERLAY_LABEL: &str = "overlay";
pub const LOGIN_LABEL: &str = "login";
const INJECT_JS: &str = include_str!("inject.js");
const APP_ICON_PNG: &[u8] = include_bytes!("../icons/128x128.png");

/// Shared WebView2 browser arguments across ALL webviews (overlay panes + login window).
/// WebView2 requires identical environment options whenever webviews share one data_directory.
#[cfg(target_os = "windows")]
const BROWSER_ARGS: &str = "--disable-features=msWebOOUI,msPdfOOUI,msSmartScreenProtection --autoplay-policy=no-user-gesture-required";

const EDGE_MARGIN_X: f64 = 16.0;
const EDGE_MARGIN_TOP: f64 = 16.0;
const EDGE_MARGIN_BOTTOM: f64 = 56.0;
const PANE_GAP: f64 = 2.0;

static OVERLAY_OP_LOCK: OnceLock<Mutex<()>> = OnceLock::new();

fn op_lock() -> &'static Mutex<()> {
    OVERLAY_OP_LOCK.get_or_init(|| Mutex::new(()))
}

fn pane_label(platform: Platform) -> &'static str {
    match platform {
        Platform::Instagram | Platform::LegacyOther => "pane-instagram",
        Platform::Tiktok => "pane-tiktok",
        Platform::Youtube => "pane-youtube",
    }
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

#[derive(Debug, Clone, Copy)]
struct MultiPaneGeometry {
    total_width: f64,
    height: f64,
    x: f64,
    y: f64,
}

fn compute_geometry(
    app: &AppHandle,
    cfg: &AppConfig,
    pane_count: usize,
    pinned_hwnd: Option<isize>,
) -> MultiPaneGeometry {
    let count = pane_count.clamp(1, 3) as f64;
    let monitor = app
        .get_window(OVERLAY_LABEL)
        .and_then(|w| w.current_monitor().ok().flatten())
        .or_else(|| app.primary_monitor().ok().flatten());

    let (screen_w, screen_h, origin_x, origin_y, scale) = monitor
        .map(|m| {
            let s = m.scale_factor();
            let size = m.size();
            let pos = m.position();
            (
                size.width as f64 / s,
                size.height as f64 / s,
                pos.x as f64 / s,
                pos.y as f64 / s,
                s,
            )
        })
        .unwrap_or((1920.0, 1080.0, 0.0, 0.0, 1.0));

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

    // Anchor inside pinned harness window only in AI Coding mode
    let (area_x, area_y, area_w, area_h, pad_bottom) = if cfg.is_ai_mode() && cfg.pin_to_harness {
        if let Some(rect) = pinned_hwnd.and_then(crate::win_focus::window_rect) {
            let hw = rect.width() as f64 / scale;
            let hh = rect.height() as f64 / scale;
            if hw >= total_w + 40.0 && hh >= height + 40.0 {
                (
                    rect.left as f64 / scale,
                    rect.top as f64 / scale,
                    hw,
                    hh,
                    20.0,
                )
            } else {
                (origin_x, origin_y, screen_w, screen_h, EDGE_MARGIN_BOTTOM)
            }
        } else {
            (origin_x, origin_y, screen_w, screen_h, EDGE_MARGIN_BOTTOM)
        }
    } else {
        (origin_x, origin_y, screen_w, screen_h, EDGE_MARGIN_BOTTOM)
    };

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

    // Off-screen clamp safety
    let clamped_x = x.clamp(origin_x + 4.0, (origin_x + screen_w - total_w - 4.0).max(origin_x + 4.0));
    let clamped_y = y.clamp(origin_y + 4.0, (origin_y + screen_h - height - 4.0).max(origin_y + 4.0));

    MultiPaneGeometry {
        total_width: total_w.round(),
        height: height.round(),
        x: clamped_x.round(),
        y: clamped_y.round(),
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

fn active_panes_json(panes: &[Platform]) -> String {
    let ids: Vec<&str> = panes.iter().map(|p| p.id()).collect();
    serde_json::to_string(&ids).unwrap_or_else(|_| "[]".to_string())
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
        .inner_size(geom.total_width, geom.height)
        .position(geom.x, geom.y)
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

fn ensure_pane_webview(
    app: &AppHandle,
    host: &Window,
    platform: Platform,
    cfg: &AppConfig,
    active_panes: &[Platform],
    phys_x: i32,
    phys_w: u32,
    phys_h: u32,
) -> Result<Webview, String> {
    let label = pane_label(platform);
    let bounds = Rect {
        position: PhysicalPosition::new(phys_x, 0).into(),
        size: PhysicalSize::new(phys_w, phys_h).into(),
    };
    if let Some(existing) = app.get_webview(label) {
        let _ = existing.set_bounds(bounds);
        return Ok(existing);
    }

    let url = Url::parse(platform.feed_url()).map_err(|e| format!("Invalid URL: {e}"))?;
    let profile_dir = webview_profile_dir(app);
    let _ = fs::create_dir_all(&profile_dir);

    let init_bootstrap = format!(
        "window.__VIBESCROLL_INIT__ = {{ panePlatform: {:?}, visiblePlatforms: {}, activePanes: {}, isAudioOwner: true, aiMode: {}, autoScroll: {}, unmuteOnShow: {}, alwaysOpen: {}, volume: {}, playbackRate: {}, accentHex: {:?}, language: {:?}, logoDataUri: {:?}, startHidden: {} }};\n{}",
        platform.id(),
        switcher_json(cfg),
        active_panes_json(active_panes),
        cfg.is_ai_mode(),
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
        .initialization_script(init_bootstrap)
        .on_navigation(move |nav_url| {
            if nav_url.host_str() == Some("vibescroll.internal") {
                handle_internal_command(&app_for_nav, platform, &nav_url);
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

    Ok(wv)
}

fn handle_internal_command(app: &AppHandle, source_platform: Platform, nav_url: &Url) {
    let path = nav_url.path().to_string();
    let query = nav_url.query().unwrap_or("").to_string();
    let handle = app.clone();

    thread::spawn(move || {
        let shared = handle.state::<SharedState>();
        let q_param = |key: &str| -> Option<String> {
            query
                .split('&')
                .find_map(|p| p.strip_prefix(&format!("{key}=")))
                .map(|s| s.to_string())
        };

        match path.as_str() {
            "/open-settings" => {
                crate::show_settings_window(&handle);
            }
            "/hide-overlay" => {
                shared.manual_hide_blocking(&handle);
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
                // Persist default volume for future sessions without muting/overriding sibling panes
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
                if let Some(target) = q_param("p").and_then(|s| Platform::from_id(&s)) {
                    shared.switch_to_single_platform(&handle, target);
                }
            }
            "/add-pane" => {
                if let Some(target) = q_param("p").and_then(|s| Platform::from_id(&s)) {
                    shared.add_pane(&handle, target);
                }
            }
            "/remove-pane" => {
                if let Some(target) = q_param("p").and_then(|s| Platform::from_id(&s)) {
                    shared.remove_pane(&handle, target);
                }
            }
            "/claim-audio" => {
                shared.claim_audio(&handle, source_platform);
            }
            "/session" => {
                if q_param("state").as_deref() == Some("out") {
                    let _ = handle.emit("vibescroll:auth-needed", source_platform.id());
                }
            }
            _ => {}
        }
    });
}

fn sync_js_flags_on_webview(
    wv: &Webview,
    cfg: &AppConfig,
    active_panes: &[Platform],
    include_volume: bool,
) {
    let vol_field = if include_volume {
        format!("volume: {}, ", cfg.volume)
    } else {
        String::new()
    };
    let script = format!(
        "window.__VIBESCROLL__?.syncState({{ visiblePlatforms: {}, activePanes: {}, isAudioOwner: true, aiMode: {}, autoScroll: {}, unmuteOnShow: {}, alwaysOpen: {}, {}playbackRate: {}, accentHex: {:?}, language: {:?} }});",
        switcher_json(cfg),
        active_panes_json(active_panes),
        cfg.is_ai_mode(),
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

fn broadcast_flags_to_all(app: &AppHandle) {
    let shared = app.state::<SharedState>();
    let cfg = shared.get_config();
    let active_panes = shared.get_active_panes();
    for p in &active_panes {
        if let Some(wv) = app.get_webview(pane_label(*p)) {
            sync_js_flags_on_webview(&wv, &cfg, &active_panes, false);
        }
    }
}

pub fn broadcast_audio_owner_async(_app: &AppHandle, _owner: Platform) {}

fn reconcile_panes_locked(
    app: &AppHandle,
    host: &Window,
    cfg: &AppConfig,
    active_panes: &[Platform],
    geom: MultiPaneGeometry,
    visible: bool,
    sync_volume: bool,
) -> Result<(), String> {
    // 1. Close removed panes cleanly (mute & pause first)
    for candidate in Platform::all_default() {
        if !active_panes.contains(&candidate) {
            if let Some(wv) = app.get_webview(pane_label(candidate)) {
                let _ = wv.eval("window.__VIBESCROLL__?.pauseAndMute();");
                let _ = wv.close();
            }
        }
    }

    // 2. Resize & position host window
    let _ = host.set_resizable(false);
    let _ = host.set_maximizable(false);
    let _ = host.set_skip_taskbar(cfg.is_ai_mode());
    let want_topmost = cfg.always_on_top || (cfg.is_ai_mode() && cfg.pin_to_harness);
    let _ = host.set_always_on_top(want_topmost);
    let _ = host.set_size(LogicalSize::new(geom.total_width, geom.height));
    let _ = host.set_position(LogicalPosition::new(geom.x, geom.y));

    #[cfg(target_os = "windows")]
    {
        let frameless = cfg.frameless;
        let host_for_style = host.clone();
        let _ = app.run_on_main_thread(move || {
            if let Ok(hwnd) = host_for_style.hwnd() {
                crate::win_focus::apply_borderless_dark_chrome(hwnd.0 as isize, frameless);
            }
        });
    }

    // Read exact physical client dimensions after set_size so child WebViews fill 100% edge-to-edge
    // with zero DPI rounding gaps (fixes thin white border lines on 125%/150% displays).
    let scale = host.scale_factor().unwrap_or(1.0);
    let inner_phys = host.inner_size().unwrap_or(PhysicalSize::new(
        (geom.total_width * scale).round() as u32,
        (geom.height * scale).round() as u32,
    ));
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
    for (idx, platform) in active_panes.iter().copied().enumerate() {
        let i = idx as u32;
        let phys_x = (i * (base_pane_w + gap_px)) as i32;
        // Last pane absorbs any remaining physical pixel so right edge has zero gap
        let phys_w = if i == count - 1 {
            total_w.saturating_sub(phys_x as u32).max(1)
        } else {
            base_pane_w
        };
        let wv = ensure_pane_webview(
            app,
            host,
            platform,
            cfg,
            active_panes,
            phys_x,
            phys_w,
            total_h,
        )?;
        sync_js_flags_on_webview(&wv, cfg, active_panes, sync_volume);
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

    // Re-check in case hide/idle arrived during cold WebView2 initialization
    if !shared.should_still_show() {
        for p in &active_panes {
            if let Some(wv) = app.get_webview(pane_label(*p)) {
                let _ = wv.eval("window.__VIBESCROLL__?.pauseAndMute();");
            }
        }
        let _ = host.hide();
        shared.set_overlay_visible(false);
        shared.mark_show_finished();
        return Ok(());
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
        if let Some(wv) = app.get_webview(pane_label(*p)) {
            sync_js_flags_on_webview(&wv, &cfg, &active_panes, false);
            let resume_js = format!(
                "window.__VIBESCROLL__?.resumePlayback({});",
                cfg.unmute_on_show
            );
            let _ = wv.eval(&resume_js);
        }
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
    for p in Platform::all_default() {
        if let Some(wv) = app.get_webview(pane_label(p)) {
            let _ = wv.eval("window.__VIBESCROLL__?.pauseAndMute();");
        }
    }
    if let Some(host) = app.get_window(OVERLAY_LABEL) {
        let _ = host.hide();
    }
    let shared = app.state::<SharedState>();
    shared.set_overlay_visible(false);
    shared.mark_show_finished();
    if clear_manual {
        shared.clear_manual_pin();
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
        if let Err(err) =
            reconcile_panes_locked(&app_handle, &host, &cfg, &active_panes, geom, visible, sync_volume)
        {
            eprintln!("[vibescroll] sync_panes error: {err}");
            shared.set_error(Some(err));
        }
    });
}

pub fn next_video_async(app: &AppHandle) {
    let app_handle = app.clone();
    thread::spawn(move || {
        let shared = app_handle.state::<SharedState>();
        let owner = shared.get_audio_owner();
        if let Some(wv) = app_handle.get_webview(pane_label(owner)) {
            let _ = wv.eval("window.__VIBESCROLL__?.nextVideo();");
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

/// Opens a clean, dedicated login window sharing the exact same WebView2 profile & browser args.
/// Watches session cookies while open so successful sign-in is detected automatically.
pub fn open_login_window_async(app: &AppHandle, platform: Platform) {
    let handle = app.clone();
    thread::spawn(move || {
        // Close any previous login window cleanly first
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

        // Poll session cookies every 1.2s while login window stays open (off main thread, no locks held)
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
