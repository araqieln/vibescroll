mod config;
mod overlay;
mod server;
mod state;
mod win_focus;

use config::{load_config, save_config as persist_config, AppConfig};
use overlay::{apply_config_to_overlay_async, hide_overlay_sync, next_video_async};
use server::spawn_hook_server;
use state::{SharedState, StatusSnapshot};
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
    let old_url = prev.target_url();
    let clean = config.sanitized();
    let new_url = clean.target_url();
    persist_config(&app, &clean)?;
    state.update_config(clean.clone());
    let nav = if old_url != new_url {
        Some(new_url)
    } else {
        None
    };
    apply_config_to_overlay_async(&app, nav);
    if !prev.standalone_mode && clean.standalone_mode {
        // Switching into Standalone Shorts mode: show freely as an independent player
        state.manual_show(&app, false);
    } else if !clean.standalone_mode {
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

#[tauri::command]
async fn toggle_enabled(
    app: AppHandle,
    state: State<'_, SharedState>,
) -> Result<StatusSnapshot, String> {
    let next = !state.get_config().enabled;
    state.set_enabled(&app, next);
    let _ = persist_config(&app, &state.get_config());
    Ok(state.snapshot())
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
        MenuItem::with_id(app, "toggle_overlay", "Show / Hide Overlay", true, None::<&str>)?;
    let next_item = MenuItem::with_id(app, "next_video", "Next Video", true, None::<&str>)?;
    let pause_item = MenuItem::with_id(
        app,
        "toggle_enabled",
        "Pause / Resume Automation",
        true,
        None::<&str>,
    )?;
    let settings_item =
        MenuItem::with_id(app, "open_settings", "Open VibeScroll", true, None::<&str>)?;
    let sep = PredefinedMenuItem::separator(app)?;
    let quit_item = MenuItem::with_id(app, "quit", "Quit", true, None::<&str>)?;

    let menu = Menu::with_items(
        app,
        &[
            &show_item,
            &next_item,
            &pause_item,
            &settings_item,
            &sep,
            &quit_item,
        ],
    )?;

    let mut builder = TrayIconBuilder::with_id("main-tray")
        .menu(&menu)
        .tooltip("VibeScroll")
        .show_menu_on_left_click(false)
        .on_menu_event(|app, event| {
            let shared = app.state::<SharedState>();
            match event.id.as_ref() {
                "toggle_overlay" => {
                    let _ = shared.toggle_overlay(app);
                }
                "next_video" => {
                    next_video_async(app);
                }
                "toggle_enabled" => {
                    let next = !shared.get_config().enabled;
                    shared.set_enabled(app, next);
                    let _ = persist_config(app, &shared.get_config());
                }
                "open_settings" => show_settings_window(app),
                "quit" => {
                    hide_overlay_sync(app);
                    app.exit(0);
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
            let shared = SharedState::new(cfg);

            app.manage(shared.clone());
            shared.spawn_watchdog(app.handle().clone());
            spawn_hook_server(app.handle().clone(), shared.clone(), port);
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

            if let Some(sid) = initial_busy.clone() {
                let session = if sid.is_empty() {
                    "default".to_string()
                } else {
                    sid
                };
                // Cold-launched by a hook: start overlay immediately (no extra debounce on top of boot time)
                shared.mark_busy_immediate(app.handle(), session);
            } else if open_settings_on_start {
                show_settings_window(app.handle());
                overlay::prewarm_overlay_async(app.handle());
            } else {
                // Launched manually without flags: jump straight to the overlay;
                // settings stay hidden until the gear icon or tray is clicked.
                shared.manual_show(app.handle(), true);
            }

            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            get_status,
            get_config,
            save_config,
            show_overlay,
            hide_overlay,
            simulate_busy,
            simulate_idle,
            next_video,
            toggle_enabled,
        ])
        .run(tauri::generate_context!())
        .expect("error while running VibeScroll");
}
