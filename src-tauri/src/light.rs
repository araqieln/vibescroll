//! Saver mode's light feed: Instagram and TikTok videos play from their direct addresses on one nearly
//! empty page. The site itself is only opened off-screen for a few seconds to collect the next videos.

use crate::config::Platform;
use crate::friends_sync::{close_page, now_s, open_page, wait_for};
use crate::overlay::broadcast_flags_to_all;
use crate::state::{PaneId, SharedState};
use serde::{Deserialize, Serialize};
use std::collections::{HashMap, HashSet};
use std::fs;
use std::path::PathBuf;
use std::sync::Mutex;
use std::thread;
use std::time::Duration;
use tauri::{AppHandle, Manager};

const COLLECT_LABEL: &str = "light-collect";
const COLLECT_JS: &str = include_str!("light_collect.js");
const COLLECT_TIMEOUT: Duration = Duration::from_secs(40);
/// Collecting starts when this many videos are left.
const LOW_WATER: usize = 12;
/// In a row, when nothing at all arrives.
const MAX_TRIES: u32 = 2;
/// Watched ones kept for scrolling back.
const KEEP_BEHIND: usize = 6;
const EXPIRY_MARGIN_S: u64 = 60;
/// Per platform; enough to not see last week's videos again.
const MAX_REMEMBERED: usize = 2000;

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(default)]
pub struct LightItem {
    id: String,
    url: String,
    /// The video; for a photo post its music, which may be missing.
    src: String,
    poster: String,
    photos: Vec<String>,
    expires: u64,
}

/// Saved in `light.json`, so the next start plays what is left without waiting for the site.
#[derive(Default, Serialize, Deserialize)]
#[serde(default)]
struct Feed {
    items: Vec<LightItem>,
    at: usize,
    /// Oldest first. The site does not know what was watched and may send it again.
    given: Vec<String>,
    #[serde(skip)]
    collecting: bool,
    #[serde(skip)]
    done: bool,
    /// Videos were asked for while a collection was already running.
    #[serde(skip)]
    again: bool,
    /// The site sent only videos that were shown before.
    #[serde(skip)]
    only_known: bool,
    /// Counts up when the list starts over.
    #[serde(skip)]
    visit: u64,
}

impl Feed {
    fn left(&self) -> usize {
        self.items.len().saturating_sub(self.at + 1)
    }

    fn add(&mut self, items: Vec<LightItem>) -> usize {
        let before = self.items.len();
        let mut known: HashSet<String> = self.given.iter().cloned().collect();
        for it in items {
            let https = |url: &String| url.starts_with("https://");
            let playable = if it.photos.is_empty() { https(&it.src) } else { it.photos.iter().all(https) };
            if playable && !it.id.is_empty() && known.insert(it.id.clone()) {
                self.given.push(it.id.clone());
                self.items.push(it);
            }
        }
        let excess = self.given.len().saturating_sub(MAX_REMEMBERED);
        self.given.drain(..excess);
        self.items.len() - before
    }

    /// Whether the site's page has to be opened once more. Otherwise the collection is over.
    fn goes_on(&mut self, wanted: bool, tries: u32) -> bool {
        let asked = std::mem::take(&mut self.again) && self.left() < LOW_WATER;
        let empty = wanted && self.items.is_empty() && tries < MAX_TRIES;
        if empty && self.only_known {
            // Better an old video than none
            self.given.clear();
        }
        self.collecting = asked || empty;
        self.done = false;
        self.only_known = false;
        self.collecting
    }

    fn go_to(&mut self, id: &str) {
        if let Some(i) = self.items.iter().position(|it| it.id == id) {
            let drop = i.saturating_sub(KEEP_BEHIND);
            self.items.drain(..drop);
            self.at = i - drop;
        }
    }

    fn remove(&mut self, id: &str) {
        if let Some(i) = self.items.iter().position(|it| it.id == id) {
            self.items.remove(i);
            if i < self.at {
                self.at -= 1;
            }
        }
    }

    /// The addresses are signed for some hours; what is left after a long break is useless.
    fn drop_expired(&mut self, now: u64) {
        let current = self.items.get(self.at).map(|it| it.id.clone());
        self.items.retain(|it| it.expires > now + EXPIRY_MARGIN_S);
        self.at = current.and_then(|id| self.items.iter().position(|it| it.id == id)).unwrap_or(0);
    }
}

pub struct LightStore {
    feeds: Mutex<HashMap<Platform, Feed>>,
    path: PathBuf,
}

impl LightStore {
    pub fn new(app: &AppHandle) -> Self {
        Self::open(crate::config::config_path(app).with_file_name("light.json"))
    }

    fn open(path: PathBuf) -> Self {
        // Only a list of waiting videos: if it cannot be read, a new one is collected
        let feeds = fs::read_to_string(&path).ok().and_then(|raw| serde_json::from_str(&raw).ok()).unwrap_or_default();
        Self { feeds: Mutex::new(feeds), path }
    }

    fn with<T>(&self, platform: Platform, act: impl FnOnce(&mut Feed) -> T) -> T {
        act(self.feeds.lock().unwrap_or_else(|e| e.into_inner()).entry(platform).or_default())
    }

    fn change<T>(&self, platform: Platform, act: impl FnOnce(&mut Feed) -> T) -> T {
        let result = self.with(platform, act);
        let feeds = self.feeds.lock().unwrap_or_else(|e| e.into_inner());
        if let Ok(body) = serde_json::to_string(&*feeds) {
            let tmp = self.path.with_extension("json.tmp");
            if fs::write(&tmp, body).is_ok() {
                let _ = fs::rename(&tmp, &self.path);
            }
        }
        result
    }

    /// What the player page shows, in the shape the Friends player uses.
    pub fn player_json(&self, platform: Platform) -> String {
        self.with(platform, |feed| {
            serde_json::json!({
                "queue": feed.items,
                "current": feed.items.get(feed.at).map(|it| &it.id),
                "visit": feed.visit,
                "syncing": feed.collecting,
                "saved": feed.items.len(),
            })
            .to_string()
        })
    }
}

/// The platform whose light feed this pane shows. YouTube and X have no direct addresses, so they keep their page.
pub fn platform_of(app: &AppHandle, pane: PaneId) -> Option<Platform> {
    let platform = pane.as_platform().filter(|p| matches!(p, Platform::Instagram | Platform::Tiktok))?;
    app.state::<SharedState>().get_config().saver_mode.then_some(platform)
}

/// The page has loaded, or came back after a break.
pub fn on_ready(app: &AppHandle, platform: Platform) {
    app.state::<LightStore>().change(platform, |feed| feed.drop_expired(now_s()));
    refill(app, platform);
}

pub fn on_moved(app: &AppHandle, platform: Platform, id: &str) {
    app.state::<LightStore>().change(platform, |feed| feed.go_to(id));
    refill(app, platform);
}

pub fn on_broken(app: &AppHandle, platform: Platform, id: &str) {
    app.state::<LightStore>().change(platform, |feed| feed.remove(id));
    refill(app, platform);
}

/// Refresh button: forget what is waiting and ask the site for new videos.
pub fn start_over(app: &AppHandle, platform: Platform) {
    app.state::<LightStore>().change(platform, |feed| {
        feed.items.clear();
        feed.at = 0;
        feed.visit += 1;
    });
}

pub fn on_items(app: &AppHandle, platform: Platform, data: &str) {
    let items = serde_json::from_str::<Vec<LightItem>>(data).unwrap_or_default();
    let added = app.state::<LightStore>().change(platform, |feed| {
        let sent = !items.is_empty();
        let added = feed.add(items);
        feed.only_known |= sent && added == 0;
        added
    });
    if added > 0 {
        broadcast_flags_to_all(app);
    }
}

pub fn on_done(app: &AppHandle, platform: Platform) {
    app.state::<LightStore>().with(platform, |feed| feed.done = true);
}

/// Collects more videos if few are left. The site's page lives only while this runs.
fn refill(app: &AppHandle, platform: Platform) {
    let store = app.state::<LightStore>();
    let start = store.with(platform, |feed| {
        let low = feed.left() < LOW_WATER;
        let start = low && !feed.collecting;
        if start {
            feed.collecting = true;
            feed.done = false;
        } else if low {
            feed.again = true;
        }
        start
    });
    broadcast_flags_to_all(app);
    if !start {
        return;
    }
    let app = app.clone();
    thread::spawn(move || {
        // One page for all platforms: a quick tab change waits for the other one to finish
        static ONE_AT_A_TIME: Mutex<()> = Mutex::new(());
        let _turn = ONE_AT_A_TIME.lock().unwrap_or_else(|e| e.into_inner());
        let store = app.state::<LightStore>();
        // Not wanted: the user went to another tab, to the bubble or out of saver mode
        let is_wanted = || {
            let shared = app.state::<SharedState>();
            shared.get_config().saver_mode
                && shared.get_active_panes().contains(&PaneId::from_platform(platform))
                && crate::bubble::peek().is_none()
        };
        let mut tries = 0;
        loop {
            tries += 1;
            // The refresh button starts the list over, so what this page still sends comes too late
            let visit = store.with(platform, |feed| feed.visit);
            if open_page(&app, COLLECT_LABEL, platform.feed_url(), COLLECT_JS.to_string()) {
                wait_for(COLLECT_TIMEOUT, || {
                    (!is_wanted() || store.with(platform, |feed| feed.done || feed.visit != visit)).then_some(())
                });
            }
            close_page(&app, COLLECT_LABEL);
            let wanted = is_wanted();
            if !store.with(platform, |feed| feed.goes_on(wanted, tries)) {
                break;
            }
        }
        broadcast_flags_to_all(&app);
    });
}

#[cfg(test)]
mod tests {
    use super::*;

    fn items(ids: &[&str]) -> Vec<LightItem> {
        ids.iter()
            .map(|id| LightItem { id: id.to_string(), src: "https://x/v.mp4".into(), expires: 1000, ..Default::default() })
            .collect()
    }

    #[test]
    fn nothing_is_shown_twice_and_the_way_back_stays_short() {
        let mut feed = Feed::default();
        let ids: Vec<String> = (0..20).map(|i| i.to_string()).collect();
        let ids: Vec<&str> = ids.iter().map(String::as_str).collect();
        assert_eq!(feed.add(items(&ids)), 20);
        assert_eq!(feed.add(items(&["3", "20"])), 1);
        feed.go_to("10");
        assert_eq!((feed.at, feed.items[feed.at].id.as_str(), feed.left()), (KEEP_BEHIND, "10", 10));
        assert_eq!(feed.add(items(&["0"])), 0);
    }

    #[test]
    fn a_broken_or_expired_video_does_not_move_the_one_on_screen() {
        let mut feed = Feed::default();
        feed.add(items(&["a", "b", "c", "d"]));
        feed.go_to("c");
        feed.remove("a");
        assert_eq!(feed.items[feed.at].id, "c");
        feed.items[0].expires = 1;
        feed.drop_expired(500);
        assert_eq!(feed.items[feed.at].id, "c");
        assert_eq!(feed.items.len(), 2);
    }

    #[test]
    fn a_restart_goes_on_where_it_stopped() {
        let dir = std::env::temp_dir().join(format!("vibescroll-light-{}", std::process::id()));
        fs::create_dir_all(&dir).unwrap();
        let path = dir.join("light.json");
        let store = LightStore::open(path.clone());
        store.change(Platform::Tiktok, |feed| {
            feed.add(items(&["a", "b", "c"]));
            feed.go_to("b");
            feed.collecting = true;
        });
        let again = LightStore::open(path);
        let (current, collecting, new) =
            again.with(Platform::Tiktok, |feed| (feed.items[feed.at].id.clone(), feed.collecting, feed.add(items(&["a", "d"]))));
        fs::remove_dir_all(&dir).unwrap();
        assert_eq!((current.as_str(), collecting, new), ("b", false, 1));
    }

    #[test]
    fn an_empty_list_is_asked_for_again_but_not_for_ever() {
        let mut feed = Feed { collecting: true, ..Default::default() };
        assert!(feed.goes_on(true, 1) && feed.collecting);
        assert!(!feed.goes_on(true, MAX_TRIES) && !feed.collecting);
        assert!(!feed.goes_on(false, 1), "nobody is looking");
        // Refresh, or coming back to the tab, while the last collection was ending
        feed.again = true;
        assert!(feed.goes_on(false, MAX_TRIES) && !feed.goes_on(false, MAX_TRIES));
        // Only known videos: the second try may show them again
        feed.add(items(&["a"]));
        feed.items.clear();
        feed.only_known = true;
        assert!(feed.goes_on(true, 1));
        assert_eq!(feed.add(items(&["a"])), 1);
    }

    #[test]
    fn addresses_that_are_not_https_are_refused() {
        let mut feed = Feed::default();
        let mut bad = items(&["a"]);
        bad[0].src = "javascript:alert(1)".into();
        assert_eq!(feed.add(bad), 0);
    }
}
