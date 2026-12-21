#!/usr/bin/env python3
"""Zero-friction cross-harness hook client for VibeScroll.

- Sends POST /busy or /idle to the local VibeScroll server on 127.0.0.1.
- On 'busy', if VibeScroll is not running yet, automatically spawns the binary
  in the background with --initial-busy=<session> and returns immediately (<20ms)
  so the user never has to launch VibeScroll manually.
- Always exits 0 so it never slows down or breaks an AI coding harness.
"""

from __future__ import annotations

import json
import os
import shutil
import subprocess
import sys
import urllib.parse
import urllib.request
from pathlib import Path

DEFAULT_PORT = int(os.environ.get("VIBESCROLL_PORT", "47821"))
TIMEOUT_SECS = 0.25
REPO_ROOT = Path(__file__).resolve().parent.parent


def extract_session_id() -> str:
    if sys.stdin is None or sys.stdin.isatty():
        return "default"
    try:
        raw = sys.stdin.read()
        if not raw.strip():
            return "default"
        data = json.loads(raw)
        for key in ("session_id", "sessionId", "conversation_id", "conversationId"):
            val = data.get(key)
            if isinstance(val, str) and val.strip():
                return val.strip()[:48]
    except Exception:
        pass
    return "default"


def find_vibescroll_binary() -> Path | None:
    env_bin = os.environ.get("VIBESCROLL_BIN")
    if env_bin and Path(env_bin).is_file():
        return Path(env_bin)

    exe_name = "vibescroll.exe" if os.name == "nt" else "vibescroll"
    candidates = [
        REPO_ROOT / "src-tauri" / "target" / "release" / exe_name,
        REPO_ROOT / "src-tauri" / "target" / "debug" / exe_name,
        REPO_ROOT / exe_name,
    ]
    for c in candidates:
        if c.is_file():
            return c

    which = shutil.which(exe_name)
    if which:
        return Path(which)
    return None


def auto_launch_with_busy(session: str) -> None:
    binary = find_vibescroll_binary()
    if not binary:
        return

    cmd = [str(binary), f"--initial-busy={session}"]
    kwargs: dict = {
        "stdin": subprocess.DEVNULL,
        "stdout": subprocess.DEVNULL,
        "stderr": subprocess.DEVNULL,
        "close_fds": True,
    }
    if os.name == "nt":
        # DETACHED_PROCESS | CREATE_NEW_PROCESS_GROUP | CREATE_NO_WINDOW
        kwargs["creationflags"] = 0x00000008 | 0x00000200 | 0x08000000
    else:
        kwargs["start_new_session"] = True

    try:
        subprocess.Popen(cmd, **kwargs)
    except Exception:
        pass


def main() -> int:
    if len(sys.argv) < 2 or sys.argv[1] not in ("busy", "idle", "show", "hide", "toggle", "next"):
        return 0

    action = sys.argv[1]
    session = sys.argv[2] if len(sys.argv) >= 3 else extract_session_id()
    query = urllib.parse.urlencode({"session": session})
    url = f"http://127.0.0.1:{DEFAULT_PORT}/{action}?{query}"

    req = urllib.request.Request(url, method="POST")
    try:
        with urllib.request.urlopen(req, timeout=TIMEOUT_SECS):
            return 0
    except Exception:
        if action == "busy":
            auto_launch_with_busy(session)
        return 0


if __name__ == "__main__":
    sys.exit(main())
