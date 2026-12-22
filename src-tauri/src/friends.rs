use crate::config::Platform;
use serde::{Deserialize, Serialize};
use std::collections::{HashMap, HashSet};
use std::fs;
use std::path::PathBuf;
use std::sync::{Arc, Mutex};
use tauri::{AppHandle, Manager};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DmVideoItem {
    pub id: String,
    pub platform: Platform,
    pub sender: String,
    #[serde(default)]
    pub sender_avatar: String,
    pub url: String,
    pub timestamp: u64,
}

#[derive(Debug, Clone, Serialize)]
pub struct FriendsSnapshot {
    pub total: usize,
    pub unread: usize,
    pub current_index: usize,
    pub current: Option<DmVideoItem>,
    pub all_done: bool,
    pub syncing: bool,
    pub ig_count: usize,
    pub tt_count: usize,
    pub last_sync_note: String,
    /// Outcome of the last automatic inbox check, e.g. `threads_20_videos_4`.
    pub last_watch_note: String,
    pub waiting: usize,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
struct PersistedSeen {
    seen_ids: Vec<String>,
}

#[derive(Default)]
struct InnerFriends {
    items: HashMap<String, DmVideoItem>,
    seen_ids: HashSet<String>,
    queue_ids: Vec<String>,
    cursor: usize,
    replay_all: bool,
    syncing: bool,
    last_sync_note: String,
    watch_result: Option<(bool, String)>,
    /// Unread inbox rows holding a video that has not been collected yet (hashes from dm_watch.js).
    waiting: HashSet<String>,
    /// Rows already collected; Instagram may keep showing them as unread.
    acknowledged: HashSet<String>,
}

#[derive(Clone)]
pub struct FriendsStore {
    inner: Arc<Mutex<InnerFriends>>,
}

fn seen_path(app: &AppHandle) -> PathBuf {
    let dir = app
        .path()
        .app_config_dir()
        .unwrap_or_else(|_| PathBuf::from("."));
    dir.join("friends_seen.json")
}

fn load_seen(app: &AppHandle) -> HashSet<String> {
    let path = seen_path(app);
    let Ok(raw) = fs::read_to_string(&path) else {
        return HashSet::new();
    };
    serde_json::from_str::<PersistedSeen>(&raw)
        .map(|p| p.seen_ids.into_iter().collect())
        .unwrap_or_default()
}

fn save_seen(app: &AppHandle, seen: &HashSet<String>) {
    let path = seen_path(app);
    if let Some(parent) = path.parent() {
        let _ = fs::create_dir_all(parent);
    }
    // Keep most recent 2000 seen IDs so file stays tiny
    let mut list: Vec<String> = seen.iter().cloned().collect();
    list.sort();
    if list.len() > 2000 {
        list = list.split_off(list.len() - 2000);
    }
    let payload = PersistedSeen { seen_ids: list };
    if let Ok(body) = serde_json::to_string_pretty(&payload) {
        let tmp = path.with_extension("json.tmp");
        if fs::write(&tmp, body).is_ok() {
            let _ = fs::rename(&tmp, &path);
        }
    }
}

const MAX_QUEUE_ITEMS: usize = 50;

impl FriendsStore {
    fn lock(&self) -> std::sync::MutexGuard<'_, InnerFriends> {
        self.inner.lock().unwrap_or_else(|e| e.into_inner())
    }

    pub fn new(app: &AppHandle) -> Self {
        let seen_ids = load_seen(app);
        Self {
            inner: Arc::new(Mutex::new(InnerFriends {
                items: HashMap::new(),
                seen_ids,
                queue_ids: Vec::new(),
                cursor: 0,
                replay_all: false,
                syncing: false,
                last_sync_note: "waiting".to_string(),
                watch_result: None,
                waiting: HashSet::new(),
                acknowledged: HashSet::new(),
            })),
        }
    }

    fn rebuild_queue_locked(st: &mut InnerFriends) {
        let current_id = st.queue_ids.get(st.cursor).cloned();
        let mut list: Vec<&DmVideoItem> = st
            .items
            .values()
            .filter(|it| st.replay_all || !st.seen_ids.contains(&it.id))
            .collect();
        // Newest first, mixing Instagram and TikTok together chronologically (capped at 50 for snappy performance)
        list.sort_by(|a, b| b.timestamp.cmp(&a.timestamp).then_with(|| a.id.cmp(&b.id)));
        list.truncate(MAX_QUEUE_ITEMS);
        st.queue_ids = list.into_iter().map(|it| it.id.clone()).collect();

        if st.syncing {
            st.cursor = 0;
            return;
        }
        if let Some(cid) = current_id {
            if let Some(pos) = st.queue_ids.iter().position(|id| id == &cid) {
                st.cursor = pos;
                return;
            }
        }
        if st.cursor >= st.queue_ids.len() {
            st.cursor = if st.queue_ids.is_empty() { 0 } else { st.queue_ids.len() - 1 };
        }
    }

    pub fn set_syncing(&self, syncing: bool, note: impl Into<String>) {
        let mut st = self.lock();
        st.syncing = syncing;
        st.last_sync_note = note.into();
    }

    pub fn clear_watch_result(&self) {
        self.lock().watch_result = None;
    }

    pub fn set_watch_result(&self, ok: bool, note: String) {
        self.lock().watch_result = Some((ok, note));
    }

    pub fn watch_result(&self) -> Option<(bool, String)> {
        self.lock().watch_result.clone()
    }

    /// Inserts or updates a DM video item. Returns true if unread count or current metadata changed.
    pub fn upsert_item(&self, item: DmVideoItem) -> bool {
        if item.id.trim().is_empty() || item.url.trim().is_empty() {
            return false;
        }
        let is_generic = |s: &str| {
            let l = s.trim().to_ascii_lowercase();
            l.is_empty()
                || l == "friend"
                || l == "instagram"
                || l == "instagram_friend"
                || l == "tiktok"
                || l == "tiktok_friend"
        };
        let mut st = self.lock();
        let before_unread = Self::unread_locked(&st);
        let was_empty = st.queue_ids.is_empty();
        let mut meta_upgraded = false;
        if let Some(existing) = st.items.get_mut(&item.id) {
            if is_generic(&existing.sender) && !is_generic(&item.sender) {
                existing.sender = item.sender;
                meta_upgraded = true;
            }
            if existing.sender_avatar.is_empty() && !item.sender_avatar.is_empty() {
                existing.sender_avatar = item.sender_avatar;
                meta_upgraded = true;
            }
        } else {
            st.items.insert(item.id.clone(), item);
        }
        Self::rebuild_queue_locked(&mut st);
        if was_empty && !st.queue_ids.is_empty() {
            st.cursor = 0;
        }
        let after_unread = Self::unread_locked(&st);
        after_unread != before_unread || meta_upgraded
    }

    fn unread_locked(st: &InnerFriends) -> usize {
        st.items
            .keys()
            .filter(|id| !st.seen_ids.contains(*id))
            .count()
    }

    /// Replaces the noticed rows with the latest inbox reading. Returns true if the badge changes.
    pub fn set_waiting(&self, rows: impl Iterator<Item = String>) -> bool {
        let rows: HashSet<String> = rows.collect();
        let mut st = self.lock();
        st.acknowledged.retain(|id| rows.contains(id));
        let waiting: HashSet<String> = rows.difference(&st.acknowledged).cloned().collect();
        let changed = waiting != st.waiting;
        st.waiting = waiting;
        changed
    }

    /// The walker is collecting now, so the noticed rows no longer count as new.
    pub fn acknowledge_waiting(&self) {
        let mut st = self.lock();
        let waiting = std::mem::take(&mut st.waiting);
        st.acknowledged.extend(waiting);
    }

    /// Number on the red badge: collected but unwatched videos plus noticed ones.
    pub fn badge_count(&self) -> usize {
        let st = self.lock();
        Self::unread_locked(&st) + st.waiting.len()
    }

    pub fn unread_count(&self) -> usize {
        let st = self.lock();
        Self::unread_locked(&st)
    }

    pub fn current_item(&self) -> Option<DmVideoItem> {
        let st = self.lock();
        st.queue_ids
            .get(st.cursor)
            .and_then(|id| st.items.get(id))
            .cloned()
    }

    /// Returns the next item in the queue (wrapping around if >=2 items) for background pre-warming.
    pub fn peek_next_item(&self) -> Option<DmVideoItem> {
        let st = self.lock();
        if st.queue_ids.len() < 2 {
            return None;
        }
        let next_idx = (st.cursor + 1) % st.queue_ids.len();
        st.queue_ids
            .get(next_idx)
            .and_then(|id| st.items.get(id))
            .cloned()
    }

    /// Moves freely to the next video in the queue WITHOUT marking the current video as watched.
    pub fn step_next(&self) -> Option<DmVideoItem> {
        let mut st = self.lock();
        if st.queue_ids.is_empty() {
            return None;
        }
        st.cursor = (st.cursor + 1) % st.queue_ids.len();
        st.queue_ids
            .get(st.cursor)
            .and_then(|id| st.items.get(id))
            .cloned()
    }

    /// Moves freely to the previous video in the queue (wraps to end when at index 0).
    pub fn step_prev(&self) -> Option<DmVideoItem> {
        let mut st = self.lock();
        if st.queue_ids.is_empty() {
            return None;
        }
        st.cursor = if st.cursor == 0 {
            st.queue_ids.len() - 1
        } else {
            st.cursor - 1
        };
        st.queue_ids
            .get(st.cursor)
            .and_then(|id| st.items.get(id))
            .cloned()
    }

    /// Explicitly marks the currently viewed video as watched (persisted to friends_seen.json),
    /// removes it from the unwatched queue, and returns the next item (or None if all caught up).
    pub fn mark_current_watched(&self, app: &AppHandle) -> (Option<DmVideoItem>, bool) {
        let (next_item, seen_copy, changed) = {
            let mut st = self.lock();
            if st.queue_ids.is_empty() {
                return (None, false);
            }
            let mut changed = false;
            if let Some(cur_id) = st.queue_ids.get(st.cursor).cloned() {
                if st.seen_ids.insert(cur_id.clone()) {
                    changed = true;
                }
                if st.replay_all {
                    st.queue_ids.retain(|id| id != &cur_id);
                    if st.cursor >= st.queue_ids.len() && !st.queue_ids.is_empty() {
                        st.cursor = 0;
                    }
                } else {
                    Self::rebuild_queue_locked(&mut st);
                    if st.cursor >= st.queue_ids.len() {
                        st.cursor = 0;
                    }
                }
            }
            let next = st
                .queue_ids
                .get(st.cursor)
                .and_then(|id| st.items.get(id))
                .cloned();
            (next, if changed { Some(st.seen_ids.clone()) } else { None }, changed)
        };
        if let Some(seen) = seen_copy {
            save_seen(app, &seen);
        }
        (next_item, changed)
    }

    /// Enters replay mode so user can rewatch all fetched DM videos even after completing unseen ones.
    pub fn start_replay_all(&self) -> Option<DmVideoItem> {
        let mut st = self.lock();
        st.replay_all = true;
        Self::rebuild_queue_locked(&mut st);
        st.cursor = 0;
        st.queue_ids
            .first()
            .and_then(|id| st.items.get(id))
            .cloned()
    }

    /// Resets to unseen-only mode (used when fresh unseen items arrive).
    pub fn reset_to_unseen(&self) -> Option<DmVideoItem> {
        let mut st = self.lock();
        st.replay_all = false;
        Self::rebuild_queue_locked(&mut st);
        st.cursor = 0;
        st.queue_ids
            .first()
            .and_then(|id| st.items.get(id))
            .cloned()
    }

    pub fn snapshot(&self) -> FriendsSnapshot {
        let st = self.lock();
        let unread = Self::unread_locked(&st);
        let current = st
            .queue_ids
            .get(st.cursor)
            .and_then(|id| st.items.get(id))
            .cloned();
        let ig_count = st
            .items
            .values()
            .filter(|i| i.platform == Platform::Instagram)
            .count();
        let tt_count = st
            .items
            .values()
            .filter(|i| i.platform == Platform::Tiktok)
            .count();
        FriendsSnapshot {
            total: st.queue_ids.len(),
            unread,
            current_index: st.cursor.min(st.queue_ids.len()),
            all_done: current.is_none(),
            current,
            syncing: st.syncing,
            ig_count,
            tt_count,
            last_sync_note: st.last_sync_note.clone(),
            waiting: st.waiting.len(),
            last_watch_note: st
                .watch_result
                .as_ref()
                .map(|(_, note)| note.clone())
                .unwrap_or_default(),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn collected_rows_do_not_light_the_badge_again_until_they_were_read() {
        let store = FriendsStore {
            inner: Arc::new(Mutex::new(InnerFriends::default())),
        };
        let see = |ids: &[&str]| store.set_waiting(ids.iter().map(|s| s.to_string()));

        assert!(see(&["a", "b"]));
        assert_eq!(store.badge_count(), 2);
        assert!(!see(&["a", "b"]));

        store.acknowledge_waiting();
        assert_eq!(store.badge_count(), 0);
        assert!(!see(&["a"]), "still unread on Instagram, but already collected");
        assert!(see(&["a", "c"]));
        assert_eq!(store.badge_count(), 1);

        // Read in between, then the same friend sends another one
        see(&[]);
        assert!(see(&["a"]));
        assert_eq!(store.badge_count(), 1);
    }
}
