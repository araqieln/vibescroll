#!/usr/bin/env python3
"""Non-destructive hook installer for Claude Code, Codex, and Antigravity.

Appends VibeScroll busy/idle hook entries without overwriting existing hooks.
"""

from __future__ import annotations

import argparse
import json
import os
import sys
from pathlib import Path

HOOK_SCRIPT = Path(__file__).resolve().parent / "vibescroll-hook.py"
OPENCODE_TEMPLATE = Path(__file__).resolve().parent / "opencode-vibescroll.js"
REPO_ROOT = Path(__file__).resolve().parent.parent
MARKER = "vibescroll-hook.py"


def find_vibescroll_binary() -> Path | None:
    exe_name = "vibescroll.exe" if os.name == "nt" else "vibescroll"
    for cand in (
        REPO_ROOT / "src-tauri" / "target" / "release" / exe_name,
        REPO_ROOT / "src-tauri" / "target" / "debug" / exe_name,
        REPO_ROOT / exe_name,
    ):
        if cand.is_file():
            return cand
    return None


def posix_path(p: Path | str) -> str:
    return str(p).replace("\\", "/")


def python_cmd() -> str:
    if sys.executable:
        return f'"{posix_path(sys.executable)}"'
    return "py -3" if os.name == "nt" else "python3"


def make_cmd(action: str) -> str:
    return f'{python_cmd()} "{posix_path(HOOK_SCRIPT)}" {action}'


def has_vibescroll_entry(entries: list) -> bool:
    for item in entries:
        if not isinstance(item, dict):
            continue
        if isinstance(item.get("command"), str) and MARKER in item["command"]:
            return True
        for sub in item.get("hooks", []):
            if isinstance(sub, dict) and MARKER in str(sub.get("command", "")):
                return True
    return False


def remove_vibescroll_entries(entries: list) -> list:
    kept = []
    for item in entries:
        if not isinstance(item, dict):
            kept.append(item)
            continue
        if MARKER in str(item.get("command", "")):
            continue
        if "hooks" in item and isinstance(item["hooks"], list):
            filtered = [
                sub
                for sub in item["hooks"]
                if not (isinstance(sub, dict) and MARKER in str(sub.get("command", "")))
            ]
            if not filtered:
                continue
            item = {**item, "hooks": filtered}
        kept.append(item)
    return kept


def patch_claude_or_codex(
    path: Path, include_windows_cmd: bool, uninstall: bool, dry_run: bool
) -> None:
    data = {}
    if path.exists():
        data = json.loads(path.read_text(encoding="utf-8"))

    events = {
        "UserPromptSubmit": ("busy", None),
        "PreToolUse": ("busy", ".*"),
        "Stop": ("idle", None),
        "Notification": ("idle", None),
        "SessionEnd": ("idle", None),
    }
    hooks = data.setdefault("hooks", {})
    for event_name, (action, matcher) in events.items():
        entries = hooks.setdefault(event_name, [])
        if not isinstance(entries, list):
            continue
        if uninstall:
            hooks[event_name] = remove_vibescroll_entries(entries)
            if not hooks[event_name]:
                del hooks[event_name]
        else:
            if not has_vibescroll_entry(entries):
                cmd = make_cmd(action)
                hook_obj = {
                    "type": "command",
                    "command": cmd,
                    "timeout": 3,
                }
                if include_windows_cmd:
                    hook_obj["commandWindows"] = cmd
                entry = {"hooks": [hook_obj]}
                if matcher:
                    entry["matcher"] = matcher
                entries.append(entry)

    write_result(path, data, uninstall, dry_run)


def patch_antigravity(path: Path, uninstall: bool, dry_run: bool) -> None:
    data = {}
    if path.exists():
        data = json.loads(path.read_text(encoding="utf-8"))

    if uninstall:
        data.pop("vibescroll", None)
    else:
        data["vibescroll"] = {
            "PreInvocation": [
                {
                    "type": "command",
                    "command": make_cmd("busy"),
                    "timeout": 3,
                }
            ],
            "Stop": [
                {
                    "type": "command",
                    "command": make_cmd("idle"),
                    "timeout": 3,
                }
            ],
        }

    write_result(path, data, uninstall, dry_run)


def write_result(path: Path, data: dict, uninstall: bool, dry_run: bool) -> None:
    rendered = json.dumps(data, indent=2, ensure_ascii=False) + "\n"
    verb = "REMOVE" if uninstall else "INSTALL"
    if dry_run:
        print(f"[DRY-RUN {verb}] {path}")
        print(rendered)
        return

    path.parent.mkdir(parents=True, exist_ok=True)
    tmp_path = path.with_name(f"{path.name}.vibescroll.tmp")
    tmp_path.write_text(rendered, encoding="utf-8")
    os.replace(tmp_path, path)
    print(f"[{verb} OK] {path}")


def patch_opencode(path: Path, uninstall: bool, dry_run: bool) -> None:
    if uninstall:
        if dry_run:
            print(f"[DRY-RUN REMOVE] {path}")
            return
        if path.exists():
            path.unlink()
            print(f"[REMOVE OK] {path}")
        else:
            print(f"[REMOVE OK] {path} (already absent)")
        return

    template = OPENCODE_TEMPLATE.read_text(encoding="utf-8")
    binary = find_vibescroll_binary()
    bin_str = posix_path(binary) if binary else ""
    rendered = template.replace("__VIBESCROLL_BIN__", bin_str)

    if dry_run:
        print(f"[DRY-RUN INSTALL] {path}")
        print(rendered)
        return

    path.parent.mkdir(parents=True, exist_ok=True)
    tmp_path = path.with_name(f"{path.name}.vibescroll.tmp")
    tmp_path.write_text(rendered, encoding="utf-8")
    os.replace(tmp_path, path)
    print(f"[INSTALL OK] {path}")


def resolve_path(target: str, custom_path: str | None) -> Path:
    if custom_path:
        return Path(custom_path).expanduser().resolve()
    if target == "claude":
        claude_dir = os.environ.get("CLAUDE_CONFIG_DIR")
        base = Path(claude_dir) if claude_dir else Path.home() / ".claude"
        return base / "settings.json"
    if target == "codex":
        return Path.home() / ".codex" / "hooks.json"
    if target == "antigravity":
        return Path.cwd() / ".agents" / "hooks.json"
    if target == "opencode":
        oc_dir = os.environ.get("OPENCODE_CONFIG_DIR")
        if oc_dir:
            base = Path(oc_dir)
        else:
            xdg = os.environ.get("XDG_CONFIG_HOME")
            base = (Path(xdg) if xdg else Path.home() / ".config") / "opencode"
        return base / "plugins" / "vibescroll.js"
    raise ValueError(f"Unsupported target: {target}")


def install_one(target: str, custom_path: str | None, uninstall: bool, dry_run: bool) -> None:
    path = resolve_path(target, custom_path)
    if target == "antigravity":
        patch_antigravity(path, uninstall=uninstall, dry_run=dry_run)
    elif target == "opencode":
        patch_opencode(path, uninstall=uninstall, dry_run=dry_run)
    else:
        patch_claude_or_codex(
            path,
            include_windows_cmd=(target == "codex"),
            uninstall=uninstall,
            dry_run=dry_run,
        )


def main() -> int:
    parser = argparse.ArgumentParser(description="Install or remove VibeScroll harness hooks.")
    parser.add_argument(
        "--target",
        required=True,
        choices=["claude", "codex", "antigravity", "opencode", "all"],
        help="Target harness config to update (or 'all' for every detected harness).",
    )
    parser.add_argument("--path", help="Override config file path (single target only).")
    parser.add_argument("--uninstall", action="store_true", help="Remove VibeScroll hooks.")
    parser.add_argument("--dry-run", action="store_true", help="Print result without writing.")
    args = parser.parse_args()

    if args.target == "all":
        targets = []
        for t in ("claude", "codex", "antigravity", "opencode"):
            p = resolve_path(t, None)
            if p.exists() or p.parent.exists():
                targets.append(t)
        if not targets:
            targets = ["claude"]
        for t in targets:
            install_one(t, None, uninstall=args.uninstall, dry_run=args.dry_run)
        return 0

    install_one(args.target, args.path, uninstall=args.uninstall, dry_run=args.dry_run)
    return 0


if __name__ == "__main__":
    sys.exit(main())
