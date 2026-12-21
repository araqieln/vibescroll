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
│     │    ├─ child webview: pane-instagram (optional)                   │
│     │    ├─ child webview: pane-tiktok    (optional)                   │
│     │    └─ child webview: pane-youtube   (optional)                   │
│     │    • All panes share one WebView2 data_directory & BROWSER_ARGS  │
│     │    • Injected Trusted-Types-safe JS bridge (inject.js):          │
│     │      full-bleed video stage, frosted splash, dynamic top pill    │
│     │      with hover +/− multi-stream controls, seekable progress,    │
│     │      platform-aware dock, hover stats, single-notch wheel nav    │
│     ├─ "login" Dedicated Sign-In Window (shared WebView2 profile)      │
│     │    • Clean site login (no inject.js) + automatic cookie check    │
│     └─ "settings" Control Panel & First-Run Onboarding (ui/index.html) │
│          • Onboarding wizard, platform order/visibility manager,       │
│            boss-key recorder, themes/languages, optional AI Mode tab   │
│                                                                        │
│  3. Global Hotkey Service (src-tauri/src/hotkey.rs)                    │
│     └─ Dedicated OS thread using Win32 RegisterHotKey (no main-thread  │
│        blocking, no WH_KEYBOARD_LL hooks, 250ms debounce)              │
│                                                                        │
│  4. Loopback Hook Server (tiny_http on 127.0.0.1:47821)                │
│     └─ Always bound as single-instance guard; ignores /busy & /idle    │
│        cleanly in Free mode; triggers AI automation in AiCoding mode   │
└────────────────────────────────────────────────────────────────────────┘
```

## Key Modules

- `src-tauri/src/main.rs` — Windows GUI subsystem entry point (no console window).
- `src-tauri/src/lib.rs` — Tauri v2 setup, onboarding vs. direct-player startup, tray icon, async IPC commands.
- `src-tauri/src/config.rs` — Schema v2 atomic `config.json` (`tmp` + `rename`, corrupt backup to `.bad`), `AppMode` (`Free` | `AiCoding`), ordered `platforms` list, global `hotkey`, and persistent WebView2 profile path.
- `src-tauri/src/hotkey.rs` — Dedicated Win32 `RegisterHotKey` worker thread with dynamic runtime rebinding and conflict detection.
- `src-tauri/src/server.rs` — Hardened loopback `tiny_http` server + duplicate-launch forwarding.
- `src-tauri/src/state.rs` — Single `wants_overlay` authority, atomic `mutate_config`, multi-pane & audio-owner coordinator, `boss_hidden` toggle, and Free/AI watchdog.
- `src-tauri/src/win_focus.rs` — Pure Win32 FFI for harness detection, Alt+Tab filtering, focus-safe `SetWindowPos(HWND_TOPMOST, SWP_NOACTIVATE)`, and D3D exclusive fullscreen detection.
- `src-tauri/src/overlay.rs` — Multi-pane host `Window` + `Window::add_child` WebView coordinator, login window with `cookies_for_url()` auto-detection, and `vibescroll.internal` bridge.
- `src-tauri/src/inject.js` — Trusted-Types-safe Shadow DOM HUD, frosted splash curtain, dynamic top switcher with hover `+`/`−` split-stream buttons, audio-owner enforcement, and platform adapters for Instagram, TikTok, and YouTube Shorts.
