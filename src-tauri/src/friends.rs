//! Videos friends sent by DM: which ones exist, which were watched, and what the red badge shows.
//! Pages are read in `friends_sync.rs`; this file only decides and remembers.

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
    /// Sort key: when it was collected, minus its age within that collection.
    pub timestamp: u64,
    #[serde(default)]
    pub watched: bool,
    /// Conversation it came from: Instagram's thread number or a hash of the TikTok chat name.
    #[serde(default)]
    pub thread: String,
    #[serde(default)]
    pub media: Option<Media>,
    /// Emoji the user already sent for it.
    #[serde(default)]
    pub reaction: String,
}

/// Direct address of the video file, so the player needs no Instagram or TikTok page.
#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(default)]
pub struct Media {
    /// The video; for a photo post its music, which may be missing.
    pub src: String,
    pub poster: String,
    /// The pictures of a photo post.
    pub photos: Vec<String>,
    /// Unix seconds; the sites sign these addresses for hours or days.
    pub expires: u64,
}

impl DmVideoItem {
    fn is_playable(&self, now_s: u64) -> bool {
        self.media.as_ref().is_some_and(|m| m.expires > now_s + MEDIA_MARGIN_S)
    }
}

/// One entry of the player page's list.
#[derive(Debug, Serialize)]
struct PlayerItem<'a> {
    id: &'a str,
    platform: &'static str,
    sender: &'a str,
    avatar: &'a str,
    url: &'a str,
    src: &'a str,
    poster: &'a str,
    photos: &'a [String],
    watched: bool,
    reaction: &'a str,
    /// `sending` or `failed` while the reaction is not confirmed.
    reaction_state: &'a str,
    /// `sending`, `failed` or `sent`.
    reply_state: &'a str,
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
    /// Outcome of the last automatic inbox check, e.g. `instagram:rows_20_..._video_4`.
    pub last_watch_note: String,
    pub waiting: usize,
}

/// One conversation as the collector read it.
#[derive(Debug, Clone, Deserialize)]
pub struct DmBatch {
    pub thread: String,
    #[serde(default)]
    pub unread: bool,
    /// Newest first.
    pub items: Vec<DmBatchItem>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct DmBatchItem {
    pub id: String,
    #[serde(default)]
    pub sender: String,
    #[serde(default)]
    pub avatar: String,
    pub url: String,
}

/// Everything that survives a restart (`friends.json`).
#[derive(Debug, Default, Serialize, Deserialize)]
#[serde(default)]
struct Persisted {
    /// 1: up to the first test build, whose TikTok reader opened chats without finding their videos.
    schema: u8,
    items: HashMap<String, DmVideoItem>,
    /// Conversations read at least once: an unknown video there is new, not old history.
    threads: HashSet<String>,
    /// Platforms collected at least once.
    baselined: HashSet<String>,
    /// Per platform: noticed inbox rows whose videos were already collected.
    acknowledged: HashMap<String, HashSet<String>>,
}

#[derive(Default)]
struct InnerFriends {
    saved: Persisted,
    /// Watched ids of versions up to 0.4.1, which kept nothing else.
    legacy_seen: HashSet<String>,
    path: Option<PathBuf>,
    /// The videos of this visit. Watched ones stay in it, so scrolling back works.
    queue_ids: Vec<String>,
    /// Equals `queue_ids.len()` when the user is past the last video.
    cursor: usize,
    /// Counts up whenever the list starts over, so the player knows when to jump.
    visit: u64,
    syncing: bool,
    last_sync_note: String,
    collect_result: Option<(bool, String)>,
    /// Per platform: outcome of the latest list reading.
    watch_result: HashMap<String, (bool, String)>,
    media_answers: HashSet<String>,
    react_result: Option<bool>,
    last_watch_note: String,
    /// Per platform: inbox rows with a video that has not been collected yet (hashes from dm_rows.js).
    waiting: HashMap<String, HashSet<String>>,
    /// Video id to `sending` or `failed`.
    reacting: HashMap<String, &'static str>,
    /// Video id to `sending`, `failed` or `sent`.
    replying: HashMap<String, &'static str>,
    /// When an address was last requested, so a broken video is not asked for in a loop.
    asked: HashMap<String, u64>,
}

#[derive(Clone)]
pub struct FriendsStore {
    inner: Arc<Mutex<InnerFriends>>,
}

const MAX_QUEUE_ITEMS: usize = 50;
const MAX_SAVED_ITEMS: usize = 200;
/// Addresses are fetched this many videos ahead.
const MEDIA_AHEAD: usize = 8;
const MEDIA_MARGIN_S: u64 = 600;
const MEDIA_RETRY_S: u64 = 60;
/// How many videos of a conversation never read before count as new when it is unread.
const NEW_IN_UNKNOWN_THREAD: usize = 3;

impl InnerFriends {
    fn unwatched(&self) -> usize {
        self.saved.items.values().filter(|it| !it.watched).count()
    }

    fn waiting_count(&self) -> usize {
        self.waiting.values().map(HashSet::len).sum()
    }

    fn current(&self) -> Option<&DmVideoItem> {
        self.queue_ids.get(self.cursor).and_then(|id| self.saved.items.get(id))
    }

    /// Newest first.
    fn start_queue(&mut self, include_watched: bool) {
        let mut list: Vec<&DmVideoItem> =
            self.saved.items.values().filter(|it| include_watched || !it.watched).collect();
        list.sort_by(|a, b| b.timestamp.cmp(&a.timestamp).then_with(|| a.id.cmp(&b.id)));
        list.truncate(MAX_QUEUE_ITEMS);
        self.queue_ids = list.into_iter().map(|it| it.id.clone()).collect();
        self.cursor = 0;
        self.visit += 1;
    }

    fn prune(&mut self) {
        let excess = self.saved.items.len().saturating_sub(MAX_SAVED_ITEMS);
        if excess == 0 {
            return;
        }
        let mut old: Vec<(bool, u64, String)> = self
            .saved
            .items
            .values()
            .filter(|it| !self.queue_ids.contains(&it.id))
            .map(|it| (!it.watched, it.timestamp, it.id.clone()))
            .collect();
        old.sort();
        for (_, _, id) in old.into_iter().take(excess) {
            self.saved.items.remove(&id);
        }
    }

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

fn is_generic_name(name: &str) -> bool {
    // Up to 2026-12-23 the count of unread messages could be taken for the name
    if name.len() <= 3 && name.bytes().all(|b| b.is_ascii_digit()) {
        return true;
    }
    matches!(name.trim().to_ascii_lowercase().as_str(), "" | "friend" | "instagram" | "tiktok")
}

const SCHEMA: u8 = 2;

fn load_saved(path: &PathBuf) -> Persisted {
    let mut saved = read_saved(path);
    if saved.schema < SCHEMA {
        // Otherwise every old TikTok video would now count as new
        saved.threads.retain(|t| !t.starts_with("tiktok:"));
        saved.baselined.remove("tiktok");
        saved.acknowledged.remove("tiktok");
        saved.schema = SCHEMA;
    }
    saved
}

fn read_saved(path: &PathBuf) -> Persisted {
    let Ok(raw) = fs::read_to_string(path) else {
        return Persisted::default();
    };
    serde_json::from_str(&raw).unwrap_or_else(|_| {
        let _ = fs::rename(path, path.with_extension("json.bad"));
        Persisted::default()
    })
}

fn load_legacy_seen(path: &PathBuf) -> HashSet<String> {
    #[derive(Deserialize)]
    struct Legacy {
        seen_ids: HashSet<String>,
    }
    fs::read_to_string(path)
        .ok()
        .and_then(|raw| serde_json::from_str::<Legacy>(&raw).ok())
        .map(|l| l.seen_ids)
        .unwrap_or_default()
}

impl FriendsStore {
    fn lock(&self) -> std::sync::MutexGuard<'_, InnerFriends> {
        self.inner.lock().unwrap_or_else(|e| e.into_inner())
    }

    pub fn new(app: &AppHandle) -> Self {
        let dir = app.path().app_config_dir().unwrap_or_else(|_| PathBuf::from("."));
        Self::open(dir)
    }

    fn open(dir: PathBuf) -> Self {
        let path = dir.join("friends.json");
        let mut inner = InnerFriends {
            saved: load_saved(&path),
            legacy_seen: load_legacy_seen(&dir.join("friends_seen.json")),
            path: Some(path),
            last_sync_note: "waiting".to_string(),
            ..Default::default()
        };
        inner.start_queue(false);
        Self { inner: Arc::new(Mutex::new(inner)) }
    }

    /// Returns false when a collection is already running.
    pub fn begin_sync(&self) -> bool {
        let mut st = self.lock();
        !std::mem::replace(&mut st.syncing, true)
    }

    pub fn end_sync(&self, note: String) {
        let mut st = self.lock();
        st.syncing = false;
        st.last_sync_note = note;
    }

    pub fn is_syncing(&self) -> bool {
        self.lock().syncing
    }

    pub fn clear_collect_result(&self) {
        self.lock().collect_result = None;
    }

    pub fn set_collect_result(&self, ok: bool, note: String) {
        self.lock().collect_result = Some((ok, note));
    }

    pub fn collect_result(&self) -> Option<(bool, String)> {
        self.lock().collect_result.clone()
    }

    pub fn take_watch_result(&self, platform: Platform) -> Option<(bool, String)> {
        self.lock().watch_result.remove(platform.id())
    }

    pub fn clear_media_answers(&self) {
        self.lock().media_answers.clear();
    }

    /// Returns false if this video was already answered.
    pub fn add_media_answer(&self, raw_id: &str) -> bool {
        self.lock().media_answers.insert(raw_id.to_string())
    }

    pub fn has_media_answer(&self, raw_id: &str) -> bool {
        self.lock().media_answers.contains(raw_id)
    }

    pub fn clear_react_result(&self) {
        self.lock().react_result = None;
    }

    pub fn set_react_result(&self, ok: bool) {
        self.lock().react_result = Some(ok);
    }

    pub fn react_result(&self) -> Option<bool> {
        self.lock().react_result
    }

    pub fn is_baselined(&self, platform: Platform) -> bool {
        self.lock().saved.baselined.contains(platform.id())
    }

    /// Adds what the collector found in one conversation. Returns the number of new videos.
    ///
    /// New means: newer than the newest video already known from that conversation. Older unknown ones
    /// are history that was scrolled into view, so they are kept for "watch again" only.
    pub fn ingest_batch(&self, platform: Platform, batch: DmBatch, now_ms: u64) -> usize {
        let mut st = self.lock();
        let thread = format!("{}:{}", platform.id(), batch.thread);
        let key = |id: &str| format!("{}:{}", platform.id(), id);
        let first_known = batch.items.iter().position(|it| {
            let id = key(&it.id);
            st.saved.items.contains_key(&id) || st.legacy_seen.contains(&id)
        });
        let new_until = match first_known {
            Some(i) => i,
            None if st.saved.threads.contains(&thread) => batch.items.len(),
            None if batch.unread => NEW_IN_UNKNOWN_THREAD,
            None => 0,
        };

        let mut fresh = Vec::new();
        for (i, raw) in batch.items.into_iter().enumerate() {
            let id = key(&raw.id);
            if let Some(known) = st.saved.items.get_mut(&id) {
                if is_generic_name(&known.sender) && !is_generic_name(&raw.sender) {
                    known.sender = raw.sender;
                }
                known.thread = batch.thread.clone();
                // Picture links expire, so the latest one wins
                if !raw.avatar.is_empty() {
                    known.sender_avatar = raw.avatar;
                }
                continue;
            }
            let watched = i >= new_until || st.legacy_seen.contains(&id);
            if !watched {
                fresh.push(id.clone());
            }
            let item = DmVideoItem {
                id: id.clone(),
                platform,
                sender: raw.sender,
                sender_avatar: raw.avatar,
                url: raw.url,
                timestamp: now_ms.saturating_sub(i as u64 * 1000),
                watched,
                thread: batch.thread.clone(),
                media: None,
                reaction: String::new(),
            };
            st.saved.items.insert(id, item);
        }
        st.saved.threads.insert(thread);

        // Next in line, without moving the video on screen
        let at = (st.cursor + 1).min(st.queue_ids.len());
        let added = fresh.len();
        st.queue_ids.splice(at..at, fresh);
        st.prune();
        st.save();
        added
    }

    /// The collector finished this platform: the rows noticed before it started are dealt with.
    pub fn finish_platform(&self, platform: Platform, rows: HashSet<String>) {
        let mut st = self.lock();
        let p = platform.id().to_string();
        if let Some(waiting) = st.waiting.get_mut(&p) {
            waiting.retain(|id| !rows.contains(id));
        }
        if !rows.is_empty() {
            st.saved.acknowledged.entry(p.clone()).or_default().extend(rows);
        }
        st.saved.baselined.insert(p);
        st.save();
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

    pub fn set_watch_result(&self, platform: Platform, ok: bool, note: String) {
        let mut st = self.lock();
        st.last_watch_note = format!("{}:{note}", platform.id());
        st.watch_result.insert(platform.id().to_string(), (ok, note));
    }

    pub fn waiting_rows(&self, platform: Platform) -> HashSet<String> {
        self.lock().waiting.get(platform.id()).cloned().unwrap_or_default()
    }

    /// Number on the red badge: collected but unwatched videos plus noticed ones.
    pub fn badge_count(&self) -> usize {
        let st = self.lock();
        st.unwatched() + st.waiting_count()
    }

    #[cfg(test)]
    pub fn current_item(&self) -> Option<DmVideoItem> {
        self.lock().current().cloned()
    }

    /// The user opened Friends: begin with the newest unwatched video.
    pub fn start_visit(&self) {
        self.lock().start_queue(false);
    }

    pub fn start_replay_all(&self) {
        self.lock().start_queue(true);
    }

    /// The player moved to this video.
    pub fn set_current(&self, id: &str) {
        let mut st = self.lock();
        if let Some(i) = st.queue_ids.iter().position(|q| q == id) {
            st.cursor = i;
        }
    }

    /// The player went past the last video: start over with the ones skipped unwatched, if any.
    pub fn finish_visit(&self) {
        let mut st = self.lock();
        st.cursor = st.queue_ids.len();
        if st.unwatched() > 0 {
            st.start_queue(false);
        }
    }

    /// Videos on screen and next in line that have no valid address yet.
    pub fn take_missing_media(&self, now_s: u64) -> Vec<(Platform, String)> {
        let mut st = self.lock();
        let ids: Vec<(Platform, String)> = st
            .queue_ids
            .iter()
            .skip(st.cursor)
            .take(MEDIA_AHEAD)
            .chain(st.queue_ids.get(st.cursor.wrapping_sub(1)))
            .filter_map(|id| st.saved.items.get(id))
            .filter(|it| !it.is_playable(now_s))
            .filter(|it| st.asked.get(&it.id).is_none_or(|t| now_s >= t + MEDIA_RETRY_S))
            .map(|it| (it.platform, it.id.clone()))
            .collect();
        for (_, id) in &ids {
            st.asked.insert(id.clone(), now_s);
        }
        ids
    }

    pub fn set_media(&self, id: &str, media: Media) {
        let mut st = self.lock();
        if let Some(it) = st.saved.items.get_mut(id) {
            it.media = Some(media);
            st.save();
        }
    }

    /// The address did not play; ask again unless that just happened.
    pub fn drop_media(&self, id: &str) {
        if let Some(it) = self.lock().saved.items.get_mut(id) {
            it.media = None;
        }
    }

    /// Deleted, private or not a video. It stays known, so it does not come back as new.
    pub fn set_unavailable(&self, id: &str) {
        let mut st = self.lock();
        let Some(it) = st.saved.items.get_mut(id) else { return };
        it.watched = true;
        if let Some(i) = st.queue_ids.iter().position(|q| q == id) {
            st.queue_ids.remove(i);
            if i < st.cursor {
                st.cursor -= 1;
            }
        }
        st.save();
    }

    /// Returns the video if the reaction may be sent now.
    pub fn begin_reaction(&self, id: &str, emoji: &str) -> Option<DmVideoItem> {
        let mut st = self.lock();
        let it = st.saved.items.get(id)?.clone();
        // The sites remove a reaction that is chosen twice
        if it.reaction == emoji || st.reacting.get(id) == Some(&"sending") {
            return None;
        }
        st.reacting.insert(id.to_string(), "sending");
        Some(it)
    }

    pub fn end_reaction(&self, id: &str, emoji: &str, ok: bool) {
        let mut st = self.lock();
        if !ok {
            st.reacting.insert(id.to_string(), "failed");
            return;
        }
        st.reacting.remove(id);
        if let Some(it) = st.saved.items.get_mut(id) {
            it.reaction = emoji.to_string();
            st.save();
        }
    }

    /// Returns the video if a reply may be sent now.
    pub fn begin_reply(&self, id: &str) -> Option<DmVideoItem> {
        let mut st = self.lock();
        let it = st.saved.items.get(id)?.clone();
        if st.replying.get(id) == Some(&"sending") {
            return None;
        }
        st.replying.insert(id.to_string(), "sending");
        Some(it)
    }

    pub fn end_reply(&self, id: &str, ok: bool) {
        self.lock().replying.insert(id.to_string(), if ok { "sent" } else { "failed" });
    }

    /// Everything the player page shows.
    pub fn player_json(&self, now_s: u64) -> String {
        let st = self.lock();
        let queue: Vec<PlayerItem> = st
            .queue_ids
            .iter()
            .filter_map(|id| st.saved.items.get(id))
            .map(|it| {
                let media = it.media.as_ref().filter(|_| it.is_playable(now_s));
                PlayerItem {
                    id: &it.id,
                    platform: it.platform.id(),
                    sender: &it.sender,
                    avatar: &it.sender_avatar,
                    url: &it.url,
                    src: media.map_or("", |m| &m.src),
                    poster: media.map_or("", |m| &m.poster),
                    photos: media.map_or(&[], |m| &m.photos),
                    watched: it.watched,
                    reaction: &it.reaction,
                    reaction_state: st.reacting.get(&it.id).copied().unwrap_or(""),
                    reply_state: st.replying.get(&it.id).copied().unwrap_or(""),
                }
            })
            .collect();
        serde_json::json!({
            "queue": queue,
            "current": st.current().map(|it| &it.id),
            "visit": st.visit,
            "syncing": st.syncing,
            "saved": st.saved.items.len(),
        })
        .to_string()
    }

    /// Returns true if the badge changes.
    pub fn mark_watched(&self, id: &str) -> bool {
        let mut st = self.lock();
        let changed = match st.saved.items.get_mut(id) {
            Some(it) if !it.watched => {
                it.watched = true;
                true
            }
            _ => false,
        };
        if changed {
            st.save();
        }
        changed
    }

    pub fn snapshot(&self) -> FriendsSnapshot {
        let st = self.lock();
        let count = |p: Platform| st.saved.items.values().filter(|i| i.platform == p).count();
        let current = st.current().cloned();
        FriendsSnapshot {
            total: st.queue_ids.len(),
            unread: st.unwatched(),
            current_index: st.cursor,
            all_done: current.is_none(),
            current,
            syncing: st.syncing,
            ig_count: count(Platform::Instagram),
            tt_count: count(Platform::Tiktok),
            last_sync_note: st.last_sync_note.clone(),
            last_watch_note: st.last_watch_note.clone(),
            waiting: st.waiting_count(),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use Platform::{Instagram as IG, Tiktok as TT};

    #[test]
    fn a_reply_is_sent_once_and_can_be_tried_again_after_a_failure() {
        let s = store();
        s.ingest_batch(IG, batch("t", true, &["a"]), 1_000_000);
        assert!(s.begin_reply("instagram:a").is_some());
        assert!(s.begin_reply("instagram:a").is_none());
        s.end_reply("instagram:a", false);
        assert!(s.player_json(0).contains("\"reply_state\":\"failed\""));
        assert!(s.begin_reply("instagram:a").is_some());
    }

    fn store() -> FriendsStore {
        FriendsStore { inner: Arc::new(Mutex::new(InnerFriends::default())) }
    }

    fn batch(thread: &str, unread: bool, ids: &[&str]) -> DmBatch {
        let items = ids
            .iter()
            .map(|id| DmBatchItem {
                id: id.to_string(),
                sender: "ada".into(),
                avatar: String::new(),
                url: format!("https://www.instagram.com/reel/{id}/"),
            })
            .collect();
        DmBatch { thread: thread.into(), unread, items }
    }

    fn rows(ids: &[&str]) -> HashSet<String> {
        ids.iter().map(|s| s.to_string()).collect()
    }

    fn now(s: &FriendsStore) -> Option<String> {
        s.current_item().map(|it| it.id)
    }

    #[test]
    fn collected_rows_do_not_light_the_badge_again_until_they_were_read() {
        let s = store();
        let see = |ids: &[&str]| s.set_waiting(IG, rows(ids));
        assert!(see(&["a", "b"]));
        assert_eq!(s.badge_count(), 2);
        assert!(!see(&["a", "b"]));

        s.finish_platform(IG, s.waiting_rows(IG));
        assert_eq!(s.badge_count(), 0);
        assert!(!see(&["a"]), "still unread on Instagram, but already collected");
        assert!(see(&["a", "c"]));
        assert_eq!(s.badge_count(), 1);

        // Read in between, then the same friend sends another one
        see(&[]);
        assert!(see(&["a"]));
        assert_eq!(s.badge_count(), 1);
    }

    #[test]
    fn a_failed_collection_keeps_the_badge() {
        let s = store();
        s.set_waiting(IG, rows(&["a"]));
        assert!(s.begin_sync());
        assert!(!s.begin_sync(), "only one collection at a time");
        s.end_sync("timeout".into());
        assert_eq!(s.badge_count(), 1);
    }

    #[test]
    fn the_first_tiktok_reading_is_only_a_starting_point() {
        let s = store();
        assert!(!s.set_waiting(TT, rows(&["old"])));
        assert_eq!(s.badge_count(), 0);
        assert!(s.set_waiting(TT, rows(&["old", "new"])));
        assert_eq!(s.badge_count(), 1);
    }

    #[test]
    fn history_is_not_new_but_everything_after_the_last_known_video_is() {
        let s = store();
        assert_eq!(s.ingest_batch(IG, batch("read", false, &["r2", "r1"]), 1_000_000), 0);
        assert_eq!(s.ingest_batch(IG, batch("quiet", false, &[]), 1_000_000), 0);
        assert_eq!(s.ingest_batch(IG, batch("read", false, &["r4", "r3", "r2", "r1", "r0"]), 2_000_000), 2);
        assert_eq!(s.ingest_batch(IG, batch("quiet", false, &["q1"]), 3_000_000), 1);
        s.start_visit();
        assert_eq!(s.snapshot().total, 3);
        assert_eq!(now(&s).as_deref(), Some("instagram:q1"), "newest first");
        s.set_current("instagram:r4");
        assert_eq!(now(&s).as_deref(), Some("instagram:r4"));
    }

    #[test]
    fn watching_keeps_the_way_back_and_skipped_videos_come_again() {
        let s = store();
        s.ingest_batch(IG, batch("t", true, &["b", "a"]), 1_000_000);
        s.start_visit();
        assert!(s.mark_watched("instagram:b"));
        assert!(!s.mark_watched("instagram:b"));
        s.set_current("instagram:a");
        s.set_current("instagram:b");
        assert_eq!(now(&s).as_deref(), Some("instagram:b"));
        s.finish_visit();
        assert_eq!(now(&s).as_deref(), Some("instagram:a"), "skipped unwatched, so it comes again");
        s.mark_watched("instagram:a");
        s.finish_visit();
        assert!(s.snapshot().all_done);
        assert_eq!(s.badge_count(), 0);

        // A video that arrives now is shown right away; one that arrives while watching comes next
        s.ingest_batch(IG, batch("t", true, &["c", "b", "a"]), 2_000_000);
        assert_eq!(now(&s).as_deref(), Some("instagram:c"));
        s.ingest_batch(IG, batch("t", true, &["d", "c"]), 3_000_000);
        assert_eq!(now(&s).as_deref(), Some("instagram:c"));
        s.finish_visit();
        assert_eq!(now(&s).as_deref(), Some("instagram:d"));
    }

    #[test]
    fn addresses_are_fetched_once_until_they_expire() {
        let s = store();
        s.ingest_batch(IG, batch("t", true, &["b", "a"]), 1_000_000);
        s.start_visit();
        assert_eq!(s.take_missing_media(1000).len(), 2);
        assert!(s.take_missing_media(1001).is_empty(), "already asked");
        s.set_media("instagram:b", Media { src: "https://x/b.mp4".into(), expires: 9000, ..Default::default() });
        s.set_unavailable("instagram:a");
        assert!(s.take_missing_media(2000).is_empty());
        assert_eq!(s.badge_count(), 1);
        assert!(s.player_json(2000).contains("b.mp4"));
        assert!(!s.player_json(8900).contains("b.mp4"));
        assert_eq!(s.take_missing_media(8900).len(), 1);
    }

    #[test]
    fn the_same_reaction_is_never_sent_twice() {
        let s = store();
        s.ingest_batch(IG, batch("t", true, &["a"]), 1_000_000);
        assert!(s.begin_reaction("instagram:a", "❤️").is_some());
        assert!(s.begin_reaction("instagram:a", "😂").is_none(), "one at a time");
        s.end_reaction("instagram:a", "❤️", false);
        assert!(s.begin_reaction("instagram:a", "❤️").is_some(), "failed, so it may be tried again");
        s.end_reaction("instagram:a", "❤️", true);
        assert!(s.begin_reaction("instagram:a", "❤️").is_none());
    }

    #[test]
    fn a_restart_remembers_videos_and_old_watched_marks() {
        let dir = std::env::temp_dir().join(format!("vibescroll-friends-{}", std::process::id()));
        fs::create_dir_all(&dir).unwrap();
        fs::write(dir.join("friends_seen.json"), r#"{"seen_ids":["instagram:old"]}"#).unwrap();
        let s = FriendsStore::open(dir.clone());
        assert_eq!(s.ingest_batch(IG, batch("t", true, &["new", "old", "older"]), 1_000_000), 1);
        s.finish_platform(IG, HashSet::new());

        let again = FriendsStore::open(dir.clone());
        assert!(again.is_baselined(IG));
        assert_eq!(again.badge_count(), 1);
        assert_eq!(now(&again).as_deref(), Some("instagram:new"));
        fs::remove_dir_all(&dir).unwrap();
    }
}
