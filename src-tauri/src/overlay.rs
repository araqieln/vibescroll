use crate::config::{webview_profile_dir, AppConfig, Corner};
use crate::state::SharedState;
use std::fs;
use std::sync::{Mutex, OnceLock};
use std::thread;
use tauri::{
    AppHandle, LogicalPosition, LogicalSize, Manager, Url, WebviewUrl, WebviewWindow,
    WebviewWindowBuilder, WindowEvent,
};

pub const OVERLAY_LABEL: &str = "overlay";
const INJECT_JS: &str = include_str!("inject.js");
const APP_ICON_PNG: &[u8] = include_bytes!("../icons/128x128.png");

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

const EDGE_MARGIN_X: f64 = 16.0;
const EDGE_MARGIN_TOP: f64 = 16.0;
const EDGE_MARGIN_BOTTOM: f64 = 56.0;

static OVERLAY_OP_LOCK: OnceLock<Mutex<()>> = OnceLock::new();

fn op_lock() -> &'static Mutex<()> {
    OVERLAY_OP_LOCK.get_or_init(|| Mutex::new(()))
}

#[derive(Debug, Clone, Copy)]
struct OverlayGeometry {
    width: f64,
    height: f64,
    x: f64,
    y: f64,
}

fn compute_geometry(app: &AppHandle, cfg: &AppConfig, pinned_hwnd: Option<isize>) -> OverlayGeometry {
    let monitor = app.primary_monitor().ok().flatten();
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
    let width = raw_w.clamp(280.0, 480.0);
    let max_h = (screen_h - EDGE_MARGIN_TOP - EDGE_MARGIN_BOTTOM).max(400.0);
    let height = (width * 16.0 / 9.0).min(max_h * 0.85).min(820.0);

    // If pinned to a usable harness window (and not in standalone mode), anchor inside that harness window's corner
    let (area_x, area_y, area_w, area_h, pad_bottom) = if cfg.pin_to_harness && !cfg.standalone_mode {
        if let Some(rect) = pinned_hwnd.and_then(crate::win_focus::window_rect) {
            let hw = rect.width() as f64 / scale;
            let hh = rect.height() as f64 / scale;
            if hw >= width + 40.0 && hh >= height + 40.0 {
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
            area_x + area_w - width - EDGE_MARGIN_X,
            area_y + area_h - height - pad_bottom,
        ),
        Corner::BottomLeft => (
            area_x + EDGE_MARGIN_X,
            area_y + area_h - height - pad_bottom,
        ),
        Corner::TopRight => (
            area_x + area_w - width - EDGE_MARGIN_X,
            area_y + EDGE_MARGIN_TOP,
        ),
        Corner::TopLeft => (area_x + EDGE_MARGIN_X, area_y + EDGE_MARGIN_TOP),
    };

    OverlayGeometry {
        width: width.round(),
        height: height.round(),
        x: x.round(),
        y: y.round(),
    }
}

fn ensure_overlay_window(
    app: &AppHandle,
    cfg: &AppConfig,
    pinned_hwnd: Option<isize>,
) -> Result<WebviewWindow, String> {
    if let Some(win) = app.get_webview_window(OVERLAY_LABEL) {
        return Ok(win);
    }

    let url = Url::parse(&cfg.target_url()).map_err(|e| format!("Invalid URL: {e}"))?;
    let geom = compute_geometry(app, cfg, pinned_hwnd);
    let profile_dir = webview_profile_dir(app);
    let _ = fs::create_dir_all(&profile_dir);

    let init_bootstrap = format!(
        "window.__VIBESCROLL_INIT__ = {{ autoScroll: {}, unmuteOnShow: {}, alwaysOpen: {}, standaloneMode: {}, volume: {}, playbackRate: {}, accentHex: {:?}, language: {:?}, logoDataUri: {:?}, startHidden: {} }};\n{}",
        cfg.auto_scroll,
        cfg.unmute_on_show,
        cfg.always_open,
        cfg.standalone_mode,
        cfg.volume,
        cfg.playback_rate,
        cfg.accent_hex(),
        cfg.language,
        logo_data_uri(),
        !app.state::<SharedState>().should_still_show(),
        INJECT_JS
    );

    let app_for_nav = app.clone();
    let mut builder =
        WebviewWindowBuilder::new(app, OVERLAY_LABEL, WebviewUrl::External(url))
            .title("VibeScroll")
            .inner_size(geom.width, geom.height)
            .position(geom.x, geom.y)
            .resizable(true)
            .always_on_top(cfg.always_on_top)
            .decorations(!cfg.frameless)
            .skip_taskbar(true)
            .focused(false)
            .visible(false)
            .background_color(tauri::window::Color(11, 11, 14, 255))
            .data_directory(profile_dir)
            .initialization_script(init_bootstrap)
            .on_navigation(move |nav_url| {
                if nav_url.host_str() == Some("vibescroll.internal") {
                    match nav_url.path() {
                        "/open-settings" => {
                            let handle = app_for_nav.clone();
                            thread::spawn(move || {
                                crate::show_settings_window(&handle);
                            });
                        }
                        "/hide-overlay" => {
                            let handle = app_for_nav.clone();
                            thread::spawn(move || {
                                let shared = handle.state::<SharedState>();
                                shared.manual_hide_blocking(&handle);
                            });
                        }
                        "/set-auto-scroll" => {
                            let enabled = nav_url
                                .query()
                                .map(|q| q.contains("enabled=1") || q.contains("enabled=true"))
                                .unwrap_or(true);
                            let handle = app_for_nav.clone();
                            thread::spawn(move || {
                                let shared = handle.state::<SharedState>();
                                let mut updated = shared.get_config();
                                updated.auto_scroll = enabled;
                                shared.update_config(updated.clone());
                                let _ = crate::config::save_config(&handle, &updated);
                            });
                        }
                        "/set-volume" => {
                            let level = nav_url
                                .query()
                                .and_then(|q| {
                                    q.split('&')
                                        .find_map(|p| p.strip_prefix("level="))
                                        .and_then(|v| v.parse::<f32>().ok())
                                })
                                .unwrap_or(0.7)
                                .clamp(0.0, 1.0);
                            let handle = app_for_nav.clone();
                            thread::spawn(move || {
                                let shared = handle.state::<SharedState>();
                                let mut updated = shared.get_config();
                                updated.volume = level;
                                shared.update_config(updated.clone());
                                let _ = crate::config::save_config(&handle, &updated);
                            });
                        }
                        "/set-speed" => {
                            let rate = nav_url
                                .query()
                                .and_then(|q| {
                                    q.split('&')
                                        .find_map(|p| p.strip_prefix("rate="))
                                        .and_then(|v| v.parse::<f32>().ok())
                                })
                                .unwrap_or(1.0);
                            let clean_rate = if rate >= 1.75 { 2.0 } else { 1.0 };
                            let handle = app_for_nav.clone();
                            thread::spawn(move || {
                                let shared = handle.state::<SharedState>();
                                let mut updated = shared.get_config();
                                updated.playback_rate = clean_rate;
                                shared.update_config(updated.clone());
                                let _ = crate::config::save_config(&handle, &updated);
                            });
                        }
                        "/set-platform" => {
                            let platform_key = nav_url
                                .query()
                                .and_then(|q| {
                                    q.split('&').find_map(|p| p.strip_prefix("p="))
                                })
                                .unwrap_or("instagram")
                                .to_string();
                            let handle = app_for_nav.clone();
                            thread::spawn(move || {
                                let target_platform = match platform_key.as_str() {
                                    "tiktok" => crate::config::Platform::Tiktok,
                                    "youtube" => crate::config::Platform::Youtube,
                                    _ => crate::config::Platform::Instagram,
                                };
                                let shared = handle.state::<SharedState>();
                                let mut updated = shared.get_config();
                                if updated.platform != target_platform {
                                    updated.platform = target_platform;
                                    shared.update_config(updated.clone());
                                    let _ = crate::config::save_config(&handle, &updated);
                                }
                                // Navigation is performed directly inside WebView via location.replace()
                                // to avoid re-entrant cross-thread WebView2 COM Navigate deadlocks (Event 1002).
                            });
                        }
                        "/set-always-open" => {
                            let enabled = nav_url
                                .query()
                                .map(|q| q.contains("enabled=1") || q.contains("enabled=true"))
                                .unwrap_or(false);
                            let handle = app_for_nav.clone();
                            thread::spawn(move || {
                                let shared = handle.state::<SharedState>();
                                shared.set_always_open(&handle, enabled);
                            });
                        }
                        _ => {}
                    }
                    return false;
                }
                true
            });

    #[cfg(target_os = "windows")]
    {
        builder = builder.additional_browser_args(
            "--disable-features=msWebOOUI,msPdfOOUI,msSmartScreenProtection --autoplay-policy=no-user-gesture-required",
        );
    }

    let win = builder
        .build()
        .map_err(|e| format!("Failed to create overlay window: {e}"))?;

    // Closing the overlay hides and mutes it instead of destroying the login session
    let app_for_close = app.clone();
    win.on_window_event(move |event| {
        if let WindowEvent::CloseRequested { api, .. } = event {
            api.prevent_close();
            hide_overlay_async(&app_for_close);
        }
    });

    Ok(win)
}

fn sync_js_flags(win: &WebviewWindow, cfg: &AppConfig) {
    let script = format!(
        "window.__VIBESCROLL__?.setAutoScroll({}); window.__VIBESCROLL__?.setUnmuteOnShow({}); window.__VIBESCROLL__?.setAlwaysOpen({}); window.__VIBESCROLL__?.setStandaloneMode({}); window.__VIBESCROLL__?.setVolume({}); window.__VIBESCROLL__?.setSpeed({}); window.__VIBESCROLL__?.setTheme({:?}); window.__VIBESCROLL__?.setLanguage({:?});",
        cfg.auto_scroll,
        cfg.unmute_on_show,
        cfg.always_open,
        cfg.standalone_mode,
        cfg.volume,
        cfg.playback_rate,
        cfg.accent_hex(),
        cfg.language
    );
    let _ = win.eval(&script);
}

/// IMPORTANT (Windows WebView2): Never wrap WebviewWindowBuilder::build() in
/// run_on_main_thread, as tao/wry proxies creation onto the event loop itself
/// and nesting causes a COM initialization deadlock.
///
/// Also never attach cross-process GWLP_HWNDPARENT ownership (causes Event 1002
/// Application Hang between WebView2 and Electron harnesses). Instead, keep the
/// overlay topmost only while the pinned harness is foreground; `state.rs`
/// suspends/hides it immediately when another window takes focus.
fn apply_window_pinning(win: &WebviewWindow, cfg: &AppConfig, _pinned_hwnd: Option<isize>) {
    let want_topmost = cfg.pin_to_harness || cfg.always_on_top;
    let _ = win.set_always_on_top(want_topmost);
}

pub fn show_overlay_sync(app: &AppHandle, focus: bool) -> Result<(), String> {
    let _guard = op_lock().lock().unwrap_or_else(|e| e.into_inner());
    let shared = app.state::<SharedState>();

    // Re-check after acquiring op_lock: if /idle arrived while waiting, abort so no audio leaks.
    if !shared.should_still_show() {
        shared.mark_show_finished();
        return Ok(());
    }

    let cfg = shared.get_config();
    let pinned_hwnd = shared.get_pinned_hwnd();

    let win = match ensure_overlay_window(app, &cfg, pinned_hwnd) {
        Ok(w) => w,
        Err(err) => {
            shared.set_error(Some(err.clone()));
            shared.mark_show_finished();
            return Err(err);
        }
    };

    // Re-check again in case /idle arrived during cold WebView2 initialization
    if !shared.should_still_show() {
        let _ = win.eval("window.__VIBESCROLL__?.pauseAndMute();");
        let _ = win.hide();
        shared.set_overlay_visible(false);
        shared.mark_show_finished();
        return Ok(());
    }

    let geom = compute_geometry(app, &cfg, pinned_hwnd);
    let _ = win.set_size(LogicalSize::new(geom.width, geom.height));
    let _ = win.set_position(LogicalPosition::new(geom.x, geom.y));
    let _ = win.set_decorations(!cfg.frameless);
    apply_window_pinning(&win, &cfg, pinned_hwnd);
    let _ = win.unminimize();
    if let Err(e) = win.show() {
        shared.mark_show_finished();
        return Err(format!("Failed to show overlay: {e}"));
    }
    if focus {
        let _ = win.set_focus();
    }
    sync_js_flags(&win, &cfg);

    if let Some(deferred_url) = shared.take_pending_url() {
        let _ = win.eval("window.__VIBESCROLL__?.showSplash();");
        if let Ok(url) = Url::parse(&deferred_url) {
            let _ = win.navigate(url);
        }
    } else {
        let resume_js = format!(
            "window.__VIBESCROLL__?.resumePlayback({});",
            cfg.unmute_on_show
        );
        let _ = win.eval(&resume_js);
    }

    shared.set_overlay_visible(true);
    shared.mark_show_finished();
    shared.set_error(None);
    Ok(())
}

pub fn hide_overlay_sync(app: &AppHandle) {
    hide_overlay_internal(app, true);
}

pub fn suspend_overlay_async(app: &AppHandle) {
    let app_handle = app.clone();
    thread::spawn(move || {
        hide_overlay_internal(&app_handle, false);
    });
}

fn hide_overlay_internal(app: &AppHandle, clear_manual: bool) {
    let _guard = op_lock().lock().unwrap_or_else(|e| e.into_inner());
    if let Some(win) = app.get_webview_window(OVERLAY_LABEL) {
        let _ = win.eval("window.__VIBESCROLL__?.pauseAndMute();");
        let _ = win.hide();
    }
    let shared = app.state::<SharedState>();
    shared.set_overlay_visible(false);
    shared.mark_show_finished();
    if clear_manual {
        shared.clear_manual_pin();
    }
}

pub fn prewarm_overlay_async(app: &AppHandle) {
    let app_handle = app.clone();
    thread::spawn(move || {
        let _guard = op_lock().lock().unwrap_or_else(|e| e.into_inner());
        if app_handle.get_webview_window(OVERLAY_LABEL).is_some() {
            return;
        }
        let shared = app_handle.state::<SharedState>();
        let cfg = shared.get_config();
        let pinned_hwnd = shared.get_pinned_hwnd();
        if let Ok(win) = ensure_overlay_window(&app_handle, &cfg, pinned_hwnd) {
            let _ = win.eval("window.__VIBESCROLL__?.pauseAndMute();");
        }
    });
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

pub fn next_video_async(app: &AppHandle) {
    let app_handle = app.clone();
    thread::spawn(move || {
        if let Some(win) = app_handle.get_webview_window(OVERLAY_LABEL) {
            let _ = win.eval("window.__VIBESCROLL__?.nextVideo();");
        }
    });
}

pub fn apply_config_to_overlay_async(app: &AppHandle, navigate_url: Option<String>) {
    let app_handle = app.clone();
    thread::spawn(move || {
        let _guard = op_lock().lock().unwrap_or_else(|e| e.into_inner());
        let shared = app_handle.state::<SharedState>();
        let cfg = shared.get_config();
        let pinned_hwnd = shared.get_pinned_hwnd();
        let visible = shared.is_overlay_visible();
        if let Some(win) = app_handle.get_webview_window(OVERLAY_LABEL) {
            let geom = compute_geometry(&app_handle, &cfg, pinned_hwnd);
            let _ = win.set_size(LogicalSize::new(geom.width, geom.height));
            let _ = win.set_position(LogicalPosition::new(geom.x, geom.y));
            let _ = win.set_decorations(!cfg.frameless);
            apply_window_pinning(&win, &cfg, pinned_hwnd);
            sync_js_flags(&win, &cfg);
            if let Some(url_str) = navigate_url {
                if visible {
                    shared.set_pending_url(None);
                    let _ = win.eval("window.__VIBESCROLL__?.showSplash();");
                    if let Ok(url) = Url::parse(&url_str) {
                        let _ = win.navigate(url);
                    }
                } else {
                    // Defer navigation until overlay becomes visible so hidden webview never autoplays audio
                    shared.set_pending_url(Some(url_str));
                }
            }
        }
    });
}
