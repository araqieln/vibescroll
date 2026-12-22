//! In-app updates from GitHub Releases. Every update must be signed with the project's private key;
//! the matching public key is in tauri.conf.json.

use serde::Serialize;
use std::sync::Mutex;
use std::thread;
use std::time::Duration;
use tauri::{AppHandle, Emitter, Manager};
use tauri_plugin_updater::{Update, UpdaterExt};

const FIRST_CHECK: Duration = Duration::from_secs(30);
const CHECK_EVERY: Duration = Duration::from_secs(24 * 60 * 60);
/// Tells the restarted app that it comes from an update, whatever started it before.
pub const UPDATED_ARG: &str = "--updated";

/// The newer version found by the last check.
#[derive(Default)]
pub struct AvailableUpdate(Mutex<Option<Update>>);

#[derive(Serialize)]
pub struct UpdateStatus {
    current: String,
    available: Option<String>,
}

/// Copies built from source are updated with git, not with the installer.
fn installed_by_setup() -> bool {
    tauri::utils::platform::bundle_type().is_some()
}

pub fn start_update_checks(app: &AppHandle) {
    if !installed_by_setup() {
        return;
    }
    let handle = app.clone();
    thread::spawn(move || {
        thread::sleep(FIRST_CHECK);
        loop {
            // Offline is normal; the next round tries again
            let _ = tauri::async_runtime::block_on(check(&handle));
            thread::sleep(CHECK_EVERY);
        }
    });
}

pub async fn check(app: &AppHandle) -> Result<(), String> {
    if !installed_by_setup() {
        return Ok(());
    }
    let answer = app
        .updater_builder()
        .installer_arg(UPDATED_ARG)
        .timeout(Duration::from_secs(20))
        .build()
        .map_err(|e| e.to_string())?
        .check()
        .await;
    let found = match answer {
        Ok(found) => found,
        // GitHub answered, but there is no release to update to
        Err(tauri_plugin_updater::Error::ReleaseNotFound) => None,
        Err(e) => return Err(e.to_string()),
    };
    *slot(app) = found;
    crate::overlay::broadcast_flags_to_all(app);
    Ok(())
}

fn slot(app: &AppHandle) -> std::sync::MutexGuard<'_, Option<Update>> {
    let state: &AvailableUpdate = app.state::<AvailableUpdate>().inner();
    state.0.lock().unwrap_or_else(|e| e.into_inner())
}

pub fn is_ready(app: &AppHandle) -> bool {
    slot(app).is_some()
}

pub fn status(app: &AppHandle) -> UpdateStatus {
    UpdateStatus {
        current: app.package_info().version.to_string(),
        available: slot(app).as_ref().map(|u| u.version.clone()),
    }
}

/// Downloads and verifies the update, then hands over to the installer. Only returns on failure:
/// the app exits here and the installer starts the new version.
pub async fn install(app: &AppHandle) -> Result<(), String> {
    let mut update = slot(app).clone().ok_or("No update available")?;
    // Generous, because it covers the whole download on a slow connection
    update.timeout = Some(Duration::from_secs(15 * 60));
    let progress = app.clone();
    let mut received = 0u64;
    let mut shown = 0u64;
    update
        .download_and_install(
            move |chunk, total| {
                received += chunk as u64;
                let percent = total.map_or(0, |t| received * 100 / t.max(1));
                if percent != shown {
                    shown = percent;
                    let _ = progress.emit("vibescroll:update-progress", percent);
                }
            },
            || {},
        )
        .await
        .map_err(|e| e.to_string())
}
