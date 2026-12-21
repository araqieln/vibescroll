# Architecture Decision Records (ADRs)

## ADR-001: Tauri v2 Native Overlay vs. Browser Extension
- **Date:** 2026-12-21
- **Decision:** Build as a standalone Tauri v2 desktop application using the OS WebView (Edge WebView2 on Windows).
- **Rationale:** Native `always_on_top`, `skip_taskbar`, frameless/corner geometry, and system tray behavior without fighting browser extension window restrictions. Uses significantly less RAM than Electron while keeping persistent login sessions via `data_directory`.
- **Trade-off:** User signs in once inside the VibeScroll overlay window.

## ADR-002: Zero-Bundler Vanilla UI (`ui/`)
- **Date:** 2026-12-21
- **Decision:** Serve the control panel directly from `ui/` using plain HTML, CSS, and JS with `withGlobalTauri: true`.
- **Rationale:** The settings panel is a small local utility screen. Avoiding React/Vite eliminates `node_modules` and keeps build time, repo size, and maintenance overhead minimal.

## ADR-003: Built-in Loopback HTTP Hook Server (`tiny_http`)
- **Date:** 2026-12-21
- **Decision:** Embed a lightweight `tiny_http` server inside the Tauri binary on `127.0.0.1:47821` instead of running a separate daemon or polling terminal windows.
- **Rationale:** Universal integration across Claude Code, Codex, Antigravity, OpenCode, and custom CLI wrappers via a single HTTP call. Zero polling CPU overhead; hooks fail open in `<250ms` and auto-launch the binary with `--initial-busy=<session>` if closed.

## ADR-004: Loop Wrap Detection for Auto-Scroll
- **Date:** 2026-12-21
- **Decision:** Detect both `ended` and `<video>` playback wrap-around (`prevTime > duration * 0.72 && currentTime < 0.85`) when `auto_scroll` is enabled.
- **Rationale:** Instagram Reels, TikTok, and YouTube Shorts set `loop` on `<video>` elements, so the standard `ended` DOM event often never fires.

## ADR-005: CSP-Safe `vibescroll.internal` Navigation Bridge & Trusted-Types-Safe DOM
- **Date:** 2026-12-21
- **Decision:** Bridge overlay HUD actions back to Rust via `WebviewWindowBuilder::on_navigation` intercepting `https://vibescroll.internal/<action>` (returning `false`), and build all injected Shadow DOM elements exclusively with `document.createElement` / `createElementNS` (zero `innerHTML`).
- **Rationale:** Instagram/TikTok CSP blocks loopback `fetch()`, and YouTube enforces `require-trusted-types-for 'script'` (`TrustedHTML`), which rejects `shadow.innerHTML`.

## ADR-006: Foreground-Polling Harness Pinning (No Cross-Process `GWLP_HWNDPARENT`)
- **Date:** 2026-12-21
- **Decision:** Pin the overlay to the active AI harness via Win32 foreground process matching (`QueryFullProcessImageNameW`), transient `Alt+Tab` switcher filtering (`GetClassNameW`), and automatic suspend/resume — never cross-process `SetWindowLongPtrW(GWLP_HWNDPARENT)`.
- **Rationale:** Cross-process Win32 window ownership attaches both processes' input queues and causes synchronous UI deadlocks (`Application Hang`, Event ID 1002) between WebView2 and Electron harnesses such as Antigravity or VS Code.

## ADR-007: Unified Host Window + Child WebViews (`Window::add_child`) for Multi-Stream Split View
- **Date:** 2026-12-21
- **Decision:** Implement 1–3 side-by-side platform streams inside a single non-resizable host `Window` using Tauri v2's `Window::add_child` (`unstable` feature, pinned `tauri = "=2.13.1"`) sharing one `data_directory` and identical `BROWSER_ARGS`, with single `audio_owner` enforcement.
- **Rationale:** One host window guarantees atomic show/hide, boss-key toggling, topmost ordering over borderless games, and zero inter-pane z-order/Alt-Tab drift compared to managing 3 separate windows.

## ADR-008: Dedicated Win32 `RegisterHotKey` Thread for Global Boss Key
- **Date:** 2026-12-21
- **Decision:** Run `RegisterHotKey` / `GetMessageW` on a dedicated OS thread (`hotkey.rs`) that spawns work off the Tauri main thread and toggles a dedicated `boss_hidden` flag without mutating persisted config.
- **Rationale:** Works reliably inside borderless/windowed games without anti-cheat issues (`WH_KEYBOARD_LL` avoided), adds zero external crate bloat, and guarantees the main thread never contends on `op_lock`.

## ADR-009: Free Standalone Mode as Default with Optional AI Coding Mode
- **Date:** 2026-12-21
- **Decision:** Replace overlapping mode booleans (`standalone_mode` / `always_open` / `pin_to_harness`) with an explicit `AppMode` (`Free` default | `AiCoding` optional) and an ordered `platforms` list (`Vec<PlatformEntry>`) persisted atomically via temp-file rename.
- **Rationale:** Eliminates 8-state boolean ambiguity, delivers immediate value as a standalone multi-platform shorts player with guided onboarding, and keeps the loopback hook server bound in Free mode (returning `{"ignored": true}`) so existing harness hooks never spawn duplicate processes.
