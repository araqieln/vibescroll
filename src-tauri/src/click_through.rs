//! Click-through mode: clicks on the video reach the window behind, while the player's own buttons still work.
//! A see-through window gets no mouse messages at all, so a small loop watches the cursor, asks the page
//! what lies under it, and switches the window between "passes the mouse on" and "takes it".

use crate::overlay::pane_at;
use crate::state::SharedState;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::mpsc;
use std::thread;
use std::time::Duration;
use tauri::{AppHandle, Manager};

const TICK: Duration = Duration::from_millis(30);
const IDLE_TICK: Duration = Duration::from_millis(300);
const ANSWER_WAIT: Duration = Duration::from_millis(250);

static PASSING: AtomicBool = AtomicBool::new(false);

/// True while the mouse goes to the window behind the player.
pub fn is_passing() -> bool {
    PASSING.load(Ordering::Relaxed)
}

/// Asks the page under the cursor. `None`: it did not answer in time, keep things as they are.
fn page_takes_mouse(app: &AppHandle, (x, y): (i32, i32)) -> Option<bool> {
    let Some((wv, fx, fy)) = pane_at(app, x, y) else {
        return Some(false);
    };
    let (tx, rx) = mpsc::channel();
    wv.eval_with_callback(
        format!("Boolean(window.__VIBESCROLL__?.takesMouse({fx:.4}, {fy:.4}))"),
        move |answer| {
            let _ = tx.send(answer == "true");
        },
    )
    .ok()?;
    rx.recv_timeout(ANSWER_WAIT).ok()
}

pub fn start(app: &AppHandle) {
    let app = app.clone();
    thread::spawn(move || {
        let shared = app.state::<SharedState>().inner().clone();
        let mut last = (i32::MIN, i32::MIN);
        let mut still = 0u32;
        loop {
            if !(shared.get_config().click_through && shared.is_overlay_visible()) {
                PASSING.store(false, Ordering::Relaxed);
                last = (i32::MIN, i32::MIN);
                thread::sleep(IDLE_TICK);
                continue;
            }
            thread::sleep(TICK);
            let (cursor, pressed) = crate::win_focus::mouse_state();
            // Something may open or close under a resting cursor, so it is asked again now and then
            still = if cursor == last { still + 1 } else { 0 };
            // Never switch in the middle of a click or while a slider is dragged
            if pressed || still % 5 != 0 {
                continue;
            }
            last = cursor;
            let Some(takes) = page_takes_mouse(&app, cursor) else {
                continue;
            };
            if let Some(hwnd) = app.get_window(crate::overlay::OVERLAY_LABEL).and_then(|w| w.hwnd().ok()) {
                // The setting may have been switched off while the page was answering
                if shared.get_config().click_through {
                    crate::win_focus::set_mouse_passing(hwnd.0 as isize, !takes);
                    PASSING.store(!takes, Ordering::Relaxed);
                }
            }
        }
    });
}
