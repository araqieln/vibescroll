//! What the red badge shows: conversations whose latest message is a video the user has not seen listed yet.
//! The messages themselves stay on the sites' own pages; only one-way hashes of list rows are kept here.

use crate::config::Platform;
use serde::{Deserialize, Serialize};
use std::collections::{HashMap, HashSet};
use std::fs;
use std::path::PathBuf;
use std::sync::{Arc, Mutex};
use tauri::{AppHandle, Manager};

type Rows = HashMap<String, HashSet<String>>;

/// Survives a restart (`friends.json`). Files up to 0.5.1 also held videos and names; those are dropped on start.
#[derive(Debug, Default, Serialize, Deserialize)]
#[serde(default)]
struct Persisted {
    /// Per platform: inbox rows with a video that were on screen in Friends.
    acknowledged: Rows,
}

#[derive(Default)]
struct InnerFriends {
    saved: Persisted,
    path: Option<PathBuf>,
    /// Per platform: rows with a video that is news (hashes from dm_rows.js).
    waiting: Rows,
    /// Per platform: outcome of the latest list reading.
    watch_result: HashMap<String, bool>,
    last_watch_note: String,
}

impl InnerFriends {
    fn save(&self) {
        let Some(path) = &self.path else { return };
        if let Some(parent) = path.parent() {
            let _ = fs::create_dir_all(parent);
        }
        if let Ok(body) = serde_json::to_string(&self.saved) {
            let tmp = path.with_extension("json.tmp");
            if fs::write(&tmp, body).is_ok() {
                let _ = fs::rename(&tmp, path);
            }
        }
    }
}

#[derive(Debug, Clone, Serialize)]
pub struct FriendsSnapshot {
    pub waiting: usize,
    /// Outcome of the last automatic inbox check, e.g. `instagram:rows_20_..._video_4`.
    pub last_watch_note: String,
}

#[derive(Clone)]
pub struct FriendsStore {
    inner: Arc<Mutex<InnerFriends>>,
}

impl FriendsStore {
    fn lock(&self) -> std::sync::MutexGuard<'_, InnerFriends> {
        self.inner.lock().unwrap_or_else(|e| e.into_inner())
    }

    pub fn new(app: &AppHandle) -> Self {
        let dir = app.path().app_config_dir().unwrap_or_else(|_| PathBuf::from("."));
        Self::open(dir.join("friends.json"))
    }

    fn open(path: PathBuf) -> Self {
        let raw = fs::read_to_string(&path).ok();
        // Unreadable only means that old videos count as new once more
        let saved = raw.as_deref().and_then(|raw| serde_json::from_str(raw).ok()).unwrap_or_default();
        let inner = InnerFriends { saved, path: Some(path), ..Default::default() };
        if raw.is_some() {
            inner.save();
        }
        Self { inner: Arc::new(Mutex::new(inner)) }
    }

    /// Takes the latest inbox reading. Returns true if the badge changes.
    /// TikTok shows no reliable unread mark, so its first reading only sets the starting point.
    pub fn set_waiting(&self, platform: Platform, rows: HashSet<String>) -> bool {
        let mut st = self.lock();
        let p = platform.id().to_string();
        if platform == Platform::Tiktok && !st.saved.acknowledged.contains_key(&p) {
            st.saved.acknowledged.insert(p.clone(), rows.clone());
            st.save();
        }
        let ack = st.saved.acknowledged.entry(p.clone()).or_default();
        let before = ack.len();
        ack.retain(|id| rows.contains(id));
        let forgot = ack.len() != before;
        let waiting: HashSet<String> = rows.difference(ack).cloned().collect();
        if forgot {
            st.save();
        }
        let changed = st.waiting.get(&p).map_or(!waiting.is_empty(), |w| *w != waiting);
        st.waiting.insert(p, waiting);
        changed
    }

    /// The user has the list of this platform on screen. Returns true if the badge changes.
    pub fn acknowledge(&self, platform: Platform) -> bool {
        let mut st = self.lock();
        let rows = st.waiting.remove(platform.id()).unwrap_or_default();
        if rows.is_empty() {
            return false;
        }
        st.saved.acknowledged.entry(platform.id().to_string()).or_default().extend(rows);
        st.save();
        true
    }

    pub fn set_watch_result(&self, platform: Platform, ok: bool, note: String) {
        let mut st = self.lock();
        st.last_watch_note = format!("{}:{note}", platform.id());
        st.watch_result.insert(platform.id().to_string(), ok);
    }

    pub fn take_watch_result(&self, platform: Platform) -> Option<bool> {
        self.lock().watch_result.remove(platform.id())
    }

    pub fn waiting(&self, platform: Platform) -> usize {
        self.lock().waiting.get(platform.id()).map_or(0, HashSet::len)
    }

    /// Number on the red badge.
    pub fn badge_count(&self) -> usize {
        self.lock().waiting.values().map(HashSet::len).sum()
    }

    pub fn snapshot(&self) -> FriendsSnapshot {
        FriendsSnapshot { waiting: self.badge_count(), last_watch_note: self.lock().last_watch_note.clone() }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use Platform::{Instagram as IG, Tiktok as TT};

    fn store() -> FriendsStore {
        FriendsStore { inner: Arc::default() }
    }

    fn rows(ids: &[&str]) -> HashSet<String> {
        ids.iter().map(|s| s.to_string()).collect()
    }

    #[test]
    fn rows_seen_in_friends_do_not_light_the_badge_again_until_they_were_read() {
        let s = store();
        let see = |ids: &[&str]| s.set_waiting(IG, rows(ids));
        assert!(see(&["a", "b"]));
        assert_eq!(s.badge_count(), 2);
        assert!(!see(&["a", "b"]));

        assert!(s.acknowledge(IG));
        assert!(!s.acknowledge(IG));
        assert_eq!(s.badge_count(), 0);
        assert!(!see(&["a"]), "still unread on Instagram, but the user has seen it");
        assert!(see(&["a", "c"]));
        assert_eq!((s.badge_count(), s.waiting(IG), s.waiting(TT)), (1, 1, 0));

        // Read in between, then the same friend sends another one
        see(&[]);
        assert!(see(&["a"]));
        assert_eq!(s.badge_count(), 1);
    }

    #[test]
    fn the_first_tiktok_reading_is_only_a_starting_point() {
        let s = store();
        assert!(!s.set_waiting(TT, rows(&["old"])));
        assert!(s.set_waiting(TT, rows(&["old", "new"])));
        assert_eq!(s.badge_count(), 1);
    }

    #[test]
    fn a_restart_keeps_what_was_seen_and_drops_old_names() {
        let path = std::env::temp_dir().join(format!("vibescroll-friends-{}.json", std::process::id()));
        fs::write(&path, r#"{"schema":2,"items":{"x":{"sender":"ada"}},"acknowledged":{"tiktok":["a"]}}"#).unwrap();
        let s = FriendsStore::open(path.clone());
        assert!(!fs::read_to_string(&path).unwrap().contains("ada"));
        assert!(s.set_waiting(TT, rows(&["a", "b"])));
        s.acknowledge(TT);
        let again = FriendsStore::open(path.clone());
        fs::remove_file(&path).unwrap();
        assert!(!again.set_waiting(TT, rows(&["a", "b"])));
    }
}
