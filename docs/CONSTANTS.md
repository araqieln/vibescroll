# VibeScroll Constants & Defaults

| Constant | Default | Range / Notes |
|---|---|---|
| `DEFAULT_MODE` | `free` | `free` (default standalone player) or `ai-coding` (optional harness mode) |
| `DEFAULT_HOTKEY` | `Alt+Shift+V` | Global boss key (`RegisterHotKey`), empty string disables |
| `HOOK_HOST` | `127.0.0.1` | Loopback only (hardcoded for security) |
| `DEFAULT_PORT` | `47821` | Configurable in `config.json` (`1024..=65535`) |
| `DEFAULT_DEBOUNCE_MS` | `600` | `0..=15000` ms before overlay appears in AI mode |
| `STALE_SESSION_SECS` | `600` | Auto-expires orphaned busy session after 10 min |
| `DEFAULT_SCALE_PERCENT` | `22` | `14..=35` (% of monitor width per pane) |
| `MIN_PANE_WIDTH` | `280` | Logical pixels (clamped down to `240` when fitting 3 panes on smaller screens) |
| `MAX_PANE_WIDTH` | `480` | Logical pixels per pane |
| `PANE_GAP` | `2` | Logical pixels between side-by-side streams |
| `MAX_ACTIVE_PANES` | `3` | Simultaneous side-by-side platform streams |
| `ASPECT_RATIO` | `9:16` | Vertical short-video aspect ratio |
| `EDGE_MARGIN_X` | `16` | Logical pixels from window/screen edge |
| `EDGE_MARGIN_TOP` | `16` | Logical pixels from top edge |
| `EDGE_MARGIN_BOTTOM` | `56` | Logical pixels above Windows taskbar (20px when anchored inside harness window) |
| `pin_to_harness` | `false` | AI mode: hide when leaving the AI window; a player opened by hand always stays. The player follows that window only while no monitor is chosen |
| `saver_mode` | `false` | Instagram and TikTok play in the light player (ADR-035); one platform loaded at a time, no split view, no Friends, no parked panes |
| `WANTED` / `LOW_WATER` | `30` / `12` | Light feed: videos collected per visit to the site; collecting starts when this many are left |
| `multi_stream` / `friends_enabled` | `true` | Optional split view and Friends tab (both off in saver mode) |
| `monitor` | empty | Win32 display name, e.g. `\\\\.\\DISPLAY2`; empty or unplugged falls back to the current/primary monitor |
| `gamepad_button` | empty | `xinput:<mask>` or `joy:<mask>`; short press = next, hold `450` ms = previous |
| `X_ZOOM` / `X_MEDIA_HEIGHT` | `0.85` / `0.48` | X page scale (set in `overlay.rs` and `13_x.js`, keep both equal); tallest picture as a share of the window |
| `SHRINK_MS` / `GROW_MS` | `300` / `340` ms | Player to bubble and back (`morph.rs`) |
| `DIAMETER` | `46` | Logical pixels of the floating mascot bubble |
| `friends_live` | `true` | Instagram inbox list stays open off-screen while the player or bubble is on screen |
| `INSTAGRAM_CHECK_EVERY` / `TIKTOK_CHECK_EVERY` | `300` / `600` s | List checks (Instagram only when `friends_live` is off); `30` min after 3 misses |
| `COLLECT_TIMEOUT` | `60` s | Upper limit; the collector normally reports when it is done |
| watched after | `3` s or half the video | Friends videos |
| `MEDIA_AHEAD` | `8` | Friends videos whose direct address is fetched ahead; the player preloads 2 ahead and 1 behind |
| `REACTIONS` | ❤️ 😂 👍 | Offered by both Instagram and TikTok (`friends_sync.rs` and `13_friends.js`) |
| `skip_ads` | `true` | Sponsored videos are not shown |
| `MAX_WAITING_SWIPES` / `MAX_WAIT_MS` | `3` / `4000` ms | Swipes kept in line; longest wait for the next batch |
| `SWIPE_MS` / `SWIPE_MS_HURRY` | `190` / `110` ms | Slide animation, normal and with swipes waiting |
| `opacity` / `click_through` | `100` % / `false` | See-through player (`30..=100`); clicks on the video reach the window behind, buttons and wheel stay with the player |
| `TICK` | `30` ms | How often click-through mode looks where the cursor is (`click_through.rs`), only while the player is shown |
| `IDLE_OPACITY` | `0.5` | Bubble without the mouse on it |
| `TRIM_EVERY` | `4` videos | Memory cleanup on every site, 4 s after the last swipe; after 12 videos in a row 0.9 s are enough. On X: after six screens, 3 s without scrolling |
| `PARK_EVICT_AFTER` | `20` s | How long the tab left last stays loaded; only one tab does |
| `SECONDS_PER_PHOTO` | `3.5` | Photo posts move on by themselves; a post lasts at least 7 s |
| `MAX_REPLY_CHARS` | `500` | Written reply in Friends (`friends_sync.rs` and the box in `13_friends.js`) |
| `MAX_SEEN` | `3000` | YouTube Shorts remembered as played, in the page's own storage |
| `UNASKED_DIALOG_MS` | `1500` | A window the site opens by itself counts only after this long |
| `CHECK_EVERY` | `24` h | Update check on GitHub, first one `30` s after start; installed copies only |
| `HOOK_CLIENT_TIMEOUT_MS` | `250` | Max wait in `hooks/vibescroll-hook.py` before failing open / auto-launching |

## Supported Platforms

| Platform Key | Feed URL | Login URL |
|---|---|---|
| `instagram` | `https://www.instagram.com/reels/` | `https://www.instagram.com/accounts/login/` |
| `tiktok` | `https://www.tiktok.com/foryou` | `https://www.tiktok.com/login` |
| `youtube` | `https://www.youtube.com/shorts` | `https://accounts.google.com/ServiceLogin?service=youtube&continue=https://www.youtube.com/shorts` |
| `x` | `https://x.com/home` | `https://x.com/i/flow/login` |
