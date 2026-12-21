# VibeScroll Constants & Defaults

| Constant | Default | Range / Notes |
|---|---|---|
| `HOOK_HOST` | `127.0.0.1` | Loopback only (hardcoded for security) |
| `DEFAULT_PORT` | `47821` | Configurable in `config.json` (`1024..=65535`) |
| `DEFAULT_DEBOUNCE_MS` | `600` | `0..=15000` ms before overlay appears |
| `STALE_SESSION_SECS` | `600` | Auto-expires orphaned busy session after 10 min |
| `DEFAULT_SCALE_PERCENT` | `20` | `14..=35` (% of monitor width) |
| `MIN_OVERLAY_WIDTH` | `280` | Logical pixels |
| `MAX_OVERLAY_WIDTH` | `480` | Logical pixels |
| `ASPECT_RATIO` | `9:16` | Vertical short-video aspect ratio |
| `EDGE_MARGIN_X` | `16` | Logical pixels from window/screen edge |
| `EDGE_MARGIN_TOP` | `16` | Logical pixels from top edge |
| `EDGE_MARGIN_BOTTOM` | `56` | Logical pixels above Windows taskbar (20px when anchored inside harness window) |
| `HOOK_CLIENT_TIMEOUT_MS` | `250` | Max wait in `hooks/vibescroll-hook.py` before failing open / auto-launching |

## Supported Platforms

| Platform Key | URL |
|---|---|
| `instagram` | `https://www.instagram.com/reels/` |
| `tiktok` | `https://www.tiktok.com/foryou` |
| `youtube` | `https://www.youtube.com/shorts` |
