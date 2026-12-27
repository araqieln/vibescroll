# Architecture Decision Records (ADRs)

## ADR-001: Tauri v2 Native Overlay vs. Browser Extension
- **Date:** 2026-12-21
- **Decision:** Build as a standalone Tauri v2 desktop application using the OS WebView (Edge WebView2 on Windows).
- **Rationale:** Native `always_on_top`, `skip_taskbar`, frameless/corner geometry, and system tray behavior without fighting browser extension window restrictions. Uses significantly less RAM than Electron while keeping persistent login sessions via `data_directory`.
- **Trade-off:** User signs in once inside the VibeScroll overlay window.

## ADR-002: Zero-Bundler Vanilla UI (`ui/`)
- **Date:** 2026-12-21
- **Decision:** Serve the control panel directly from `ui/` using plain HTML, CSS, and JS with `withGlobalTauri: true`.
- **Rationale:** The settings panel is a small local utility screen. Avoiding React/Vite eliminates `node_modules` and keeps build time, repo size, and maintenance overhead minimal.

## ADR-003: Built-in Loopback HTTP Hook Server (`tiny_http`)
- **Date:** 2026-12-21
- **Decision:** Embed a lightweight `tiny_http` server inside the Tauri binary on `127.0.0.1:47821` instead of running a separate daemon or polling terminal windows.
- **Rationale:** Universal integration across Claude Code, Codex, Antigravity, OpenCode, and custom CLI wrappers via a single HTTP call. Zero polling CPU overhead; hooks fail open in `<250ms` and auto-launch the binary with `--initial-busy=<session>` if closed.

## ADR-004: Loop Wrap Detection for Auto-Scroll
- **Date:** 2026-12-21
- **Decision:** Detect both `ended` and `<video>` playback wrap-around (`prevTime > duration * 0.72 && currentTime < 0.85`) when `auto_scroll` is enabled.
- **Rationale:** Instagram Reels, TikTok, and YouTube Shorts set `loop` on `<video>` elements, so the standard `ended` DOM event often never fires.

## ADR-005: CSP-Safe `vibescroll.internal` Navigation Bridge & Trusted-Types-Safe DOM
- **Date:** 2026-12-21
- **Decision:** Bridge overlay HUD actions back to Rust via `WebviewWindowBuilder::on_navigation` intercepting `https://vibescroll.internal/<action>` (returning `false`), and build all injected Shadow DOM elements exclusively with `document.createElement` / `createElementNS` (zero `innerHTML`).
- **Rationale:** Instagram/TikTok CSP blocks loopback `fetch()`, and YouTube enforces `require-trusted-types-for 'script'` (`TrustedHTML`), which rejects `shadow.innerHTML`.

## ADR-006: Foreground-Polling Harness Pinning (No Cross-Process `GWLP_HWNDPARENT`)
- **Date:** 2026-12-21
- **Decision:** Pin the overlay to the active AI harness via Win32 foreground process matching (`QueryFullProcessImageNameW`), transient `Alt+Tab` switcher filtering (`GetClassNameW`), and automatic suspend/resume — never cross-process `SetWindowLongPtrW(GWLP_HWNDPARENT)`.
- **Rationale:** Cross-process Win32 window ownership attaches both processes' input queues and causes synchronous UI deadlocks (`Application Hang`, Event ID 1002) between WebView2 and Electron harnesses such as Antigravity or VS Code.

## ADR-007: Unified Host Window + Child WebViews (`Window::add_child`) for Multi-Stream Split View
- **Date:** 2026-12-21
- **Decision:** Implement 1–3 side-by-side platform streams inside a single non-resizable host `Window` using Tauri v2's `Window::add_child` (`unstable` feature, pinned `tauri = "=2.13.1"`) sharing one `data_directory` and identical `BROWSER_ARGS`, with single `audio_owner` enforcement.
- **Rationale:** One host window guarantees atomic show/hide, boss-key toggling, topmost ordering over borderless games, and zero inter-pane z-order/Alt-Tab drift compared to managing 3 separate windows.

## ADR-008: Dedicated Win32 `RegisterHotKey` Thread for Global Boss Key
- **Date:** 2026-12-21
- **Decision:** Run `RegisterHotKey` / `GetMessageW` on a dedicated OS thread (`hotkey.rs`) that spawns work off the Tauri main thread and toggles a dedicated `boss_hidden` flag without mutating persisted config.
- **Rationale:** Works reliably inside borderless/windowed games without anti-cheat issues (`WH_KEYBOARD_LL` avoided), adds zero external crate bloat, and guarantees the main thread never contends on `op_lock`.
- **Single keys (2026-12-22):** A key without Ctrl/Alt/Shift is allowed. Windows then takes it from every other app, so Settings says so next to the shortcut. Keys come from the pressed virtual key, not from the US position; symbols and letters outside A-Z are saved as `label@keycode` because the label alone would depend on the active layout.

## ADR-009: Free Standalone Mode as Default with Optional AI Coding Mode
- **Date:** 2026-12-21
- **Decision:** Replace overlapping mode booleans (`standalone_mode` / `always_open` / `pin_to_harness`) with an explicit `AppMode` (`Free` default | `AiCoding` optional) and an ordered `platforms` list (`Vec<PlatformEntry>`) persisted atomically via temp-file rename.
- **Rationale:** Eliminates 8-state boolean ambiguity, delivers immediate value as a standalone multi-platform shorts player with guided onboarding, and keeps the loopback hook server bound in Free mode (returning `{"ignored": true}`) so existing harness hooks never spawn duplicate processes.

## ADR-010: Friends DM Feed with 2-Slot Ping-Pong Pre-Warm & Explicit Watched Checkmark
- **Decision:** Collect incoming DM videos (left-aligned DOM bubbles only, excluding own sent messages, capped at 50) sequentially via short-lived offscreen Instagram/TikTok webviews; render the Friends tab with two ping-pong child webviews (`pane-friends-a`, `pane-friends-b`) that pre-warm `queue[cursor + 1]` silently offscreen, plus an explicit `✓ Watched` button that persists watched IDs to `friends_seen.json`.
- **Rationale:** Closing and recreating a single WebView2 per DM video forced a 1.5–2s splash curtain on every scroll. Pre-warming one opposite slot (only while Friends is active, torn down immediately on tab exit) yields 0ms splash-free transitions while keeping idle RAM at 0 MB. Filtering strictly by left-aligned DOM bubbles eliminates own sent messages leaked by blind GraphQL regex scanning.

## ADR-011: Full-Width Bottom-Sheet Comments & Stacking-Context Isolation
- **Decision:** Keep `video.vs-stage-video` at `z-index: 1` when `html.vs-comment-open` is active, clear `data-vs-away` on the sheet, its children, and its ancestor path (resetting `z-index: auto`, `isolation: auto`, `overflow: visible`), and normalize inner TikTok/Instagram/YouTube comment wrappers to `width: 100%; max-width: 100%; margin: 0;`.
- **Rationale:** YouTube Shorts mounts its expanded engagement panel inside `#anchored-panel` (`z-index: 2020`), so a `z-index: 2147483640` video covered the comments panel completely. Lowering the staged video to `z-index: 1` during comments mode fixes YouTube Shorts reliably while preserving the dimmed top video preview and click-to-close behavior across all three platforms.

## ADR-012: WebView2 RAM & CPU Lifecycle Discipline
- **Decision:** Create the Settings window on demand and destroy it on close (`windows: []` in `tauri.conf.json` + `RunEvent::ExitRequested` tray guard); hide parked platform panes (`wv.hide()`) and evict them after 45s idle; run IG/TikTok DM sync sequentially instead of concurrently; cap WebView2 with `--renderer-process-limit=3 --js-flags=--max-old-space-size=256 --gpu-program-cache-size-kb=8192`; throttle `inject.js` timers to 400ms with platform-specific selectors.
- **Rationale:** Keeps hot platform switches (<45s) instant while eliminating idle background renderers and preventing 16-process / 685+ MB memory growth.

## ADR-013: Opt-In Game Mode Global Wheel & Perceptual Volume Curve
- **Decision:** Run an optional `WH_MOUSE_LL` wheel listener on the existing hotkey Win32 thread strictly when `config.game_mode == true` (unhooked when false, bypassed when cursor is already inside the VibeScroll window), and map the volume slider through a `slider^1.9` perceptual curve with default `0.35` and no percentage readout.
- **Rationale:** Allows effortless video scrolling while playing games without moving the cursor, incurs zero hook overhead by default, and solves HTML5's overly loud linear volume ramp.

## ADR-014: Physical-Pixel Placement Per Monitor
- **Decision:** Player geometry is computed in physical pixels for one target monitor (`place_player`, unit-tested) and applied position first, size second.
- **Rationale:** With mixed scale factors, logical coordinates are converted with the scale of the monitor the window is leaving, which puts it in the wrong place.

## ADR-015: Saver Mode Limits Pages, Not Playback
- **Decision:** Saver mode keeps one platform page alive and turns off split view, Friends and parked panes. Visible pages are never throttled; hidden ones get WebView2's low memory target.
- **Rationale:** Measured on 2026-12-22 (private working set): the app itself uses 4 MB, YouTube about 380 MB, TikTok about 560 MB, right after switching from YouTube to TikTok 723 MB in full mode against 558 MB in saver mode. The memory belongs to the sites' pages, so loading fewer of them is the only saving that does not cost smoothness.

## ADR-018: Saver Mode Collects Garbage And Closes Pages Behind The Bubble
- **Decision:** In saver mode only: after 6 videos and 2.5 s without scrolling the page's garbage is collected through DevTools `HeapProfiler.collectGarbage`; shrinking to the bubble closes every page at once (first version: after 20 s; changed on user request). Full mode is untouched.
- **Rationale:** Measured on YouTube, 2026-12-22 (private working set): 40 videos grew the app from 534 to 630 MB, one collection brought it to 421 MB. With this decision 40 videos end at 416 MB, at the cost of one frame of about 50 ms per collection. Behind the bubble 4 MB remain instead of 271, and a video plays again about 2 s after reopening. A lower heap limit was rejected because constant collection makes scrolling stutter; a resolution cap was dropped because YouTube and TikTok already serve 720p at this window size.

## ADR-016: Read-Only Instagram Watch For The Friends Badge
- **Decision:** Every 5 minutes an off-screen inbox page is loaded for a few seconds; only unread rows whose preview mentions a video are counted. The videos themselves are collected when the user opens Friends. TikTok is only scanned at startup and on refresh.
- **Rationale:** The existing DM walker clicks into conversations, which would send "Seen" receipts if it ran on a timer. TikTok offers no list that avoids this. The old `api/v1/direct_v2/inbox` JSON address returns 404 even when signed in (2026-12-22), so the list page is the only source.

## ADR-017: Quit Means Quit
- **Decision:** Quitting writes `quit.flag`; an instance started by a harness hook exits at once while it exists or while Free mode is active. A normal launch removes it.
- **Rationale:** Hooks start VibeScroll when its server does not answer, so a user who had quit got it back with the next prompt.

## ADR-019: One Installer, No Python
- **Decision:** Releases ship as a per-user NSIS `Setup.exe`. The exe is its own hook client and edits the AI tools' settings itself; the installer only asks and calls it.
- **Rationale:** Building from source asked every user for Rust and hundreds of crates, and AI mode needed Python on top. Settings files of other programs are edited conservatively: unreadable JSON is left alone, key order is kept (`preserve_order`), a backup is written, and connect followed by disconnect restores the file byte for byte in tests. The started player must not inherit the hook's pipes, otherwise the AI tool would wait for it.

## ADR-021: AI Mode Never Surprises
- **Decision:** AI mode and window pinning start switched off; the installer only connects tools. A monitor chosen by the user beats the AI window, a player opened by hand is never hidden by a window switch, and hiding the player keeps it away until the AI has finished. Only known AI tools and editors count as the AI window.
- **Rationale:** Found in the first real installation: with both on by default the player ignored the chosen monitor and vanished on Alt+Tab. The search for the AI window also fell back to any open window and accepted browser tabs with "Claude" in the title. Checked and not needed: Claude Desktop gives its child processes a private AppData, but only for folders that do not exist yet, and AI mode cannot be on before the app has created them.

## ADR-020: Signed In-App Updates From GitHub Releases
- **Decision:** Installed copies read `latest.json` from the newest GitHub release and update themselves when the user presses the button. Nothing installs on its own.
- **Rationale:** People who installed an exe have no other way to learn about a new version. The feature has to be in the first release, because copies without it would need a manual update.
- **Releasing:** Raise the version in `Cargo.toml` and `tauri.conf.json`, put the private key in the clipboard, run `scripts/release.ps1`, then publish `Setup.exe` and `latest.json` together. A release without `latest.json` breaks update checks until the next one. The private key is not in the repository; losing it means existing users can no longer be updated.
- **Checked:** On 2026-12-22 a separately named test build updated itself from 0.4.0 to 0.4.1 and reopened Settings; a download with the wrong signature was refused.

## ADR-022: Friends Remembers, And Watching Counts As Watched
- **Date:** 2026-12-23. Replaces ADR-016. Replaced by ADR-040.
- **Decision:** Videos are saved in `friends.json`. New means newer than the last known video of the same conversation, or in an unread conversation never read before; everything else is history. Playing for 3 s or half its length marks a video as watched. The Instagram inbox list stays open off-screen and reports changes; TikTok's list is checked every 10 minutes. Conversations are opened only when the user opens or refreshes Friends, and once per platform at the start.
- **Rationale:** Before, only a button marked videos as watched, the list was rebuilt from old chats on every start, the badge was cleared before collecting, and collecting was cut off after 16 s, so a video could vanish unseen.
- **Cost:** The open inbox list uses memory and may show the user as online, so it can be switched off. Off means a check every 5 minutes.
- **Checked:** With stand-in Instagram and TikTok pages in the real app: badge after 1.3 s, no conversation opened for it, only the noticed one opened afterwards. Not checked with real accounts.

## ADR-023: No Rewrite, No Mobile YouTube
- **Date:** 2026-12-23
- **Decision:** Keep Tauri and the desktop sites. Split the 4,900-line page script into parts that are joined unchanged at compile time.
- **Rationale:** The app itself uses 4 MB; the sites' pages use the rest in any language. Measured signed out in a headless Chromium, two runs each, 15 swipes: desktop YouTube 636 and 589 MB, mobile YouTube 586 and 571 MB. Blocking ads, statistics and thumbnails did not lower memory. About 5 % does not justify writing every like, comment and navigation adapter again.

## ADR-024: Friends Has Its Own Player
- **Date:** 2026-12-23. Replaces the two alternating site pages for Friends. Replaced by ADR-040.
- **Decision:** Friends plays the video files directly on one nearly empty page (`tiktok.com/robots.txt`, because TikTok's video server only answers its own site). Addresses come from Instagram's media request, or from TikTok's normal video page, and are kept until they expire. The original post opens in the same pane for likes and comments. Three emojis put a reaction on the exact message; one click sends once and is never repeated by the app.
- **Rationale:** A full Instagram or TikTok page per video caused a loading screen on every swipe. TikTok's item request refuses repeated use, so its pages are opened one after the other instead of working around that.
- **Checked:** With a real account: next video plays about 40 ms after the swipe on both sites, 229 MB in total while in Friends. TikTok chats gave 20 videos where the old reader found none. Reactions were only sent to stand-in pages.
- **Security:** `pane-friends` no longer has IPC access; `friends-done.html` and its capability are gone.

## ADR-025: TikTok Memory
- **Date:** 2026-12-23
- **Decision:** TikTok gets the saver-mode memory cleanup in full mode too, every 10 videos.
- **Rationale:** 12 swipes take TikTok from about 600 to 700 MB; one cleanup brings it to 534 MB and takes 60 to 80 ms while watching. Taking large sizes off TikTok's quality list was tried and dropped: 716 against 725 MB over three runs each.

## ADR-026: Sponsored Videos Are Passed Over, Not Blocked By A Filter Extension
- **Date:** 2026-12-23
- **Decision:** YouTube and TikTok mark ads in the list they send (`adClientParams.isAd`, `isAd`); those entries are removed before the site loads them. On Instagram, and for anything that slips through, a video labelled "Sponsored" is skipped while swiping. Setting `skip_ads`, on by default. Five outside ad and statistics domains are unreachable for all pages (`--host-resolver-rules`). The sites' own logging is left alone.
- **Rationale:** Feed ads come from the sites' own servers as normal videos, so a request blocker has little to block, lowers no memory (measured) and can break sign-in or likes. If a mark changes, ads show again and nothing else breaks.
- **Checked:** 8 of 33 upcoming YouTube Shorts were ads. With the setting on, none in 28 TikTok, 19 Instagram and 28 YouTube videos.

## ADR-027: Fast Swiping
- **Date:** 2026-12-23
- **Decision:** Swipes faster than a site can follow wait in a line of at most 3 instead of being dropped. YouTube's list is moved directly, because its buttons wait about 0.5 s between steps. Site scrolling underneath the player is instant. While a video loads, its cover is shown; while a site sends the next batch, the last frame stays. Instagram is asked for its next batch early.
- **Rationale:** Measured with real wheel events, 12 swipes 200 ms apart: TikTok, Instagram and YouTube each took 5. Our own script used about 60 ms over 10 swipes, so the loss was logic, not load. Afterwards Instagram took 12; TikTok kept 75 of 80 swipes 400 ms apart.
- **Limit:** The sites send 4 to 10 videos at a time and take 1 to 3 s for the next batch. Swiping faster than that has to wait there.
- **Fixed on the way:** A parked tab was shrunk to 1x1 pixel, after which YouTube lost its place and never moved again. TikTok could skip a video, or freeze when a swipe met a new batch.

## ADR-028: The Page's Own Styles And Windows Do Not Win
- **Date:** 2026-12-23
- **Decision:** The rule that places the video on screen carries an id in `:is()`, so it outweighs the sites' `!important` rules; inline styles are no longer used for it. The slide animates `translate`, `transform` stays off. A window a site opens on its own takes the video off the stage only after 1.5 s.
- **Rationale:** TikTok places its videos at `left: 50%; top: 50%` with `!important`. Only an inline style of ours held against that, and TikTok's player sometimes rewrites it: the video then started in the middle of the window (reproduced at exactly 240, 420). The same inline style had also hidden every slide animation. The "Back to video" button appeared because TikTok opens and closes its caption settings about 2 s after every start.

## ADR-029: Photo Posts Behave Like A Video
- **Date:** 2026-12-23
- **Decision:** A photo post is one element that answers like a `<video>` (play, pause, time, volume). The pictures and music come from the record TikTok keeps on the card; TikTok's own sound is kept quiet. Friends uses the same element, for Instagram photo posts too.
- **Rationale:** Everything else (swiping, progress bar, auto-scroll, volume, watched marks) works unchanged. Before, photo posts were passed over in the feed and counted as "gone" in Friends. TikTok also forwards some shared posts to another number, so the number asked for travels behind `#`.

## ADR-030: Written Replies In Friends
- **Date:** 2026-12-23 Replaced by ADR-040.
- **Decision:** The text is sent from an off-screen chat page as a reply that quotes the message with the video. If the quote does not appear, nothing is sent. A second way of sending is tried only while the text is still in the field, so it cannot go out twice. A failed text stays in the box.
- **Checked:** Five stand-in chats (normal, Enter ignored, sending impossible, no quote, TikTok), and typing plus Enter in the two editors the sites use (Lexical, Draft.js; the latter only takes pasted text in the background). In the real chats only the reply button was pressed; no text was typed or sent.

## ADR-031: Shorts That Were Already Played
- **Date:** 2026-12-23
- **Decision:** The page remembers the last 3000 Shorts played on this computer and takes them out of YouTube's lists while something new is left. The sign-in window no longer accepts leftover Google cookies.
- **Rationale:** Signed out, YouTube starts from a small pool: the third visit began with the same video as the first. The app still said "connected", because Google leaves its cookies behind when a session ends; signing in again then closed the window at once.

## ADR-032: X Is Read, Not Watched
- **Date:** 2026-12-23
- **Decision:** The X tab shows x.com/home itself. X's menu waits off-screen on the left and opens with a button; the box for new posts and the feed tabs are hidden, and "For you" is chosen once. The tabs get a strip of their own at the top. Likes, reposts and replies are X's own buttons. Full-page views (writing a reply, photos) get the whole pane.
- **Rationale:** At this width X spends 68 of 480 pixels on its menu and the first 170 on tabs and the box for new posts; the user only wants to read.
- **Limit:** X currently serves two different front ends. Seen signed in on 2026-12-23: the older one, whose marks (`data-testid`) the hiding relies on. In the newer one more of the page stays visible, nothing breaks.
- **Memory:** X keeps what was scrolled past (761 to 794 MB). The page now cleans up after six screens, once the user stops to read: 721 MB while scrolling, 610 MB afterwards.

## ADR-033: Memory In Full Mode
- **Date:** 2026-12-23. Replaces ADR-025 and the memory cleanup of ADR-018.
- **Decision:** Every site gets the cleanup, every 4 videos. Only the tab left last stays loaded, for 20 s. The hidden Instagram inbox runs at WebView2's low memory level and is cleaned up with every report.
- **Rationale:** Private working set, 2026-12-23. After 20 swipes: Instagram 801 and 769 MB before, 702 and 688 MB after; TikTok (517, 578 against 541, 550) and YouTube (487, 397 against 392, 408) show no clear difference. YouTube, Instagram and TikTok opened one after the other: 921 MB before and 803 after, 20 s later 846 and 633. The open inbox costs about 97 MB instead of 150. One cleanup takes one frame of 45 to 60 ms.
- **Tried without effect on TikTok:** smaller media buffers, a GPU memory limit, low-end device mode, GPU in the browser process (544 to 577 MB, within the spread), Chromium's memory pressure signal, the older graphics backend (more, not less), and emptying the buffers of Instagram videos already passed (15 MB, but going back then waits). The page's own JavaScript uses only about 90 MB; the rest is the site's code, pictures, video and graphics buffers.

## ADR-034: No Forced H.264
- **Date:** 2026-12-23
- **Decision:** The sites keep choosing the video format; there is no "h264ify" setting.
- **Rationale:** Measured with the browser's own media report: Instagram already sends H.264 only, YouTube AV1, TikTok mostly HEVC, and all of it is decoded by the graphics card (RTX 5090). Hiding AV1, VP9 and HEVC from YouTube gave 401 and 370 MB against 448 and 359 MB, so no difference. Such a filter helps computers whose graphics card cannot decode AV1 or VP9.

## ADR-035: Saver Mode Has A Light Feed
- **Date:** 2026-12-23
- **Decision:** In saver mode Instagram and TikTok videos play from their direct addresses in the Friends player. The site's own page is opened off-screen only until its lists have delivered about 30 videos, again when 12 are left, and is closed at once when the user leaves the tab. Sponsored entries are left out. The waiting list and the last 2000 shown videos are saved in `light.json`.
- **Rationale:** The memory belongs to the sites' pages (ADR-015), so the only large saving is not to have them open. A complete rewrite would not lower memory either and would have to imitate the sites' signed requests; here the page asks for everything itself.
- **Measured (private working set, one run each):** TikTok 278 MB after 10 swipes (full mode 517 to 587), Instagram 278 MB (full mode 688 to 801), bubble 4 MB. While collecting, for 14 to 24 s, 590 to 720 MB. The next video starts within about 3 ms. The first start shows a video after 5 to 7 s, later ones after 0.6 s, coming back from the bubble 0.8 s.
- **Price:** No likes, saves, reposts or comments, and the site does not see what is watched, so its suggestions can get weaker. YouTube does not hand out playable addresses and X is text, so both keep their page.

## ADR-036: A Picture Shrinks, Not The Window
- **Date:** 2026-12-23
- **Decision:** Shrinking to the bubble and growing back animate a picture of the player (`PrintWindow`) in a layered window: rounded box to circle, the bubble's face fading in. The real window is hidden or placed underneath meanwhile and never resized. Windows' "animation effects" setting is respected.
- **Rationale:** The old animation resized the real window in 14 steps, and the site laid itself out again at each of them. The last picture is kept while the bubble is shown (about 5 MB), so growing back starts at once and hides the loading screen in saver mode.
- **Checked:** Screen recordings of both directions, in full and saver mode. Drawing one step takes 0.2 to 2.5 ms.

## ADR-037: X Smaller, Tall Pictures Limited
- **Date:** 2026-12-23
- **Decision:** The X page runs at 85 % zoom; our own buttons keep their size. A picture or video taller than 48 % of the window is made narrower until it fits, never cropped. The size is watched, because X opens a post with a placeholder and gives the media its real height later; measuring once missed most of them.
- **Checked:** In the signed-in feed, 28 videos and 42 picture tiles over 32 steps: none taller than the limit.

## ADR-038: Click-Through Leaves The Buttons Working
- **Date:** 2026-12-24
- **Decision:** In click-through mode only the video lets clicks through. Over our own buttons, the site's open windows, sign-in pages and (on X) the site's own buttons the player takes the mouse. The wheel over the player always belongs to it and no longer reaches the window behind.
- **Rationale:** The first version made the whole window see-through for the mouse, so liking, scrolling and even shrinking to the bubble were impossible. Windows can only switch this for a whole window, so a loop follows the cursor and switches in time. The wheel needs the `WH_MOUSE_LL` listener of ADR-013, now also installed in this mode.
- **Limit:** After moving from a button onto the video, the first 30 ms still belong to the player. The wheel is only taken when the player is kept on top; otherwise another window may lie over it.
- **Bubble:** 46 instead of 68 pixels, half see-through until the mouse is on it.
- **Pause button:** Clicking the video cannot pause it in this mode, so the bottom bar shows a pause button, only while the mode is on.

## ADR-039: Instagram Ads Are Emptied At The Source, Wide Videos Fit, The Light Feed Tries Again
- **Date:** 2026-12-27. Extends ADR-026 and ADR-035.
- **Ads:** Instagram sends sponsored reels in an answer of their own (`xdt_injected_reels_units.ad_media_items`, over XHR) and mixes them in itself. That list now reaches the page empty. The "Sponsored" label stays as a second check; alone it depended on the label being drawn before the swipe.
- **Fit:** A video that would lose more than about 13 % of its width in the pane is shown whole with black bars (wide, square, 4:5). Before, only the Friends player did this.
- **Light feed:** Refresh during a running collection left the list empty for good ("Could not get a video"), because the old collection had already handed out its videos. Refresh now ends it and a new one follows; an empty result is tried twice, and the page repeats its first message if no answer comes.
- **Checked:** Signed in: the server sent 3 ads, the page received 0 and none was shown. A 16:9 and a 4:5 reel were shown whole. Refresh in saver mode on TikTok failed for 12 s before the change and brought 24 videos after it.

## ADR-040: Friends Is The Sites' Own Message Page
- **Date:** 2026-12-27. Replaces ADR-022, ADR-024 and ADR-030.
- **Decision:** The Friends tab opens `instagram.com/direct/inbox` or `tiktok.com/messages` in the pane, at 75 % zoom. We add a strip for the tabs, a choice of site, a narrow list on TikTok, and put an opened video on the whole pane with a way back. Reading conversations in the background, the own queue, direct video addresses, reactions and replies are gone (about 1,700 lines). The red badge still comes from reading the message lists only.
- **Rationale:** A friend of the owner saw frozen videos and videos they had already watched. The app could not know what was watched on a phone and guessed; a video whose address could not be fetched stayed on screen without a message or a new try. On the site's own page there is nothing to guess or to fetch.
- **Price:** No swiping from one friend's video to the next, more memory than the empty player page, and an opened conversation counts as seen, as on the site.
- **Saver mode** keeps the direct player, now called light player (`13_light.js`).
- **Privacy:** `friends.json` no longer holds names and links; an old file is emptied on the first start.
- **Checked:** Signed in, both sites: list, conversation, shared video, back by button and `Esc`, hide and show, back to Reels. The text field lies inside the pane. Not checked: photo posts, sending a message, the badge with a real new video, click-through.

## ADR-041: No Bare Moments Between Pages
- **Date:** 2026-12-27
- **Decision:** The tabs are mounted before a page has a body and stay above the loading screen. When the tab changes, the new page is created out of sight and takes its place only after it has drawn (`__VIBESCROLL__.drawn`), then the old one is parked. In Friends the clicked picture grows to the pane and gives way to the video; the way back shows the conversation only once it has its size again. Instagram's bottom bar and its call, video call and details buttons are hidden, TikTok's list shows pictures only, and the bar on the left shares its look with the tabs (`PILL_CSS`).
- **Rationale:** The owner found the first version of ADR-040 rough. Recordings showed about a second of black between tabs, because the old page was closed first, and the sites' own windows for a few frames around a video.
- **Timers:** Instagram replaces `clearTimeout`, and its version does not cancel timers set before. The 12 s safety timer of the loading screen therefore fired later and removed a curtain that was needed. The script now keeps the browser's own timer functions from the start; this concerned all our timers on Instagram.
- **Checked:** Screen recordings of every change between Reels, Friends (both sites, video and back) and Shorts; X, TikTok and split view by status. Not checked: other accounts, a TikTok conversation with unread messages (the red dot).
