# VibeScroll — Agent Rules

## Scope & Goal
VibeScroll is a lightweight desktop overlay (Tauri v2 + native WebView2/WebKit) that shows a small, monitor-scaled short-video overlay (Instagram Reels, TikTok, YouTube Shorts) while an AI coding harness (Claude Code, Codex, Antigravity, OpenCode, etc.) is thinking or executing tools, and hides/mutes it immediately when the harness finishes or needs user input.

## Core Engineering Rules
- **Smallest clean solution:** No frontend bundler bloat (`node_modules` is avoided); the control UI uses vanilla HTML/CSS/JS served via Tauri `frontendDist`.
- **Never block the harness:** Hook scripts must fail open (exit `0`) with a strict short timeout (`<= 300ms`) if VibeScroll is not running.
- **Zero audio leak:** Hiding the overlay on `/idle` must mute and pause every `<video>` element before hiding the window.
- **Persistent login:** The overlay WebView always uses an explicit `data_directory` so Instagram/TikTok sessions survive app restarts.
- **Loopback only:** The built-in HTTP hook server binds strictly to `127.0.0.1` (default port `47821`).
- **Keep docs in sync:** Update `docs/ARCHITECTURE.md`, `docs/DECISIONS.md`, and `docs/CONSTANTS.md` whenever ports, endpoints, config schema, or window behavior changes.
- **Check in the running app:** Follow `.claude/skills/verify/SKILL.md` before calling a change done.

## Project Layout
- `src-tauri/` — Rust backend (Tauri v2 app, HTTP hook server, overlay lifecycle, tray icon, config persistence)
- `ui/` — Control panel / settings frontend (vanilla HTML/CSS/JS)
- `hooks/` — Cross-harness hook client & installer scripts (Claude Code, Codex, Antigravity)
- `docs/` — Architecture, ADRs, constants
