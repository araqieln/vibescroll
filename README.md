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
- **Clean full-bleed vertical video** — strips sidebars, nav chrome, and feed clutter automatically while leaving login & 2FA screens untouched, with YouTube-style center Play/Pause animations and a perceptual volume curve.
- **Unified Friends DM Feed (`👥`)** — collects incoming Instagram & TikTok DM videos (including group chats, strictly excluding your own sent videos) into a single smooth feed with sender avatar + platform logo badge, zero-splash pre-warmed switching, red unread badge, and an explicit **`✓ Watched`** checkmark so watched videos never return.
- **Interactive Comments Drawer (`💬`)** — hover the Like button and click the comment count to open a sleek bottom-sheet comments drawer across Instagram Reels, TikTok, and YouTube Shorts.
- **Multi-Stream Split View (1x / 2x / 3x)** — hover any inactive platform tab (or Friends) in the top bar and click **`+`** to stream two or three feeds side-by-side simultaneously, each scrolling and playing audio independently. Hover and click **`−`** to shrink back to 1 pane.
- **Game Mode (Global Scroll Wheel)** — toggle **Game Mode** in Settings to control videos with your mouse wheel from anywhere on screen while playing games or working in another app.
- **First-run account setup & custom tab order** — connect only the platforms you want on first launch, reorder them (`1st / 2nd / 3rd`), or hide/unhide any platform in Settings.
- **Always-on-top & Global Boss Key** — stays cleanly above apps and borderless-fullscreen games without stealing focus; press your custom global shortcut (default `Alt+Shift+V`) anywhere to mute/hide or instantly restore.
- **Low-overhead resource lifecycle** — on-demand Settings window (0 MB when closed), hidden parked panes with 45s idle eviction, sequential DM sync, and capped WebView2 renderer memory.
- **Optional AI Coding Mode** — turn on the extra **AI Mode** tab if you want VibeScroll to wake up automatically while **Claude Code**, **OpenCode**, **Codex**, or **Antigravity** is thinking and vanish the instant it replies.

---

## Quick Start

1. Download **`VibeScroll_x.y.z_x64-setup.exe`** from the [latest release](https://github.com/araqieln/vibescroll/releases/latest) (about 7 MB, Windows 10/11).
2. Run it. No administrator rights, Rust, Node or Python needed.

The installer is not code-signed yet, so Windows may show "Windows protected your PC". Choose **More info → Run anyway**.

<details>
<summary>Build from source</summary>

Needs [Rust (`cargo`)](https://rustup.rs/).

```bash
# Build the native release binary
cargo build --release --manifest-path src-tauri/Cargo.toml

# Run VibeScroll
src-tauri/target/release/vibescroll.exe

# Optional: build the installer (downloads the Tauri CLI and NSIS)
npx @tauri-apps/cli@2 build --bundles nsis
```

</details>

On first launch, VibeScroll opens the **Account Setup** screen:
1. Click **Sign In** on Instagram Reels, TikTok, YouTube Shorts, or X (or **Add Without Account** for TikTok/YouTube). Your session is detected automatically and stored locally in a persistent WebView2 profile.
2. Click **Start Watching** — only your connected platforms appear in the top bar.
3. Click the **⚙** gear in the mascot menu in the top right corner (or the system tray icon) anytime to reorder platforms, set your global hide/show shortcut, pick a corner/size, or enable optional AI Mode.

---

## Features

| Feature | Details |
|---|---|
| **Unified Friends DM Feed** | Green **`👥`** tab in the top bar collects up to 50 incoming DM videos from Instagram & TikTok (including group chats, excluding your own sent videos), shows sender avatar + Instagram/TikTok logo + **`✓ Watched`** checkmark, displays a red unread badge (Instagram is checked every 5 minutes on its own; TikTok at startup and on refresh), and uses a 2-slot ping-pong buffer for instant zero-splash scrolling. |
| **Interactive Comments Drawer** | Hover the Like button and click the **💬** comment count to slide up a clean full-width bottom-sheet comments drawer on Instagram Reels, TikTok, and YouTube Shorts. |
| **Multi-Stream Split View** | Hover any platform tab (or Friends) and click **`+`** to watch up to **3 streams simultaneously side-by-side** in one unified host window (`Window::add_child`), each scrolling and playing audio independently with per-pane volume/mute controls. |
| **Game Mode (Global Wheel)** | Optional toggle in **Settings → Controls** lets your mouse scroll wheel skip forward/back from anywhere on screen without moving the cursor onto VibeScroll (zero hook overhead when disabled). Pausing the video pauses the wheel too. |
| **Multi-Monitor Picker** | Click any corner of any monitor in the to-scale map in **Settings → Player**. Handles mixed DPI, portrait monitors and unplugged screens. |
| **Saver Mode** | Loads only the platform you are watching, frees memory between scrolls, and closes the page as soon as you shrink the player to the bubble (about 4 MB left; opening it again shows the loading screen). Split view and the Friends tab can also be switched off one by one in full mode. |
| **Floating Mascot Bubble** | The mascot button in the top right corner shrinks the player to a small icon. Drag it anywhere; click it and the player grows back in the nearest corner. |
| **Game Controller** | Assign one controller button in Settings: press for the next video, hold for the previous one. The game receives the button too, so pick one it does not use. |
| **X Feed** | A fourth tab for reading your own X feed in the same small window, with X's own reply, repost and like buttons. X's menu slides in from the left. Links open in your browser. |
| **Photo Posts** | TikTok photo posts play like a video: pictures change by themselves with the post's music; arrows, `←` / `→`, sideways scrolling or dragging change them by hand. Works in Friends too. |
| **Reply to Friends** | The arrow next to the emojis in Friends turns the pill into a text field; the text goes out as a reply to the exact message with the video. |
| **Skip Ads** | Sponsored videos in all three feeds are passed over. Can be switched off in Settings. |
| **Refresh & Quit** | The bottom bar has a refresh button (brand-new feed behind the loading screen). Quit sits in the mascot menu, takes two clicks, and harness hooks respect it. |
| **Mascot Menu** | Only the mascot is visible in the top right corner. Click it to shrink the player; hover it to unfold Settings, auto-scroll, the AI lock, hide and quit. |
| **In-App Updates** | A small dot on the mascot and in Settings shows that a new version is out. **Settings → General → Update** downloads, verifies and installs it; settings and sign-ins stay. |
| **Platform Manager & Onboarding** | Guided first-run setup with automatic session cookie detection. Only connected & visible platforms appear in the top bar, in your exact chosen order. |
| **Fixed-Resolution Mini Window** | Non-resizable (`resizable: false`) borderless window sized strictly by your Scale % and active pane count, with automatic monitor-width clamping so 2–3 panes never overflow off-screen. |
| **Global Hide / Show Hotkey** | Native Win32 `RegisterHotKey` boss key (default `Alt+Shift+V`; any combination or a single key such as `F9` can be set in Settings) works even inside games — mutes & pauses every stream immediately and restores the exact same layout on the next press. |
| **Always-on-Top Over Games** | Stays above normal windows and borderless-fullscreen games without stealing focus (`SetWindowPos` + `SWP_NOACTIVATE`). |
| **Play/Pause FX & Perceptual Audio** | Clicking the video triggers a YouTube-style center Play/Pause animation; volume uses a perceptual loudness curve (`slider^1.9`) with a balanced default and minimal percentage-free slider. |
| **Consistent Wheel & Keyboard** | Blocks native double-skips so one mouse wheel notch or `↑` / `↓` moves cleanly by exactly one video across Reels, TikTok, and Shorts. |
| **Platform-Aware Bottom HUD** | **Like** (hover reveals animated Like & clickable Comment stats), **Save / Bookmark** (IG & TikTok), **Repost** (TikTok), **Share** (Copy clean URL or native DM sheet on IG & TikTok), **1x / 2x** speed, **Refresh**, and **Volume** hover slider. |
| **Seekable Timeline** | Thin YouTube-style red progress bar with `elapsed / duration` right above the bottom dock. |
| **Persistent Settings & Themes** | Atomic `config.json` and `friends.json` persistence, 6 accent colors × 3 surfaces (`Obsidian`, `Midnight`, `Paper`), and 4 languages (`English`, `Türkçe`, `Deutsch`, `日本語`). |
| **Optional AI Coding Mode** | Off by default. Enable it in the **AI Mode** tab to automatically pop up while your AI coding harness thinks and hide the moment it replies (includes animated 🔒/🔓 dock lock and harness pinning). |

---

## Optional: AI Coding Harness Mode

Want VibeScroll to pop up only while your AI agent is thinking?

The installer offers to connect the tools it finds. AI mode itself starts switched off:

1. Turn on **Open while AI is working** in **Settings → AI mode**.
2. Press **Connect** next to Claude Code, Codex, OpenCode or Antigravity. Existing hooks stay as they are, a backup of the settings file is kept next to it, and **Remove** undoes the change. Uninstalling VibeScroll removes the connections too.

Codex asks for approval once: type `/hooks` in Codex. The Python scripts in [`hooks/`](hooks) do the same job for custom setups.

| Harness | Integration | Events |
|---|---|---|
| **Claude Code** | `settings.json` command hooks | `UserPromptSubmit` / `PreToolUse` → busy · `Stop` / `Notification` / `SessionEnd` → idle |
| **OpenCode (v2+)** | Native ESM plugin (`plugins/vibescroll.js`) | `session.status`, `tool.execute.before`, `session.idle`, `permission.asked`, `question.asked` |
| **Codex** | `hooks.json` command hooks | `UserPromptSubmit` / `PreToolUse` → busy · `Stop` / `Notification` → idle |
| **Antigravity** | `~/.gemini/config/hooks.json` | `PreInvocation` → busy · `Stop` → idle |
| **Custom** | Loopback HTTP API | `POST http://127.0.0.1:47821/busy` & `POST http://127.0.0.1:47821/idle` |

---

## Security & Privacy

- **Loopback-only & CSRF-hardened:** The optional hook server binds strictly to `127.0.0.1`, validates `Host` (`127.0.0.1` / `localhost`), rejects browser `Origin` headers (`403`), and enforces `POST` on state-changing routes (`405` on `GET`).
- **Isolated IPC:** Only the local Settings window has Tauri IPC access; external video sites inside player panes have zero access to native commands.
- **Local-only storage:** Cookies, sessions, `friends.json` (videos friends sent, with sender names), and atomic `config.json` stay strictly in your OS app-data directories (`%LOCALAPPDATA%\dev.vibescroll.app` and `%APPDATA%\dev.vibescroll.app`).
- **On-demand input hooks:** Global hide/show uses standard Win32 `RegisterHotKey` (never `WH_KEYBOARD_LL`); Game Mode installs its `WH_MOUSE_LL` scroll listener only while explicitly enabled in Settings and unhooks it immediately when turned off.
- **Zero telemetry:** No analytics, no tracking, no backend of ours. The installed version asks GitHub once a day whether a newer release exists; copies built from source do not.
- **Signed updates:** An update is installed only if it was signed with the project's private key.

---

## Architecture & Docs

- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) — Multi-pane window architecture, state machine, and module layout
- [docs/DECISIONS.md](docs/DECISIONS.md) — Architecture Decision Records (ADRs)
- [docs/CONSTANTS.md](docs/CONSTANTS.md) — Ports, defaults, and bounds
- [BACKLOG.md](BACKLOG.md) — Roadmap

## License

MIT — see [LICENSE](LICENSE).
