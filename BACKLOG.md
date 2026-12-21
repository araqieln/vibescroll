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

## Planned (v0.2+)
- [ ] Generic CLI wrapper (`vibescroll-wrap <command>`) for tools without hook/plugin support
- [ ] Multi-monitor picker (choose target monitor explicitly)
- [ ] Global hotkeys to toggle or skip video (`Ctrl+Alt+V`, `Ctrl+Alt+Down`)
- [ ] GitHub Actions release builds (Windows `.exe`/`.msi`, macOS `.dmg`, Linux `.AppImage`)
