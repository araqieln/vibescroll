//! Looks at the Instagram and TikTok message lists on small pages off-screen, for the red badge.
//! It only reads the list (`dm_watch.js`) and never opens a conversation, so nobody gets a "Seen" receipt.

use crate::config::{webview_profile_dir, Platform};
use crate::friends::FriendsStore;
use crate::overlay::{
    broadcast_flags_to_all, close_and_wait, collect_garbage, handle_internal_command, op_lock, set_low_memory, OVERLAY_LABEL,
};
use crate::state::{PaneId, SharedState};
use std::thread;
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};
use tauri::{AppHandle, Manager, PhysicalPosition, PhysicalSize, Url, WebviewBuilder, WebviewUrl};

const CHECK_LABEL: &str = "friends-check";
const LIVE_LABEL: &str = "friends-live";
const ROWS_JS: &str = include_str!("dm_rows.js");
const WATCH_JS: &str = include_str!("dm_watch.js");

const CHECK_TIMEOUT: Duration = Duration::from_secs(20);
/// The live page reports at least once a minute.
const LIVE_SILENCE_LIMIT: Duration = Duration::from_secs(150);
const INSTAGRAM_CHECK_EVERY: Duration = Duration::from_secs(300);
const TIKTOK_CHECK_EVERY: Duration = Duration::from_secs(600);
const BACKOFF: Duration = Duration::from_secs(30 * 60);
const WATCH_TICK: Duration = Duration::from_secs(5);

const SOCIAL: [Platform; 2] = [Platform::Instagram, Platform::Tiktok];

pub fn inbox_url(platform: Platform) -> &'static str {
    match platform {
        Platform::Tiktok => "https://www.tiktok.com/messages",
        _ => "https://www.instagram.com/direct/inbox/",
    }
}

fn is_connected(app: &AppHandle, platform: Platform) -> bool {
    let cfg = app.state::<SharedState>().get_config();
    cfg.platforms.iter().any(|p| p.id == platform && p.connected)
}

/// The connected sites with messages and how many new videos each has, for the page script.
pub fn chats_json(app: &AppHandle) -> String {
    let store = app.state::<FriendsStore>();
    let chats: serde_json::Map<_, _> =
        SOCIAL.into_iter().filter(|p| is_connected(app, *p)).map(|p| (p.id().to_string(), store.waiting(p).into())).collect();
    serde_json::Value::Object(chats).to_string()
}

/// The message page Friends opens with: where something new waits, else the first connected site.
pub fn first_inbox(app: &AppHandle) -> &'static str {
    let store = app.state::<FriendsStore>();
    let connected: Vec<Platform> = SOCIAL.into_iter().filter(|p| is_connected(app, *p)).collect();
    let site = connected.iter().find(|p| store.waiting(**p) > 0).or(connected.first());
    inbox_url(site.copied().unwrap_or(Platform::Instagram))
}

/// Opens an inbox outside the visible area. Needs the player window, which exists once it was shown.
pub(crate) fn open_page(app: &AppHandle, label: &str, url: &str, script: String) -> bool {
    let _guard = op_lock().lock().unwrap_or_else(|e| e.into_inner());
    let (Some(host), Ok(url)) = (app.get_window(OVERLAY_LABEL), Url::parse(url)) else {
        return false;
    };
    close_and_wait(app, label);
    let app_nav = app.clone();
    #[allow(unused_mut)]
    let mut builder = WebviewBuilder::new(label, WebviewUrl::External(url))
        .data_directory(webview_profile_dir(app))
        .initialization_script(script)
        .on_navigation(move |nav_url| {
            if nav_url.host_str() == Some("vibescroll.internal") {
                handle_internal_command(&app_nav, PaneId::Friends, nav_url);
                return false;
            }
            true
        });
    #[cfg(target_os = "windows")]
    {
        builder = builder.additional_browser_args(crate::overlay::BROWSER_ARGS);
    }
    host.add_child(builder, PhysicalPosition::new(-4000, -4000), PhysicalSize::new(1500, 960)).is_ok()
}

pub(crate) fn close_page(app: &AppHandle, label: &str) {
    if app.get_webview(label).is_some() {
        let _guard = op_lock().lock().unwrap_or_else(|e| e.into_inner());
        close_and_wait(app, label);
    }
}

pub(crate) fn wait_for<T>(timeout: Duration, mut poll: impl FnMut() -> Option<T>) -> Option<T> {
    let start = Instant::now();
    while start.elapsed() < timeout {
        if let Some(value) = poll() {
            return Some(value);
        }
        thread::sleep(Duration::from_millis(100));
    }
    None
}

pub fn now_s() -> u64 {
    SystemTime::now().duration_since(UNIX_EPOCH).map_or(0, |d| d.as_secs())
}

/// `dm-watch-done`: a reading of the inbox list.
pub fn on_watch_report(app: &AppHandle, platform: Platform, ok: bool, note: String, ids: &str) {
    let store = app.state::<FriendsStore>();
    let rows = ids.split('.').filter(|s| !s.is_empty()).map(String::from).collect();
    let changed = ok && store.set_waiting(platform, rows);
    store.set_watch_result(platform, ok, note);
    if changed {
        broadcast_flags_to_all(app);
    }
}

fn watch_script(live: bool) -> String {
    format!("window.__VS_LIVE__ = {live};\n{ROWS_JS}\n{WATCH_JS}")
}

/// Loads one inbox list for a few seconds. Returns whether it could be read.
pub fn check_once(app: &AppHandle, platform: Platform) -> bool {
    let store = app.state::<FriendsStore>();
    store.take_watch_result(platform);
    let opened = open_page(app, CHECK_LABEL, inbox_url(platform), watch_script(false));
    let result = if opened { wait_for(CHECK_TIMEOUT, || store.take_watch_result(platform)) } else { None };
    close_page(app, CHECK_LABEL);
    result == Some(true)
}

/// When to look next, and to stop knocking for a while after three misses (signed out or rate limited).
struct Pace {
    next: Instant,
    misses: u32,
}

impl Pace {
    fn starting_in(delay: Duration) -> Self {
        Self { next: Instant::now() + delay, misses: 0 }
    }

    fn due(&self) -> bool {
        Instant::now() >= self.next
    }

    fn done(&mut self, ok: bool, every: Duration) {
        self.misses = if ok { 0 } else { self.misses + 1 };
        self.next = Instant::now() + if self.misses >= 3 { BACKOFF } else { every };
    }
}

/// Keeps the red badge current without the user pressing refresh, while the player or bubble is on screen.
pub fn start_watch(app: &AppHandle) {
    let app = app.clone();
    thread::spawn(move || {
        let store = app.state::<FriendsStore>();
        let mut instagram = Pace::starting_in(Duration::from_secs(10));
        let mut tiktok = Pace::starting_in(Duration::from_secs(40));
        let mut live_heard = Instant::now();
        loop {
            thread::sleep(WATCH_TICK);
            let shared = app.state::<SharedState>();
            let cfg = shared.get_config();
            let in_use = shared.is_overlay_visible() || crate::bubble::peek().is_some();
            let on = cfg.friends_on() && in_use;
            let live = on && cfg.friends_live && is_connected(&app, Platform::Instagram);
            if !live {
                close_page(&app, LIVE_LABEL);
            }
            if !on {
                live_heard = Instant::now();
                continue;
            }

            if live && app.get_webview(LIVE_LABEL).is_some() {
                match store.take_watch_result(Platform::Instagram) {
                    Some(true) => {
                        instagram.misses = 0;
                        if let Some(page) = app.get_webview(LIVE_LABEL) {
                            set_low_memory(&page, true);
                            collect_garbage(&page);
                        }
                        live_heard = Instant::now();
                    }
                    Some(false) => {
                        close_page(&app, LIVE_LABEL);
                        instagram.done(false, WATCH_TICK);
                    }
                    None if live_heard.elapsed() > LIVE_SILENCE_LIMIT => {
                        close_page(&app, LIVE_LABEL);
                        instagram.done(false, WATCH_TICK);
                    }
                    None => {}
                }
            } else if live && instagram.due() {
                store.take_watch_result(Platform::Instagram);
                live_heard = Instant::now();
                if !open_page(&app, LIVE_LABEL, inbox_url(Platform::Instagram), watch_script(true)) {
                    instagram.done(false, WATCH_TICK);
                }
            } else if !live && instagram.due() && is_connected(&app, Platform::Instagram) {
                instagram.done(check_once(&app, Platform::Instagram), INSTAGRAM_CHECK_EVERY);
            }

            if tiktok.due() && is_connected(&app, Platform::Tiktok) {
                tiktok.done(check_once(&app, Platform::Tiktok), TIKTOK_CHECK_EVERY);
            }
        }
    });
}
