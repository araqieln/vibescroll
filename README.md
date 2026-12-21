<p align="center">
  <img src="ui/logo.png" alt="VibeScroll mascot" width="96" />
</p>

<h1 align="center">VibeScroll</h1>

<p align="center">
  <strong>A fast, lightweight desktop player for Instagram Reels, TikTok, and YouTube Shorts.</strong><br/>
  Watch 1, 2, or 3 short-video feeds side-by-side in a clean borderless mini window that stays above apps and borderless games — with a global hide/show hotkey and an optional <strong>AI Coding Harness Mode</strong>.
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Tauri-v2-24C8D8?style=flat-square" alt="Tauri v2" />
  <img src="https://img.shields.io/badge/Rust-native-DEA584?style=flat-square" alt="Rust" />
  <img src="https://img.shields.io/badge/Windows-WebView2-0078D6?style=flat-square" alt="Windows WebView2" />
  <img src="https://img.shields.io/badge/License-MIT-green?style=flat-square" alt="MIT License" />
</p>

---

## Why VibeScroll?

Watching Reels, TikTok, or Shorts on desktop usually means heavy browser tabs full of sidebars, clutter, inconsistent scrolling, and constant Alt-Tabbing.

VibeScroll gives you a dedicated native desktop mini-player:
- **Clean full-bleed vertical video** — strips sidebars, nav chrome, and feed clutter automatically while leaving login & 2FA screens untouched.
- **Multi-Stream Split View (1x / 2x / 3x)** — hover any inactive platform tab in the top bar and click **`+`** to stream two or three platforms side-by-side simultaneously, each auto-scrolling independently. Hover and click **`−`** to shrink back to 1 pane.
- **First-run account setup & custom tab order** — connect only the platforms you want on first launch, reorder them (`1st / 2nd / 3rd`), or hide/unhide any platform in Settings.
- **Always-on-top & Global Boss Key** — stays cleanly above apps and borderless-fullscreen games without stealing focus; press your custom global shortcut (default `Alt+Shift+V`) anywhere to mute/hide or instantly restore.
- **Optional AI Coding Mode** — turn on the extra **AI Mode** tab if you want VibeScroll to wake up automatically while **Claude Code**, **OpenCode**, **Codex**, or **Antigravity** is thinking and vanish the instant it replies.

---

## Quick Start

**Prerequisites:** [Rust (`cargo`)](https://rustup.rs/) and Windows 10/11 (Edge WebView2 is built in).

```bash
# Build the native release binary
cargo build --release --manifest-path src-tauri/Cargo.toml

# Run VibeScroll
src-tauri/target/release/vibescroll.exe
```

On first launch, VibeScroll opens the **Account Setup** screen:
1. Click **Sign In** on Instagram Reels, TikTok, or YouTube Shorts (or **Add Without Account** for TikTok/YouTube). Your session is detected automatically and stored locally in a persistent WebView2 profile.
2. Click **Start Watching** — only your connected platforms appear in the top bar.
3. Click the **⚙** gear icon (or the system tray icon) anytime to reorder platforms, set your global hide/show shortcut, pick a corner/size, or enable optional AI Mode.

---

## Features

| Feature | Details |
|---|---|
| **Multi-Stream Split View** | Hover any platform tab and click **`+`** to watch up to **3 platforms simultaneously side-by-side** in one unified host window (`Window::add_child`), each scrolling and playing audio independently with per-pane volume/mute controls. |
| **Platform Manager & Onboarding** | Guided first-run setup with automatic session cookie detection. Only connected & visible platforms appear in the top bar, in your exact chosen order. |
| **Fixed-Resolution Mini Window** | Non-resizable (`resizable: false`) borderless window sized strictly by your Scale % and active pane count, with automatic monitor-width clamping so 2–3 panes never overflow off-screen. |
| **Global Hide / Show Hotkey** | Native Win32 `RegisterHotKey` boss key (default `Alt+Shift+V`, customizable in Settings) works even inside games — mutes & pauses every stream immediately and restores the exact same layout on the next press. |
| **Always-on-Top Over Games** | Stays above normal windows and borderless-fullscreen games without stealing focus (`SetWindowPos` + `SWP_NOACTIVATE`). |
| **Consistent Wheel & Keyboard** | Blocks native double-skips so one mouse wheel notch or `↑` / `↓` moves cleanly by exactly one video across Reels, TikTok, and Shorts. |
| **Platform-Aware Bottom HUD** | **Like** (hover reveals animated Like & Comment stats), **Save / Bookmark** (IG & TikTok), **Repost** (TikTok), **Share** (Copy clean URL or native DM sheet on IG & TikTok), **1x / 2x** speed, **Auto-scroll**, **Volume** hover slider, **Settings**, and **Hide**. |
| **Seekable Timeline** | Thin YouTube-style red progress bar with `elapsed / duration` right above the bottom dock. |
| **Persistent Settings & Themes** | Atomic `config.json` persistence, 6 accent colors × 3 surfaces (`Obsidian`, `Midnight`, `Paper`), and 4 languages (`English`, `Türkçe`, `Deutsch`, `日本語`). |
| **Optional AI Coding Mode** | Off by default. Enable it in the **AI Mode** tab to automatically pop up while your AI coding harness thinks and hide the moment it replies (includes animated 🔒/🔓 dock lock and harness pinning). |

---

## Optional: AI Coding Harness Mode

Want VibeScroll to pop up only while your AI agent is thinking?

1. Enable **AI Coding Harness Mode** in **Settings → AI Mode**.
2. Wire your harness hook (non-destructive; keeps all existing hooks intact):

```bash
python hooks/install-hooks.py --target claude       # Claude Code
python hooks/install-hooks.py --target opencode     # OpenCode v2+
python hooks/install-hooks.py --target codex        # Codex
python hooks/install-hooks.py --target antigravity  # Antigravity
python hooks/install-hooks.py --target all          # Auto-detect all installed harnesses
```

Or paste this 1-prompt install directly into your AI coding harness:

```text
Install VibeScroll from https://github.com/araqieln/vibescroll:
1. Clone it into a local directory outside my current repo.
2. Build the release binary: cargo build --release --manifest-path src-tauri/Cargo.toml
3. Wire the hook for my harness without overwriting existing hooks:
   python hooks/install-hooks.py --target <claude|opencode|codex|antigravity>
```

| Harness | Integration | Events |
|---|---|---|
| **Claude Code** | `settings.json` command hooks | `UserPromptSubmit` / `PreToolUse` → busy · `Stop` / `Notification` / `SessionEnd` → idle |
| **OpenCode (v2+)** | Native ESM plugin (`plugins/vibescroll.js`) | `session.status`, `tool.execute.before`, `session.idle`, `permission.asked`, `question.asked` |
| **Codex** | `hooks.json` command hooks | `UserPromptSubmit` / `PreToolUse` → busy · `Stop` / `Notification` → idle |
| **Antigravity** | `.agents/hooks.json` | `PreInvocation` → busy · `Stop` → idle |
| **Custom** | Loopback HTTP API | `POST http://127.0.0.1:47821/busy` & `POST http://127.0.0.1:47821/idle` |

---

## Security & Privacy

- **Loopback-only & CSRF-hardened:** The optional hook server binds strictly to `127.0.0.1`, validates `Host` (`127.0.0.1` / `localhost`), rejects browser `Origin` headers (`403`), and enforces `POST` on state-changing routes (`405` on `GET`).
- **Isolated IPC:** Only the local Settings window has Tauri IPC access; external video sites inside player panes have zero access to native commands.
- **Local-only storage:** Cookies, sessions, and atomic `config.json` stay strictly in your OS app-data directories (`%LOCALAPPDATA%\dev.vibescroll.app` and `%APPDATA%\dev.vibescroll.app`).
- **Anti-cheat friendly hotkey:** Uses standard Win32 `RegisterHotKey` rather than low-level keyboard hooks (`WH_KEYBOARD_LL`).
- **Zero telemetry:** No analytics, no tracking, no external backend.

---

## Architecture & Docs

- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) — Multi-pane window architecture, state machine, and module layout
- [docs/DECISIONS.md](docs/DECISIONS.md) — Architecture Decision Records (ADRs)
- [docs/CONSTANTS.md](docs/CONSTANTS.md) — Ports, defaults, and bounds
- [BACKLOG.md](BACKLOG.md) — Roadmap

## License

MIT — see [LICENSE](LICENSE).
