# VibeScroll Architecture

## High-Level Flow

```text
[AI Harness: Claude Code / Codex / Antigravity / OpenCode]
        │
        │  UserPromptSubmit / PreToolUse / PreInvocation ──► POST /busy?session=<id>
        │  Stop / Notification                           ──► POST /idle?session=<id>
        │  (If VibeScroll is closed on /busy, hook auto-launches binary silently)
        ▼
┌────────────────────────────────────────────────────────────────┐
│  VibeScroll (Single Tauri v2 Rust Binary)                      │
│                                                                │
│  1. Local HTTP Server (tiny_http on 127.0.0.1:47821)           │
│     └─ Tracks active busy sessions (HashMap<session_id, ts>)   │
│     └─ Exposes /busy, /working, /idle, /show, /hide, /toggle,  │
│        /next, /settings, /status                               │
│                                                                │
│  2. State Controller & Focus Watchdog (src-tauri/src/state.rs) │
│     ├─ IDLE ──(/busy)──► DEBOUNCING ──(timer)──► SHOWING       │
│     ├─ SHOWING/DEBOUNCING ──(last /idle)──► IDLE (unless       │
│     │  always_open or manual_pin is active)                    │
│     └─ Harness pinning (win_focus.rs): tracks active harness   │
│        process, ignores transient Alt+Tab switchers, suspends  │
│        overlay on external apps, resumes when returning        │
│                                                                │
│  3. Windows                                                    │
│     ├─ "overlay"  (WebviewUrl::External: IG / TikTok / Shorts) │
│     │    • Monitor/harness-corner 9:16 frameless geometry      │
│     │    • Persistent WebView profile (login survives restart) │
│     │    • Injected Trusted-Types-safe JS bridge (inject.js):  │
│     │      full-bleed staging, document_start frosted splash,  │
│     │      top platform switcher, seekable progress bar,       │
│     │      frosted bottom dock, hover stats, wheel navigation  │
│     └─ "settings" (WebviewUrl::App: ui/index.html, hidden by   │
│          default until gear icon or tray is clicked)           │
│          • Themes (6 accents × 3 surfaces), 4 languages,       │
│            interactive monitor corner/scale preview,           │
│            always_open toggle, live telemetry & hook snippets  │
│                                                                │
│  4. System Tray                                                │
│     └─ Quick Show/Hide, Next Video, Pause Auto, Settings, Quit │
└────────────────────────────────────────────────────────────────┘
```

## Key Modules

- `src-tauri/src/main.rs` — Windows GUI subsystem entry point (no console window).
- `src-tauri/src/lib.rs` — Tauri v2 app setup, CLI args (`--initial-busy=<session>`, `--settings`), tray icon, async IPC commands.
- `src-tauri/src/config.rs` — JSON config at `%APPDATA%\dev.vibescroll.app\config.json` and persistent WebView2 profile at `%LOCALAPPDATA%\dev.vibescroll.app\webview-profile`.
- `src-tauri/src/server.rs` — Loopback-only `tiny_http` server on `127.0.0.1:<port>`.
- `src-tauri/src/state.rs` — Multi-session busy/idle state machine, debounce timer, stale watchdog (10 min), harness foreground polling with 2-tick away debounce.
- `src-tauri/src/win_focus.rs` — Pure Win32 FFI (`user32`/`kernel32`) for harness process detection and transient `Alt+Tab` switcher filtering without cross-process window ownership.
- `src-tauri/src/overlay.rs` — Corner geometry computation, lazy WebView2 overlay creation, base64 app icon injection, and `vibescroll.internal` navigation bridge.
- `src-tauri/src/inject.js` — Trusted-Types-safe Shadow DOM HUD, document_start frosted splash curtain, GPU WAAPI video transitions, platform adapters for Instagram Reels, TikTok (`anchoring-chrome-host`), and YouTube Shorts (`ytd-reel-video-renderer[is-active]`).
- `hooks/vibescroll-hook.py`, `hooks/opencode-vibescroll.js` & `hooks/install-hooks.py` — Zero-friction fail-open hook client/plugin with silent auto-launch and non-destructive installer for Claude Code, OpenCode (v2), Codex, and Antigravity.
