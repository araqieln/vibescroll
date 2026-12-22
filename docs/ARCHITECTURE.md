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
│     │    ├─ child webview: pane-instagram (warm-parked, 45s idle evict)│
│     │    ├─ child webview: pane-tiktok    (warm-parked, 45s idle evict)│
│     │    ├─ child webview: pane-youtube   (warm-parked, 45s idle evict)│
│     │    └─ child webview: pane-friends-a / b (2-slot ping-pong DM)    │
│     │                     + pane-friends (local friends-done.html)     │
│     │    • All panes share one WebView2 data_directory & BROWSER_ARGS  │
│     │    • Injected Trusted-Types-safe JS bridge (inject.js):          │
│     │      full-bleed video stage, center Play/Pause FX, perceptual    │
│     │      volume curve, dynamic top pill with Friends DM badge &      │
│     │      hover +/− multi-stream controls, bottom-sheet comments      │
│     │      drawer (IG/TT/YT), seekable timeline, platform-aware dock   │
│     ├─ "login" Dedicated Sign-In Window (shared WebView2 profile)      │
│     │    • Clean site login (no inject.js) + automatic cookie check    │
│     └─ "settings" On-Demand Control Panel & Onboarding (ui/index.html) │
│          • Created on demand and destroyed on close (0 MB idle RAM)    │
│                                                                        │
│  3. Global Input Service (src-tauri/src/hotkey.rs)                     │
│     └─ Dedicated OS thread using Win32 RegisterHotKey (boss key) and   │
│        optional WH_MOUSE_LL scroll listener (only when Game Mode ON)   │
│                                                                        │
│  4. Friends DM Store (src-tauri/src/friends.rs)                        │
│     └─ Sequential offscreen incoming-only IG/TikTok DM collector       │
│        (capped at 50 unwatched items, atomic friends_seen.json)        │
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
- `src-tauri/src/dm_watch.js` — Counts unread video messages from the Instagram inbox list in a short-lived off-screen webview; never opens a conversation. Shares `ig_inbox_rows.js` with the walker.
- `src-tauri/src/friends.rs` — Chronological mixed IG+TikTok DM queue (50-item cap), explicit `mark_current_watched` persistence (`friends_seen.json`), free prev/next browsing, and `peek_next_item` for ping-pong pre-warming.
- `src-tauri/src/hotkey.rs` — Dedicated Win32 `RegisterHotKey` worker thread with dynamic rebinding plus optional on-demand `WH_MOUSE_LL` Game Mode wheel controller.
- `src-tauri/src/server.rs` — Hardened loopback `tiny_http` server (`/busy`, `/idle`, `/status`, `/friends/status`, `/friends/refresh`) + duplicate-launch forwarding.
- `src-tauri/src/state.rs` — Single `wants_overlay` authority, atomic `mutate_config`, multi-pane coordinator (`PaneId`), `boss_hidden` toggle, and Free/AI watchdog.
- `src-tauri/src/win_focus.rs` — Pure Win32 FFI for borderless dark chrome (`WS_POPUP`, zero white edge), harness detection, Alt+Tab filtering, focus-safe `SetWindowPos(HWND_TOPMOST, SWP_NOACTIVATE)`, and D3D exclusive fullscreen detection.
- `src-tauri/src/overlay.rs` — Multi-pane host `Window` + `Window::add_child` WebView coordinator, 2-slot ping-pong Friends pre-warming, 45s idle sweeper for parked panes, sequential incoming-only DM collectors, login window with `cookies_for_url()` auto-detection, and `vibescroll.internal` bridge.
- `src-tauri/src/inject.js` — Trusted-Types-safe Shadow DOM HUD, frosted splash curtain, center Play/Pause burst FX, perceptual audio curve, dynamic top switcher with hover `+`/`−` split-stream buttons, sender avatar + platform badge + `✓ Watched` pill, full-width bottom-sheet comments drawer, and platform adapters for Instagram, TikTok, and YouTube Shorts.
