mod config;
mod hotkey;
mod overlay;
mod server;
mod state;
mod win_focus;

use config::{load_config, AppConfig, AppMode, Platform};
use overlay::{hide_overlay_sync, next_video_async, open_login_window_async, sync_panes_async};
use server::spawn_hook_server;
use state::{SharedState, StatusSnapshot};
use std::thread;
use tauri::menu::{Menu, MenuItem, PredefinedMenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{AppHandle, Manager, State, WindowEvent};

#[tauri::command]
async fn get_status(state: State<'_, SharedState>) -> Result<StatusSnapshot, String> {
    let shared = state.inner().clone();
    tauri::async_runtime::spawn_blocking(move || shared.snapshot())
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
async fn get_config(state: State<'_, SharedState>) -> Result<AppConfig, String> {
    Ok(state.get_config())
}

#[tauri::command]
async fn save_config(
    app: AppHandle,
    state: State<'_, SharedState>,
    config: AppConfig,
) -> Result<AppConfig, String> {
    let prev = state.get_config();
    let clean_incoming = config.sanitized();

    // Validate & register global hotkey before persisting
    if prev.hotkey != clean_incoming.hotkey {
        hotkey::update_hotkey(&clean_incoming.hotkey)?;
    }

    let clean = state.mutate_config(&app, |c| {
        *c = clean_incoming.clone();
    })?;

    if (prev.volume - clean.volume).abs() > 0.001 {
        overlay::sync_panes_with_volume_async(&app);
    } else {
        sync_panes_async(&app);
    }

    if prev.mode != clean.mode {
        if clean.mode == AppMode::Free {
            if clean.onboarded {
                state.manual_show(&app, false);
            }
        } else if !clean.always_open {
            let snap = state.snapshot();
            if snap.active_sessions.is_empty() && snap.overlay_visible {
                state.manual_hide(&app);
            }
        }
    } else if clean.is_ai_mode() {
        if !prev.always_open && clean.always_open {
            overlay::show_overlay_async(&app, false);
        } else if prev.always_open && !clean.always_open {
            let snap = state.snapshot();
            if snap.active_sessions.is_empty() && !snap.manual_pin && snap.overlay_visible {
                overlay::hide_overlay_async(&app);
            }
        }
    }

    Ok(clean)
}

#[tauri::command]
async fn set_hotkey(
    app: AppHandle,
    state: State<'_, SharedState>,
    hotkey_str: String,
) -> Result<AppConfig, String> {
    let trimmed = hotkey_str.trim().to_string();
    hotkey::update_hotkey(&trimmed)?;
    state.mutate_config(&app, |c| {
        c.hotkey = trimmed;
    })
}

#[tauri::command]
async fn open_platform_login(app: AppHandle, platform: String) -> Result<(), String> {
    let target = Platform::from_id(&platform)
        .ok_or_else(|| format!("Unknown platform: {platform}"))?;
    open_login_window_async(&app, target);
    Ok(())
}

#[tauri::command]
async fn set_platform_connected(
    app: AppHandle,
    state: State<'_, SharedState>,
    platform: String,
    connected: bool,
) -> Result<AppConfig, String> {
    let target = Platform::from_id(&platform)
        .ok_or_else(|| format!("Unknown platform: {platform}"))?;
    let updated = state.mutate_config(&app, |c| {
        if let Some(entry) = c.platforms.iter_mut().find(|p| p.id == target) {
            entry.connected = connected;
            if connected {
                entry.visible = true;
            }
        }
    })?;
    sync_panes_async(&app);
    Ok(updated)
}

#[tauri::command]
async fn complete_onboarding(
    app: AppHandle,
    state: State<'_, SharedState>,
) -> Result<AppConfig, String> {
    let updated = state.mutate_config(&app, |c| {
        c.onboarded = true;
        // If user skipped all connects, enable YouTube Shorts so player isn't empty
        if !c.platforms.iter().any(|p| p.connected) {
            if let Some(yt) = c.platforms.iter_mut().find(|p| p.id == Platform::Youtube) {
                yt.connected = true;
                yt.visible = true;
            }
            c.platform = Platform::Youtube;
        }
    })?;

    if let Some(settings_win) = app.get_webview_window("settings") {
        let _ = settings_win.hide();
    }
    state.manual_show(&app, true);
    Ok(updated)
}

#[tauri::command]
async fn show_overlay(
    app: AppHandle,
    state: State<'_, SharedState>,
    focus: bool,
) -> Result<StatusSnapshot, String> {
    let shared = state.inner().clone();
    let handle = app.clone();
    tauri::async_runtime::spawn_blocking(move || shared.manual_show_blocking(&handle, focus))
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
async fn hide_overlay(
    app: AppHandle,
    state: State<'_, SharedState>,
) -> Result<StatusSnapshot, String> {
    let shared = state.inner().clone();
    let handle = app.clone();
    tauri::async_runtime::spawn_blocking(move || shared.manual_hide_blocking(&handle))
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
async fn simulate_busy(
    app: AppHandle,
    state: State<'_, SharedState>,
) -> Result<StatusSnapshot, String> {
    Ok(state.mark_busy(&app, "ui-test".to_string()))
}

#[tauri::command]
async fn simulate_idle(
    app: AppHandle,
    state: State<'_, SharedState>,
) -> Result<StatusSnapshot, String> {
    Ok(state.mark_idle(&app, None, true))
}

#[tauri::command]
async fn next_video(app: AppHandle) -> Result<(), String> {
    next_video_async(&app);
    Ok(())
}

pub(crate) fn show_settings_window(app: &AppHandle) {
    if let Some(win) = app.get_webview_window("settings") {
        let _ = win.show();
        let _ = win.unminimize();
        let _ = win.set_focus();
    }
}

fn setup_tray(app: &AppHandle) -> tauri::Result<()> {
    let show_item =
        MenuItem::with_id(app, "toggle_overlay", "Show / Hide Player", true, None::<&str>)?;
    let next_item = MenuItem::with_id(app, "next_video", "Next Video", true, None::<&str>)?;
    let settings_item =
        MenuItem::with_id(app, "open_settings", "Settings", true, None::<&str>)?;
    let sep = PredefinedMenuItem::separator(app)?;
    let quit_item = MenuItem::with_id(app, "quit", "Quit", true, None::<&str>)?;

    let menu = Menu::with_items(
        app,
        &[&show_item, &next_item, &settings_item, &sep, &quit_item],
    )?;

    let mut builder = TrayIconBuilder::with_id("main-tray")
        .menu(&menu)
        .tooltip("VibeScroll")
        .show_menu_on_left_click(false)
        .on_menu_event(|app, event| {
            // Never acquire op_lock synchronously on the main thread (prevents Event 1002 deadlock)
            let handle = app.clone();
            match event.id.as_ref() {
                "toggle_overlay" => {
                    thread::spawn(move || {
                        let shared = handle.state::<SharedState>();
                        let _ = shared.toggle_boss_hide(&handle);
                    });
                }
                "next_video" => {
                    next_video_async(app);
                }
                "open_settings" => show_settings_window(app),
                "quit" => {
                    thread::spawn(move || {
                        hide_overlay_sync(&handle);
                        handle.exit(0);
                    });
                }
                _ => {}
            }
        })
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                ..
            } = event
            {
                show_settings_window(tray.app_handle());
            }
        });

    if let Some(icon) = app.default_window_icon().cloned() {
        builder = builder.icon(icon);
    }

    builder.build(app)?;
    Ok(())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let args: Vec<String> = std::env::args().collect();
    let initial_busy = args
        .iter()
        .find_map(|a| a.strip_prefix("--initial-busy=").map(|s| s.to_string()));
    let open_settings_on_start = args.iter().any(|a| a == "--settings");

    tauri::Builder::default()
        .setup(move |app| {
            let cfg = load_config(app.handle());
            let port = cfg.port;
            let initial_hotkey = cfg.hotkey.clone();
            let onboarded = cfg.onboarded;
            let ai_mode = cfg.is_ai_mode();
            let shared = SharedState::new(cfg);

            app.manage(shared.clone());
            shared.spawn_watchdog(app.handle().clone());
            spawn_hook_server(
                app.handle().clone(),
                shared.clone(),
                port,
                open_settings_on_start,
                initial_busy.clone(),
            );
            hotkey::start_hotkey_service(app.handle().clone(), shared.clone(), &initial_hotkey);
            setup_tray(app.handle())?;

            if let Some(settings_win) = app.get_webview_window("settings") {
                let win_clone = settings_win.clone();
                settings_win.on_window_event(move |event| {
                    if let WindowEvent::CloseRequested { api, .. } = event {
                        api.prevent_close();
                        let _ = win_clone.hide();
                    }
                });
            }

            if !onboarded {
                // First run: open Settings onboarding so user connects YouTube / Instagram / TikTok first
                show_settings_window(app.handle());
            } else if let Some(sid) = initial_busy.clone() {
                if ai_mode {
                    let session = if sid.is_empty() {
                        "default".to_string()
                    } else {
                        sid
                    };
                    shared.mark_busy_immediate(app.handle(), session);
                } else {
                    // AI mode is off: ignore cold hook trigger and stay quiet in tray
                }
            } else if open_settings_on_start {
                show_settings_window(app.handle());
            } else {
                // Standard launch: jump straight into the standalone shorts player
                shared.manual_show(app.handle(), true);
            }

            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            get_status,
            get_config,
            save_config,
            set_hotkey,
            open_platform_login,
            set_platform_connected,
            complete_onboarding,
            show_overlay,
            hide_overlay,
            simulate_busy,
            simulate_idle,
            next_video,
        ])
        .run(tauri::generate_context!())
        .expect("error while running VibeScroll");
}
