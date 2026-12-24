# VibeScroll Architecture

## High-Level Flow

```text
User / Global Boss-Key (Win32 RegisterHotKey) / Optional AI Harness Hooks
        │
        ▼
┌────────────────────────────────────────────────────────────────────────┐
│  VibeScroll (Single Tauri v2 Rust Binary)                              │
│                                                                        │
│  1. State Controller & Watchdog (src-tauri/src/state.rs)               │
│     ├─ Default Mode: Free (standalone multi-stream shorts player)      │
│     │    • Always-on-top over apps & borderless games (no focus steal) │
│     │    • Tracks active_panes (1..3) and single audio_owner           │
│     │    • boss_hidden toggle preserves layout & config untouched      │
│     └─ Optional Mode: AiCoding                                         │
│          • Multi-session busy/idle state machine + debounce + pinning  │
│                                                                        │
│  2. Windows                                                            │
│     ├─ "overlay" Host Window (non-resizable, frameless, corner-locked) │
│     │    ├─ child webview: pane-instagram (last one parked, 20s evict) │
│     │    ├─ child webview: pane-tiktok    (last one parked, 20s evict) │
│     │    ├─ child webview: pane-youtube   (last one parked, 20s evict) │
│     │    ├─ child webview: pane-x         (reader: site's own feed)   │
│     │    └─ child webview: pane-friends (own light player, no site)    │
│     │    • All panes share one WebView2 data_directory & BROWSER_ARGS  │
│     │    • Injected Trusted-Types-safe JS bridge (inject/*.js):        │
│     │      full-bleed video stage, center Play/Pause FX, perceptual    │
│     │      volume curve, dynamic top pill with Friends DM badge &      │
│     │      hover +/− multi-stream controls, bottom-sheet comments      │
│     │      drawer (IG/TT/YT), seekable timeline, platform-aware dock   │
│     ├─ "login" Dedicated Sign-In Window (shared WebView2 profile)      │
│     │    • Clean site login (no page script) + automatic cookie check  │
│     └─ "settings" On-Demand Control Panel & Onboarding (ui/index.html) │
│          • Created on demand and destroyed on close (0 MB idle RAM)    │
│                                                                        │
│  3. Global Input Service (src-tauri/src/hotkey.rs)                     │
│     └─ Dedicated OS thread using Win32 RegisterHotKey (boss key) and   │
│        optional WH_MOUSE_LL scroll listener (only when Game Mode ON)   │
│                                                                        │
│  4. Friends DM Store (src-tauri/src/friends.rs)                        │
│     └─ Sequential offscreen incoming-only IG/TikTok DM collector       │
│        (50 per visit, 200 remembered, atomic friends.json)             │
│                                                                        │
│  5. Loopback Hook Server (tiny_http on 127.0.0.1:47821)                │
│     └─ Always bound as single-instance guard; ignores /busy & /idle    │
│        cleanly in Free mode; triggers AI automation in AiCoding mode   │
└────────────────────────────────────────────────────────────────────────┘
```

## Key Modules

- `src-tauri/src/main.rs` — Windows GUI subsystem entry point (no console window).
- `src-tauri/src/lib.rs` — Tauri v2 setup, on-demand Settings window lifecycle, tray icon, async IPC commands, and deferred background DM sync.
- `src-tauri/src/config.rs` — Schema v2 atomic `config.json` (`tmp` + `rename`, corrupt backup to `.bad`), `AppMode` (`Free` | `AiCoding`), ordered `platforms` list, global `hotkey`, `game_mode`, and persistent WebView2 profile path.
- `src-tauri/src/ai_tools.rs` — Hook client (`--hook busy|idle`) and connector for Claude Code, Codex, OpenCode and Antigravity. Runs before Tauri starts, so a hook call takes about 15 ms.
- `src-tauri/src/updates.rs` — Daily update check, signature-verified download and hand-over to the installer (`tauri-plugin-updater`).
- `scripts/release.ps1` — Builds the signed installer and `latest.json`; prints the publish command but does not run it.
- `src-tauri/windows/installer-hooks.nsh` — Installer steps: offer to connect AI tools, remove the connections on uninstall.
- `src-tauri/src/bubble.rs` — Native layered window for the floating mascot (drag, edge snap, unread dot). Not a webview, so it costs no renderer process.
- `src-tauri/src/gamepad.rs` — XInput + `winmm` polling thread for one assigned button; idle unless enabled and the player is visible.
- `src-tauri/src/friends_sync.rs` — Off-screen pages for Friends: the live Instagram list, periodic checks, collecting videos, fetching their direct addresses and answering a message with an emoji or a written reply. Scripts: `dm_rows.js` (list rows), `dm_watch.js` (badge, never opens a conversation), `dm_chat.js` (reads an open conversation), `dm_collect.js`, `dm_media.js`, `dm_react.js`.
- `src-tauri/src/morph.rs` — The player turning into the bubble and back: a picture of the player in a click-through layered window; the real window appears underneath once its page has drawn itself.
- `src-tauri/src/light.rs` + `light_collect.js` — Saver mode's light feed: opens the site off-screen for a few seconds, reads its video lists, closes it, and feeds the direct addresses to the Friends player. What is left waits in `light.json`.
- `src-tauri/src/friends.rs` — Decides which DM videos are new, watched or history, holds the queue of the current visit and the badge count, saves all of it in `friends.json`.
- `src-tauri/src/click_through.rs` — Click-through mode: asks the page under the cursor (`takesMouse` in `02_page.js`) and switches the window between passing the mouse on and taking it.
- `src-tauri/src/hotkey.rs` — Dedicated Win32 `RegisterHotKey` worker thread with dynamic rebinding plus an on-demand `WH_MOUSE_LL` wheel listener for Game Mode and click-through mode.
- `src-tauri/src/server.rs` — Hardened loopback `tiny_http` server (`/busy`, `/idle`, `/status`, `/friends/status`, `/friends/refresh`) + duplicate-launch forwarding.
- `src-tauri/src/state.rs` — Single `wants_overlay` authority, atomic `mutate_config`, multi-pane coordinator (`PaneId`), `boss_hidden` toggle, and Free/AI watchdog.
- `src-tauri/src/win_focus.rs` — Pure Win32 FFI for borderless dark chrome (`WS_POPUP`, zero white edge), harness detection, Alt+Tab filtering, focus-safe `SetWindowPos(HWND_TOPMOST, SWP_NOACTIVATE)`, and D3D exclusive fullscreen detection.
- `src-tauri/src/overlay.rs` — Multi-pane host `Window` + `Window::add_child` WebView coordinator, 20s sweeper for the one parked pane, login window with `cookies_for_url()` auto-detection, and `vibescroll.internal` bridge.
- `src-tauri/src/inject/*.js` — One page script split into 20 parts, joined at compile time in file-name order and sharing one scope: Trusted-Types-safe Shadow DOM HUD, frosted splash curtain, center Play/Pause burst FX, perceptual audio curve, dynamic top switcher with hover `+`/`−` split-stream buttons, sender avatar + platform badge + `✓ Watched` pill, full-width bottom-sheet comments drawer, photo posts that behave like a video (`08_photos.js`), the X reader (`13_x.js`), and platform adapters for Instagram, TikTok, and YouTube Shorts.
