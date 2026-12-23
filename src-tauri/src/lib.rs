mod ai_tools;
mod bubble;
mod config;
mod friends;
mod friends_sync;
mod gamepad;
mod hotkey;
mod overlay;
mod server;
mod state;
mod updates;
mod win_focus;

use config::{load_config, AppConfig, AppMode, Platform};
use friends::{FriendsSnapshot, FriendsStore};
use overlay::{
    hide_overlay_sync, next_video_async, open_login_window_async, reload_friends_pane_async,
    sync_panes_async,
};
use server::spawn_hook_server;
use state::{PaneId, SharedState, StatusSnapshot};
use std::thread;
use tauri::menu::{Menu, MenuItem, PredefinedMenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{AppHandle, Manager, RunEvent, State, WebviewUrl, WebviewWindowBuilder};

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

    if prev.game_mode != clean.game_mode {
        hotkey::set_game_mode(clean.game_mode);
    }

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
        let _ = settings_win.close();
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

#[derive(serde::Serialize)]
struct MonitorInfo {
    name: String,
    x: i32,
    y: i32,
    width: u32,
    height: u32,
    primary: bool,
}

#[tauri::command]
async fn list_monitors(app: AppHandle) -> Result<Vec<MonitorInfo>, String> {
    let primary = app.primary_monitor().ok().flatten();
    let primary_pos = primary.as_ref().map(|m| *m.position());
    Ok(app
        .available_monitors()
        .map_err(|e| e.to_string())?
        .into_iter()
        .map(|m| MonitorInfo {
            name: m.name().cloned().unwrap_or_default(),
            x: m.position().x,
            y: m.position().y,
            width: m.size().width,
            height: m.size().height,
            primary: Some(*m.position()) == primary_pos,
        })
        .collect())
}

/// Waits for a controller button. `None` when nothing was pressed in time.
#[tauri::command]
async fn capture_gamepad_button() -> Result<Option<String>, String> {
    tauri::async_runtime::spawn_blocking(|| {
        gamepad::capture_button(std::time::Duration::from_secs(8)).map(|b| b.encode())
    })
    .await
    .map_err(|e| e.to_string())
}

#[tauri::command]
async fn update_status(app: AppHandle, refresh: bool) -> Result<updates::UpdateStatus, String> {
    if refresh {
        updates::check(&app).await?;
    }
    Ok(updates::status(&app))
}

#[tauri::command]
async fn install_update(app: AppHandle) -> Result<(), String> {
    updates::install(&app).await
}

#[tauri::command]
async fn ai_tools_status() -> Result<Vec<ai_tools::ToolStatus>, String> {
    Ok(ai_tools::status())
}

#[tauri::command]
async fn set_ai_tool(id: String, connect: bool) -> Result<Vec<ai_tools::ToolStatus>, String> {
    let tool = ai_tools::Tool::from_id(&id).ok_or("Unknown tool")?;
    if connect {
        tool.connect()?;
    } else {
        tool.disconnect()?;
    }
    Ok(ai_tools::status())
}

#[tauri::command]
async fn create_shortcuts() -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(write_shortcuts)
        .await
        .map_err(|e| e.to_string())?
}

/// Desktop and Start Menu shortcuts to the running exe.
#[cfg(target_os = "windows")]
fn write_shortcuts() -> Result<(), String> {
    use std::os::windows::process::CommandExt;
    const CREATE_NO_WINDOW: u32 = 0x0800_0000;
    // The path travels in an environment variable so no quoting rules apply to it
    const SCRIPT: &str = "$ErrorActionPreference='Stop'; $s=New-Object -ComObject WScript.Shell; \
        foreach($d in 'Desktop','Programs'){ \
        $l=$s.CreateShortcut((Join-Path ([Environment]::GetFolderPath($d)) 'VibeScroll.lnk')); \
        $l.TargetPath=$env:VIBESCROLL_EXE; $l.WorkingDirectory=Split-Path $env:VIBESCROLL_EXE; $l.Save() }";
    let exe = std::env::current_exe().map_err(|e| e.to_string())?;
    let out = std::process::Command::new("powershell.exe")
        .args(["-NoProfile", "-NonInteractive", "-Command", SCRIPT])
        .env("VIBESCROLL_EXE", exe)
        .creation_flags(CREATE_NO_WINDOW)
        .output()
        .map_err(|e| e.to_string())?;
    if out.status.success() {
        Ok(())
    } else {
        Err(String::from_utf8_lossy(&out.stderr).trim().to_string())
    }
}

#[cfg(not(target_os = "windows"))]
fn write_shortcuts() -> Result<(), String> {
    Err("Only supported on Windows".to_string())
}

/// Full exit. Leaves a marker so AI harness hooks do not start VibeScroll again until the user does.
pub(crate) fn quit_app(app: &AppHandle) {
    let _ = std::fs::write(config::quit_marker_path(app), b"");
    let handle = app.clone();
    thread::spawn(move || {
        hide_overlay_sync(&handle);
        handle.exit(0);
    });
}

#[tauri::command]
async fn quit(app: AppHandle) -> Result<(), String> {
    quit_app(&app);
    Ok(())
}

#[tauri::command]
async fn minimize_player(app: AppHandle, state: State<'_, SharedState>) -> Result<(), String> {
    let shared = state.inner().clone();
    tauri::async_runtime::spawn_blocking(move || shared.minimize_to_bubble(&app))
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
async fn next_video(app: AppHandle) -> Result<(), String> {
    next_video_async(&app);
    Ok(())
}

#[tauri::command]
async fn get_friends_status(store: State<'_, FriendsStore>) -> Result<FriendsSnapshot, String> {
    Ok(store.snapshot())
}

#[tauri::command]
async fn refresh_friends_feed(app: AppHandle) -> Result<(), String> {
    friends_sync::collect_async(&app, friends_sync::Collect::Latest);
    Ok(())
}

#[tauri::command]
async fn friends_replay_all(
    app: AppHandle,
    store: State<'_, FriendsStore>,
) -> Result<(), String> {
    store.start_replay_all();
    reload_friends_pane_async(&app);
    Ok(())
}

#[tauri::command]
async fn friends_switch_platform(
    app: AppHandle,
    state: State<'_, SharedState>,
    platform: String,
) -> Result<(), String> {
    if let Some(pane) = PaneId::from_id(&platform) {
        state.switch_to_single_pane(&app, pane);
    }
    Ok(())
}

pub(crate) fn show_settings_window(app: &AppHandle) {
    if let Some(win) = app.get_webview_window("settings") {
        let _ = win.show();
        let _ = win.unminimize();
        let _ = win.set_focus();
        return;
    }
    // Create Settings on demand and let it destroy on close so it uses 0 MB RAM during normal playback
    let mut builder = WebviewWindowBuilder::new(app, "settings", WebviewUrl::App("index.html".into()))
        .title("VibeScroll")
        .inner_size(760.0, 640.0)
        .min_inner_size(660.0, 520.0)
        .resizable(true)
        .center()
        .visible(true);
    #[cfg(target_os = "windows")]
    {
        builder = builder.additional_browser_args(overlay::BROWSER_ARGS);
    }
    if let Ok(win) = builder.build() {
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
                "quit" => quit_app(app),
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
    if let Some(code) = ai_tools::run_cli(&args) {
        std::process::exit(code);
    }
    let updated = args.iter().any(|a| a == updates::UPDATED_ARG);
    let initial_busy = args
        .iter()
        .find_map(|a| a.strip_prefix("--initial-busy=").map(|s| s.to_string()))
        .filter(|_| !updated);
    let open_settings_on_start = updated || args.iter().any(|a| a == "--settings");

    tauri::Builder::default()
        .plugin(tauri_plugin_updater::Builder::new().build())
        .setup(move |app| {
            let cfg = load_config(app.handle());
            let quit_marker = config::quit_marker_path(app.handle());
            if initial_busy.is_none() {
                let _ = std::fs::remove_file(&quit_marker);
            } else if quit_marker.exists() || !cfg.is_ai_mode() {
                // A harness hook started us, but the user quit on purpose or does not use AI mode
                std::process::exit(0);
            }
            let port = cfg.port;
            let initial_hotkey = cfg.hotkey.clone();
            let initial_game_mode = cfg.game_mode;
            let onboarded = cfg.onboarded;
            let shared = SharedState::new(cfg);
            let friends_store = FriendsStore::new(app.handle());

            app.manage(shared.clone());
            app.manage(friends_store);
            app.manage(updates::AvailableUpdate::default());
            shared.spawn_watchdog(app.handle().clone());
            spawn_hook_server(
                app.handle().clone(),
                shared.clone(),
                port,
                open_settings_on_start,
                initial_busy.clone(),
            );
            hotkey::start_hotkey_service(
                app.handle().clone(),
                shared.clone(),
                &initial_hotkey,
                initial_game_mode,
            );
            gamepad::start_gamepad_service(app.handle().clone(), shared.clone());
            friends_sync::start_watch(app.handle());
            updates::start_update_checks(app.handle());
            setup_tray(app.handle())?;

            if !onboarded {
                // First run: open Settings onboarding so user connects YouTube / Instagram / TikTok first
                show_settings_window(app.handle());
            } else if let Some(sid) = initial_busy.clone() {
                let session = if sid.is_empty() {
                    "default".to_string()
                } else {
                    sid
                };
                shared.mark_busy_immediate(app.handle(), session);
            } else if open_settings_on_start {
                show_settings_window(app.handle());
            } else {
                // Standard launch: jump straight into the standalone shorts player
                shared.manual_show(app.handle(), true);
                // Learn once what is already in the chats; later starts have nothing to do here
                let sync_handle = app.handle().clone();
                thread::spawn(move || {
                    thread::sleep(std::time::Duration::from_secs(20));
                    friends_sync::collect_async(&sync_handle, friends_sync::Collect::Noticed);
                });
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
            list_monitors,
            capture_gamepad_button,
            create_shortcuts,
            update_status,
            install_update,
            ai_tools_status,
            set_ai_tool,
            minimize_player,
            quit,
            get_friends_status,
            refresh_friends_feed,
            friends_replay_all,
            friends_switch_platform,
        ])
        .build(tauri::generate_context!())
        .expect("error while building VibeScroll")
        .run(|_app_handle, event| {
            // Keep tray app alive when on-demand Settings window closes
            if let RunEvent::ExitRequested { api, code, .. } = event {
                if code.is_none() {
                    api.prevent_exit();
                }
            }
        });
}
