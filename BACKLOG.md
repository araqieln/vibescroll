# Backlog

## Shipped (v0.1.0)
- [x] Tauri v2 native desktop app (zero Node bundler, single Rust binary)
- [x] Built-in CSRF/DNS-rebinding hardened loopback HTTP server (`127.0.0.1:47821`)
- [x] Multi-session busy/idle state machine with configurable debounce, stale-session watchdog, and `always_open` mode
- [x] Full-bleed vertical video staging for **Instagram Reels**, **TikTok**, and **YouTube Shorts**
- [x] Trusted-Types-safe Shadow DOM HUD with platform switcher, frosted loading splash, seekable timeline, animated hover stats, and TikTok Repost
- [x] Consistent single-notch mouse wheel and arrow-key navigation across all 3 platforms
- [x] Harness window pinning with `Alt+Tab` filtering (no cross-process Win32 ownership deadlocks)
- [x] Control panel UI with 6 accents × 3 surfaces, 4 languages (`EN`, `TR`, `DE`, `JA`), and interactive monitor preview
- [x] Non-destructive installers for **Claude Code**, **OpenCode (v2 plugin)**, **Codex**, and **Antigravity**
- [x] Pre-release security, concurrency, and privacy audit

## Shipped (v0.4.0)
- [x] Multi-monitor picker with mixed-DPI placement
- [x] Saver mode, optional split view and Friends tab, low-memory hint for hidden pages
- [x] Floating mascot bubble (shrink, drag, grow back)
- [x] Single-key hide/show shortcut (v0.4.1)
- [x] Friends player without loading screens, emoji reactions, instant badge
- [x] See-through player and click-through
- [x] Sponsored videos are skipped; fast swiping without lost swipes
- [x] Saver mode with a light player for Reels and TikTok
- [x] X tab, TikTok photo posts, written replies in Friends
- [x] Game controller button (press = next, hold = previous)
- [x] Game Mode wheel stops while the video is paused
- [x] Feed refresh button, complete quit, Desktop/Start Menu shortcuts
- [x] Automatic Instagram check for the Friends badge
- [x] Friends shows the sites' own message pages (replaces its own player, reactions and replies)
- [x] In-app updates from GitHub Releases
- [x] `Setup.exe` installer; AI tools connect from Settings or the installer without Python

## Planned
- [ ] Generic CLI wrapper (`vibescroll-wrap <command>`) for tools without hook/plugin support
- [ ] Global hotkeys to toggle or skip video (`Ctrl+Alt+V`, `Ctrl+Alt+Down`)
- [ ] GitHub Actions release builds (Windows NSIS `Setup.exe`, macOS `.dmg`, Linux `.AppImage`)
