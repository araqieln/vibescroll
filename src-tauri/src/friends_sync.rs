//! Reads the Instagram and TikTok message lists in small pages off-screen.
//!
//! Watching (`dm_watch.js`) only looks at the list and lights the badge. Collecting (`dm_collect.js`)
//! opens conversations, which can send a "Seen" receipt, so it runs only when the user opens or
//! refreshes Friends, and once for each platform to learn what is already there.

use crate::config::{webview_profile_dir, Platform};
use crate::friends::{DmBatch, DmVideoItem, FriendsStore, Media};
use crate::overlay::{
    broadcast_flags_to_all, close_and_wait, collect_garbage, handle_internal_command, op_lock, set_low_memory, OVERLAY_LABEL,
};
use crate::state::{PaneId, SharedState};
use std::collections::HashSet;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Mutex;
use std::thread;
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};
use tauri::{AppHandle, Manager, PhysicalPosition, PhysicalSize, Url, WebviewBuilder, WebviewUrl};

const COLLECT_LABEL: &str = "friends-collect";
const CHECK_LABEL: &str = "friends-check";
const LIVE_LABEL: &str = "friends-live";
const MEDIA_LABEL: &str = "friends-media";
const REACT_LABEL: &str = "friends-react";
const ROWS_JS: &str = include_str!("dm_rows.js");
const WATCH_JS: &str = include_str!("dm_watch.js");
const CHAT_JS: &str = include_str!("dm_chat.js");
const COLLECT_JS: &str = include_str!("dm_collect.js");
const REACT_JS: &str = include_str!("dm_react.js");
const MEDIA_JS: &str = include_str!("dm_media.js");

const COLLECT_TIMEOUT: Duration = Duration::from_secs(60);
const REACT_TIMEOUT: Duration = Duration::from_secs(40);
const MEDIA_TIMEOUT: Duration = Duration::from_secs(12);
const CHECK_TIMEOUT: Duration = Duration::from_secs(20);
/// The live page reports at least once a minute.
const LIVE_SILENCE_LIMIT: Duration = Duration::from_secs(150);
const INSTAGRAM_CHECK_EVERY: Duration = Duration::from_secs(300);
const TIKTOK_CHECK_EVERY: Duration = Duration::from_secs(600);
const BACKOFF: Duration = Duration::from_secs(30 * 60);
const WATCH_TICK: Duration = Duration::from_secs(5);

/// Offered by both Instagram and TikTok.
const REACTIONS: [&str; 3] = ["❤️", "😂", "👍"];

const MAX_REPLY_CHARS: usize = 500;

const SOCIAL: [Platform; 2] = [Platform::Instagram, Platform::Tiktok];

fn inbox_url(platform: Platform) -> &'static str {
    match platform {
        Platform::Tiktok => "https://www.tiktok.com/messages",
        _ => "https://www.instagram.com/direct/inbox/",
    }
}

fn is_connected(app: &AppHandle, platform: Platform) -> bool {
    let cfg = app.state::<SharedState>().get_config();
    cfg.platforms.iter().any(|p| p.id == platform && p.connected)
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

#[derive(Clone, Copy, PartialEq, Eq)]
pub enum Collect {
    /// Only the conversations the watch noticed; everything on a platform never read before.
    Noticed,
    /// The latest conversations, for the refresh button.
    Latest,
}

pub fn collect_async(app: &AppHandle, what: Collect) {
    let app = app.clone();
    thread::spawn(move || {
        let store = app.state::<FriendsStore>();
        if !app.state::<SharedState>().get_config().friends_on() || !store.begin_sync() {
            return;
        }
        let mut notes = Vec::new();
        // One after the other, so memory never holds two of these pages at once
        for platform in SOCIAL {
            if !is_connected(&app, platform) {
                continue;
            }
            let rows = store.waiting_rows(platform);
            let targets = if what == Collect::Latest || !store.is_baselined(platform) {
                "null".to_string()
            } else if rows.is_empty() {
                continue;
            } else {
                serde_json::to_string(&rows).unwrap_or_else(|_| "null".into())
            };
            notes.push(format!("{}:{}", platform.id(), collect_platform(&app, platform, &targets, rows)));
        }
        load_media_async(&app);
        store.end_sync(if notes.is_empty() { "nothing_to_collect".into() } else { notes.join(" ") });
        broadcast_flags_to_all(&app);
    });
}

fn collect_platform(app: &AppHandle, platform: Platform, targets: &str, rows: HashSet<String>) -> String {
    let store = app.state::<FriendsStore>();
    store.clear_collect_result();
    let script = format!("window.__VS_TARGETS__ = {targets};\n{ROWS_JS}\n{CHAT_JS}\n{COLLECT_JS}");
    if !open_page(app, COLLECT_LABEL, inbox_url(platform), script) {
        return "page_failed".into();
    }
    let result = wait_for(COLLECT_TIMEOUT, || store.collect_result());
    close_page(app, COLLECT_LABEL);
    match result {
        // Only now: after a failure the badge has to stay
        Some((true, note)) => {
            store.finish_platform(platform, rows);
            note
        }
        Some((false, note)) => note,
        None => "timeout".into(),
    }
}

/// `dm-batch` from the collector: the videos of one conversation.
pub fn on_batch(app: &AppHandle, platform: Platform, data: &str) {
    let Ok(mut batch) = serde_json::from_str::<DmBatch>(data) else {
        return;
    };
    let prefix = match platform {
        Platform::Tiktok => "https://www.tiktok.com/",
        _ => "https://www.instagram.com/",
    };
    batch.items.retain(|it| !it.id.is_empty() && it.url.starts_with(prefix));
    for it in &mut batch.items {
        if !it.avatar.starts_with("https://") {
            it.avatar.clear();
        }
    }
    let store = app.state::<FriendsStore>();
    store.ingest_batch(platform, batch, now_ms());
    broadcast_flags_to_all(app);
}

fn now_ms() -> u64 {
    SystemTime::now().duration_since(UNIX_EPOCH).map_or(0, |d| d.as_millis() as u64)
}

pub fn now_s() -> u64 {
    now_ms() / 1000
}

/// Gets the direct video addresses for what the Friends player shows next.
pub fn load_media_async(app: &AppHandle) {
    static RUNNING: AtomicBool = AtomicBool::new(false);
    if RUNNING.swap(true, Ordering::SeqCst) {
        return;
    }
    let app = app.clone();
    thread::spawn(move || {
        let store = app.state::<FriendsStore>();
        loop {
            let missing = store.take_missing_media(now_s());
            if missing.is_empty() {
                break;
            }
            for platform in SOCIAL {
                let ids: Vec<&str> = missing
                    .iter()
                    .filter(|(p, _)| *p == platform)
                    .filter_map(|(_, id)| id.split_once(':').map(|(_, raw)| raw))
                    .collect();
                match platform {
                    _ if ids.is_empty() => {}
                    Platform::Tiktok => load_tiktok_media(&app, &ids),
                    _ => load_instagram_media(&app, &ids),
                }
            }
            close_page(&app, MEDIA_LABEL);
        }
        RUNNING.store(false, Ordering::SeqCst);
    });
}

/// Instagram answers all at once, in a fraction of a second each.
fn load_instagram_media(app: &AppHandle, ids: &[&str]) {
    let store = app.state::<FriendsStore>();
    store.clear_media_answers();
    let script = format!("window.__VS_IDS__ = {};\n{MEDIA_JS}", serde_json::to_string(ids).unwrap_or_default());
    if open_page(app, MEDIA_LABEL, "https://www.instagram.com/robots.txt", script) {
        wait_for(MEDIA_TIMEOUT, || store.has_media_answer(ids[0]).then_some(()));
    }
}

/// TikTok needs one page per video, about a second each.
fn load_tiktok_media(app: &AppHandle, ids: &[&str]) {
    let store = app.state::<FriendsStore>();
    store.clear_media_answers();
    for (i, id) in ids.iter().enumerate() {
        let url = format!("https://www.tiktok.com/@_/video/{id}#vs={id}");
        let opened = if i == 0 {
            open_page(app, MEDIA_LABEL, &url, MEDIA_JS.to_string())
        } else {
            match (app.get_webview(MEDIA_LABEL), Url::parse(&url)) {
                (Some(page), Ok(url)) => page.navigate(url).is_ok(),
                _ => false,
            }
        };
        if !opened {
            return;
        }
        wait_for(MEDIA_TIMEOUT, || store.has_media_answer(id).then_some(()));
    }
}

#[derive(serde::Deserialize)]
struct MediaReport {
    id: String,
    state: String,
    #[serde(flatten)]
    media: Media,
}

fn is_loadable(media: &Media) -> bool {
    let https = |url: &String| url.starts_with("https://");
    if media.photos.is_empty() {
        https(&media.src)
    } else {
        media.photos.iter().all(https) && (media.src.is_empty() || https(&media.src))
    }
}

/// `dm-media`: addresses of videos; `state` is `ok`, `gone` or `failed`. The page repeats itself.
pub fn on_media(app: &AppHandle, platform: Platform, data: &str) {
    let store = app.state::<FriendsStore>();
    let mut changed = false;
    for report in serde_json::from_str::<Vec<MediaReport>>(data).unwrap_or_default() {
        if !store.add_media_answer(&report.id) {
            continue;
        }
        let id = format!("{}:{}", platform.id(), report.id);
        match report.state.as_str() {
            "ok" if is_loadable(&report.media) => store.set_media(&id, report.media),
            "gone" => store.set_unavailable(&id),
            _ => continue,
        }
        changed = true;
    }
    if changed {
        broadcast_flags_to_all(app);
    }
}

/// Puts an emoji on the message that holds the video. Only ever called from a click in the player.
pub fn react_async(app: &AppHandle, id: String, emoji: String) {
    if !REACTIONS.contains(&emoji.as_str()) {
        return;
    }
    let app = app.clone();
    thread::spawn(move || {
        let store = app.state::<FriendsStore>();
        let Some(item) = store.begin_reaction(&id, &emoji) else {
            return;
        };
        let ok = answer_message(&app, &id, &item, "emoji", &emoji);
        store.end_reaction(&id, &emoji, ok);
        broadcast_flags_to_all(&app);
    });
}

/// Sends a written reply that quotes the message with the video. Only ever called from the player's reply box.
pub fn reply_async(app: &AppHandle, id: String, text: String) {
    let text: String = text.trim().chars().take(MAX_REPLY_CHARS).collect();
    if text.is_empty() {
        return;
    }
    let app = app.clone();
    thread::spawn(move || {
        let store = app.state::<FriendsStore>();
        let Some(item) = store.begin_reply(&id) else {
            return;
        };
        let ok = answer_message(&app, &id, &item, "text", &text);
        store.end_reply(&id, ok);
        broadcast_flags_to_all(&app);
    });
}

/// Finds the message in an off-screen chat page and answers it there. `kind` is `emoji` or `text`.
fn answer_message(app: &AppHandle, id: &str, item: &DmVideoItem, kind: &str, answer: &str) -> bool {
    static ONE_AT_A_TIME: Mutex<()> = Mutex::new(());
    let store = app.state::<FriendsStore>();
    broadcast_flags_to_all(app);
    let _turn = ONE_AT_A_TIME.lock().unwrap_or_else(|e| e.into_inner());
    let raw_id = id.split_once(':').map_or("", |(_, raw)| raw);
    let target = serde_json::json!({ "id": raw_id, "thread": item.thread, kind: answer });
    let is_thread_number = !item.thread.is_empty() && item.thread.bytes().all(|b| b.is_ascii_digit());
    let url = if item.platform == Platform::Instagram && is_thread_number {
        format!("https://www.instagram.com/direct/t/{}/", item.thread)
    } else {
        inbox_url(item.platform).to_string()
    };
    store.clear_react_result();
    let script = format!("window.__VS_REACT__ = {target};\n{ROWS_JS}\n{CHAT_JS}\n{REACT_JS}");
    let result = if open_page(app, REACT_LABEL, &url, script) {
        wait_for(REACT_TIMEOUT, || store.react_result())
    } else {
        None
    };
    close_page(app, REACT_LABEL);
    result == Some(true)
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
    result.is_some_and(|(ok, _)| ok)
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
            if !on || store.is_syncing() {
                live_heard = Instant::now();
                continue;
            }

            if live && app.get_webview(LIVE_LABEL).is_some() {
                match store.take_watch_result(Platform::Instagram) {
                    Some((true, _)) => {
                        instagram.misses = 0;
                        if let Some(page) = app.get_webview(LIVE_LABEL) {
                            set_low_memory(&page, true);
                            collect_garbage(&page);
                        }
                        live_heard = Instant::now();
                    }
                    Some((false, _)) => {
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
