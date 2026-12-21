// VibeScroll plugin for OpenCode (v2+ plugin API, zero external dependencies).
// Wakes up VibeScroll when the local/remote model starts thinking or running tools,
// and hides/mutes it the instant the session goes idle or asks for input.

import { spawn } from "node:child_process"
import { existsSync } from "node:fs"

const PORT = Number(process.env.VIBESCROLL_PORT) || 47821
const BIN_PATH = process.env.VIBESCROLL_BIN || "__VIBESCROLL_BIN__"
const TIMEOUT_MS = 250

let lastSpawnAt = 0

function cleanSession(raw) {
  if (typeof raw === "string" && raw.trim()) {
    return raw.trim().slice(0, 48)
  }
  return "opencode"
}

function autoLaunch(session) {
  const now = Date.now()
  if (now - lastSpawnAt < 4000) return
  if (!BIN_PATH || BIN_PATH === "__VIBESCROLL_BIN__" || !existsSync(BIN_PATH)) return
  lastSpawnAt = now
  try {
    const child = spawn(BIN_PATH, [`--initial-busy=${session}`], {
      detached: true,
      stdio: "ignore",
      windowsHide: true,
    })
    child.unref?.()
  } catch {}
}

async function notify(action, session) {
  const sid = cleanSession(session)
  const url = `http://127.0.0.1:${PORT}/${action}?session=${encodeURIComponent(sid)}`
  try {
    const res = await fetch(url, {
      method: "POST",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    })
    if (!res.ok && action === "busy") {
      autoLaunch(sid)
    }
  } catch {
    if (action === "busy") {
      autoLaunch(sid)
    }
  }
}

async function setup(ctx) {
  const controller = new AbortController()
  const activeSessions = new Set()

  const markBusy = (sid) => {
    const id = cleanSession(sid)
    activeSessions.add(id)
    void notify("busy", id)
  }

  const markIdle = (sid) => {
    const id = cleanSession(sid)
    activeSessions.delete(id)
    void notify("idle", id)
  }

  // Hook tool execution so long tool chains keep the session busy
  try {
    await ctx?.tool?.hook?.("execute.before", (event) => {
      markBusy(event?.sessionID)
    })
  } catch {}

  // Subscribe to OpenCode v2 server event stream (session.status / session.idle / prompts)
  if (ctx?.event?.subscribe) {
    void (async () => {
      try {
        for await (const event of ctx.event.subscribe({ signal: controller.signal })) {
          const type = event?.type
          const props = event?.properties || event || {}
          const sid = props.sessionID || event?.sessionID

          if (type === "session.status") {
            const st = props.status?.type || props.status
            if (st === "busy" || st === "retry") {
              markBusy(sid)
            } else if (st === "idle") {
              markIdle(sid)
            }
          } else if (
            type === "session.idle" ||
            type === "session.error" ||
            type === "permission.asked" ||
            type === "question.asked"
          ) {
            markIdle(sid)
          }
        }
      } catch {}
    })()
  }

  return () => {
    controller.abort()
    for (const sid of activeSessions) {
      void notify("idle", sid)
    }
    activeSessions.clear()
  }
}

export default { id: "vibescroll", setup }
