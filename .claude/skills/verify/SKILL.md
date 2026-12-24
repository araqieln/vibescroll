---
name: verify
description: Checks a VibeScroll change in the running app - builds it, starts it muted with a debug port, reads and photographs the player page, closes it again. Use after changing src-tauri/ or ui/, before calling the work done or committing it.
---

# Verify a change in the running app

One pass over the thing that changed is enough. Run from the repo root.

1. `node --check` on every changed `.js` file, then `cargo test --manifest-path src-tauri/Cargo.toml`.
2. `make build` (the scripts in `inject/` are compiled in, so a JS change needs it too).
3. `V=.claude/skills/verify/vs.mjs`, then `node $V start`. It prints `/status`; `last_error` must be `null`. Give the site about 8 s.
4. Look at what changed:
   - `node $V js instagram.com/reels "<expression>"` reads the page. For longer code pass a file.
   - `node $V shot instagram.com/reels <out.png>` takes a picture. Look at it.
   - `curl -s -X POST http://127.0.0.1:<port>/next` (also `/show`, `/hide`, `/toggle`) acts from outside; the port is `DEFAULT_PORT` in `src-tauri/src/config.rs`.
5. `node $V stop`, also when a check failed. While it runs, port 9333 gives any local program access to the signed-in pages.

A quick health check for the player:

```js
({ hud: Boolean(window.__VIBESCROLL__), playing: [...document.querySelectorAll('video')].some((v) => !v.paused && v.currentTime > 0) })
```

## Traps

- The app uses the owner's real, signed-in accounts. Do not like, repost, reply or react while testing, and do not read or photograph the inbox page (`/direct/`).
- `instagram` alone matches the hidden inbox page first. Use `instagram.com/reels`; `node $V pages` lists the addresses.
- Git Bash turns an argument that starts with `/` into a Windows path, so never write `/reels/`.
- `start` refuses while a copy is already open. That copy is the owner's: ask, do not kill it.

## What this cannot see

The page picture has no native parts: the bubble, the shrink animation, click-through, transparency, window position, and sound (it starts muted). Check those with a screen capture, or say plainly that they were not checked and ask the owner to look.
