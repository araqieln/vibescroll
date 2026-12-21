<p align="center">
  <img src="ui/logo.png" alt="VibeScroll mascot" width="96" />
</p>

<h1 align="center">VibeScroll</h1>

<p align="center">
  <strong>ADHD solver for vibecoders.</strong><br/>
  A lightweight native desktop overlay that automatically pops up <strong>Instagram Reels</strong>, <strong>TikTok</strong>, or <strong>YouTube Shorts</strong> while your AI coding harness thinks — and mutes, pauses, and vanishes the instant it replies.
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Tauri-v2-24C8D8?style=flat-square" alt="Tauri v2" />
  <img src="https://img.shields.io/badge/Rust-native-DEA584?style=flat-square" alt="Rust" />
  <img src="https://img.shields.io/badge/Windows-WebView2-0078D6?style=flat-square" alt="Windows WebView2" />
  <img src="https://img.shields.io/badge/License-MIT-green?style=flat-square" alt="MIT License" />
</p>

---

## Why VibeScroll?

Waiting 15–90 seconds for Claude Code, Codex, Antigravity, or a local LLM in OpenCode to finish thinking usually turns into Alt-Tabbing to a browser and forgetting you were coding at all.

VibeScroll keeps you right inside your editor:
- You send a prompt → VibeScroll silently wakes up in the corner of your harness window (`0.6s` default delay so instant answers never flash it).
- You scroll Reels, TikTok, or Shorts right there with your mouse wheel.
- The moment your agent finishes or asks for input → VibeScroll cuts the audio, pauses the video, and disappears automatically.
- No manual app launching. No browser extension bloat. No Electron RAM tax.

---

## 1-Prompt Install (Let Your AI Harness Set It Up)

Copy and paste this into **Claude Code**, **OpenCode**, **Codex**, or **Antigravity**:

```text
Install VibeScroll from https://github.com/araqieln/vibescroll:
1. Clone it into a local directory outside my current repo.
2. Build the release binary: cargo build --release --manifest-path src-tauri/Cargo.toml
3. Wire the hook for my harness without overwriting my existing hooks:
   python hooks/install-hooks.py --target <claude|opencode|codex|antigravity>
```

### Manual Setup (2 Commands)

**Prerequisites:** [Rust (`cargo`)](https://rustup.rs/) and Python 3. Windows 10/11 already ships with Edge WebView2.

```bash
# 1. Build the single native release binary
cargo build --release --manifest-path src-tauri/Cargo.toml

# 2. Connect your AI harness (non-destructive; keeps existing hooks intact)
python hooks/install-hooks.py --target claude       # Claude Code (~/.claude/settings.json or CLAUDE_CONFIG_DIR)
python hooks/install-hooks.py --target opencode     # OpenCode v2 (~/.config/opencode/plugins/vibescroll.js)
python hooks/install-hooks.py --target codex        # Codex (~/.codex/hooks.json)
python hooks/install-hooks.py --target antigravity  # Antigravity (.agents/hooks.json)
python hooks/install-hooks.py --target all          # Auto-detect and wire all installed harnesses
```

To cleanly uninstall hooks at any time:

```bash
python hooks/install-hooks.py --target claude --uninstall
```

---

## First Run

After wiring the hook (or running `src-tauri/target/release/vibescroll.exe` directly):

1. VibeScroll starts **unlocked (🔓 Keep Always Open)** on first install so you can comfortably sign in to Instagram, TikTok, or YouTube without the window disappearing mid-login.
2. Once signed in, click the animated **🔒 Lock** button in the overlay's bottom dock to lock it to AI activity — from then on it pops up only while your model works and vanishes the moment it replies.
3. Want to use VibeScroll purely as a standalone mini Reels/TikTok/Shorts player without any AI harness? Toggle **Standalone Shorts mode** in Settings (click **⚙** or the tray icon).

---

## Features

| Feature | Details |
|---|---|
| **3 Platforms, 1 Switcher** | Instant top-bar toggle between **Instagram Reels**, **TikTok**, and **YouTube Shorts** with a frosted loading curtain so raw site chrome never flashes. |
| **Pure Full-Bleed Video** | Strips sidebars, menus, and feed clutter automatically while leaving login / 2FA / consent screens completely untouched. |
| **Consistent Wheel & Keys** | Blocks native double-skips so one mouse wheel notch or `↑`/`↓` press moves cleanly by exactly one video across all three platforms. |
| **Platform-Aware Bottom HUD** | **Like** (hover reveals animated Like & Comment stats), **Save / Bookmark** (IG & TikTok), **Repost** (TikTok), **Share** (Copy clean URL or native DM sheet on IG & TikTok), **1x / 2x** speed, **Auto-scroll** on loop/end, **Volume** hover slider, **Settings**, and **Hide**. |
| **Seekable Timeline** | Thin YouTube-style red progress bar with `elapsed / duration` right above the dock. |
| **Smart Harness Pinning** | Anchors to your active coding harness window, ignores transient `Alt+Tab` switchers, and automatically hides when you switch to another app. |
| **Animated Lock (🔒 / 🔓)** | Starts unlocked on first run for smooth login; click the lock icon in the dock to lock it to AI-only auto-popup/hide, or unlock anytime to keep it open. |
| **Standalone Shorts Mode** | Optional toggle in Settings to run VibeScroll as an independent mini Reels/TikTok/Shorts desktop player with zero harness dependency. |
| **Themes & Languages** | 6 accent colors × 3 surfaces (`Obsidian`, `Midnight`, `Paper`) and 4 languages (`English`, `Türkçe`, `Deutsch`, `日本語`). |

---

## Supported Harnesses

| Harness | Integration | Events |
|---|---|---|
| **Claude Code** | `settings.json` command hooks | `UserPromptSubmit` / `PreToolUse` → busy · `Stop` / `Notification` / `SessionEnd` → idle |
| **OpenCode (v2+)** | Native ESM plugin (`plugins/vibescroll.js`) | `session.status` (`busy`/`retry`/`idle`), `tool.execute.before`, `session.idle`, `permission.asked`, `question.asked` |
| **Codex** | `hooks.json` command hooks | `UserPromptSubmit` / `PreToolUse` → busy · `Stop` / `Notification` → idle |
| **Antigravity** | `.agents/hooks.json` | `PreInvocation` → busy · `Stop` → idle |
| **Anything else** | Direct loopback HTTP API | `POST http://127.0.0.1:47821/busy` & `POST http://127.0.0.1:47821/idle` |

---

## Loopback HTTP API

VibeScroll embeds a tiny loopback-only HTTP server on `127.0.0.1:47821` (configurable in `config.json`):

```bash
# Wake up overlay for a session
curl -s -X POST "http://127.0.0.1:47821/busy?session=my-agent"

# Mute, pause, and hide immediately when done
curl -s -X POST "http://127.0.0.1:47821/idle?session=my-agent"

# Check live state
curl -s "http://127.0.0.1:47821/status"
```

---

## Security & Privacy

- **Loopback-only & CSRF-hardened:** The HTTP server binds strictly to `127.0.0.1`, validates `Host` (`127.0.0.1` / `localhost`), rejects requests with a browser `Origin` header (`403`), and requires `POST` for all state-changing endpoints (`405` on `GET`).
- **Isolated IPC:** Only the local settings window has Tauri IPC capabilities; external web pages inside the overlay have zero access to native commands.
- **Local-only storage:** Cookies, sessions, and `config.json` live strictly in your OS app-data directories (`%LOCALAPPDATA%\dev.vibescroll.app` and `%APPDATA%\dev.vibescroll.app`).
- **Fail-open hooks:** Hook scripts time out in `250ms` and always exit `0`, so VibeScroll can never block or crash your AI harness.
- **Zero telemetry:** No analytics, no tracking, no external backend.

---

## Architecture & Docs

- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) — System overview, state machine, and module layout
- [docs/DECISIONS.md](docs/DECISIONS.md) — Architecture Decision Records (ADRs)
- [docs/CONSTANTS.md](docs/CONSTANTS.md) — Ports, defaults, and bounds
- [BACKLOG.md](BACKLOG.md) — Roadmap

## License

MIT — see [LICENSE](LICENSE).
