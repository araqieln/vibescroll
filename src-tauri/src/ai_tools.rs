//! Connects AI coding tools to VibeScroll without Python: the exe is its own hook client
//! (`--hook busy|idle`) and edits the tools' settings files (`--ai-connect`, `--ai-disconnect`).
//! Everything here runs before Tauri starts, so a hook call stays a few milliseconds long.

use serde::Serialize;
use serde_json::{json, Map, Value};
use std::fs;
use std::io::{Read, Write};
use std::net::{SocketAddr, TcpStream};
use std::path::{Path, PathBuf};
use std::time::Duration;

const APP_ID: &str = "dev.vibescroll.app";
const OPENCODE_PLUGIN: &str = include_str!("../../hooks/opencode-vibescroll.js");
/// Entries written by hooks/install-hooks.py before the exe could do this itself.
const PYTHON_MARKER: &str = "vibescroll-hook.py";
const CLIENT_TIMEOUT: Duration = Duration::from_millis(250);

#[derive(Clone, Copy, PartialEq, Debug)]
pub enum Tool {
    Claude,
    Codex,
    OpenCode,
    Antigravity,
}

const TOOLS: [Tool; 4] = [Tool::Claude, Tool::Codex, Tool::OpenCode, Tool::Antigravity];

#[derive(Serialize)]
pub struct ToolStatus {
    id: &'static str,
    name: &'static str,
    installed: bool,
    connected: bool,
}

fn env_dir(key: &str) -> Option<PathBuf> {
    std::env::var_os(key)
        .filter(|v| !v.is_empty())
        .map(PathBuf::from)
}

fn home() -> PathBuf {
    env_dir("USERPROFILE")
        .or_else(|| env_dir("HOME"))
        .unwrap_or_default()
}

impl Tool {
    pub fn from_id(id: &str) -> Option<Self> {
        TOOLS.into_iter().find(|t| t.id() == id)
    }

    fn id(self) -> &'static str {
        match self {
            Tool::Claude => "claude",
            Tool::Codex => "codex",
            Tool::OpenCode => "opencode",
            Tool::Antigravity => "antigravity",
        }
    }

    fn name(self) -> &'static str {
        match self {
            Tool::Claude => "Claude Code",
            Tool::Codex => "Codex",
            Tool::OpenCode => "OpenCode",
            Tool::Antigravity => "Antigravity",
        }
    }

    /// The folder that exists once the tool has been used on this machine.
    fn home_dir(self) -> PathBuf {
        match self {
            Tool::Claude => env_dir("CLAUDE_CONFIG_DIR").unwrap_or_else(|| home().join(".claude")),
            Tool::Codex => env_dir("CODEX_HOME").unwrap_or_else(|| home().join(".codex")),
            Tool::OpenCode => env_dir("OPENCODE_CONFIG_DIR").unwrap_or_else(|| {
                env_dir("XDG_CONFIG_HOME")
                    .unwrap_or_else(|| home().join(".config"))
                    .join("opencode")
            }),
            Tool::Antigravity => home().join(".gemini"),
        }
    }

    fn file(self) -> PathBuf {
        let dir = self.home_dir();
        match self {
            Tool::Claude => dir.join("settings.json"),
            Tool::Codex => dir.join("hooks.json"),
            Tool::OpenCode => dir.join("plugins").join("vibescroll.js"),
            Tool::Antigravity => dir.join("config").join("hooks.json"),
        }
    }

    fn installed(self) -> bool {
        match self {
            // ~/.gemini alone may belong to other Google tools
            Tool::Antigravity => {
                let dir = self.home_dir();
                dir.join("antigravity").is_dir() || dir.join("antigravity-cli").is_dir()
            }
            _ => self.home_dir().is_dir(),
        }
    }

    fn connected(self, exe: &str) -> bool {
        fs::read_to_string(self.file())
            .is_ok_and(|text| text.contains(exe) || text.contains(PYTHON_MARKER))
    }

    pub fn connect(self) -> Result<(), String> {
        let exe = exe_path()?;
        let path = self.file();
        match self {
            Tool::OpenCode => write_file(&path, &OPENCODE_PLUGIN.replace("__VIBESCROLL_BIN__", &exe)),
            _ => edit_json(&path, |root| {
                remove_from(self, root);
                add_to(self, root, &exe)
            }),
        }
    }

    pub fn disconnect(self) -> Result<(), String> {
        let path = self.file();
        if !path.exists() {
            return Ok(());
        }
        match self {
            Tool::OpenCode => fs::remove_file(&path).map_err(|e| file_error(&path, e)),
            _ => {
                let text = fs::read_to_string(&path).map_err(|e| file_error(&path, e))?;
                if !text.to_ascii_lowercase().contains("vibescroll") {
                    return Ok(());
                }
                edit_json(&path, |root| {
                    remove_from(self, root);
                    Ok(())
                })?;
                let _ = fs::remove_file(sibling(&path, "vibescroll.bak"));
                Ok(())
            }
        }
    }
}

pub fn status() -> Vec<ToolStatus> {
    let exe = exe_path().unwrap_or_default();
    TOOLS
        .into_iter()
        .map(|t| ToolStatus {
            id: t.id(),
            name: t.name(),
            installed: t.installed(),
            connected: t.connected(&exe),
        })
        .collect()
}

// ---------------------------------------------------------------- settings files

/// Forward slashes: the command is read by JSON, bash and PowerShell alike.
fn exe_path() -> Result<String, String> {
    std::env::current_exe()
        .map(|p| p.to_string_lossy().replace('\\', "/"))
        .map_err(|e| e.to_string())
}

fn is_ours(hook: &Value) -> bool {
    hook.get("command").and_then(Value::as_str).is_some_and(|c| {
        c.contains(PYTHON_MARKER) || (c.to_ascii_lowercase().contains("vibescroll") && c.contains(" --hook "))
    })
}

fn remove_from(tool: Tool, root: &mut Map<String, Value>) {
    if tool == Tool::Antigravity {
        root.shift_remove("vibescroll");
        return;
    }
    let Some(events) = root.get_mut("hooks").and_then(Value::as_object_mut) else {
        return;
    };
    let mut emptied = Vec::new();
    for (event, entries) in events.iter_mut() {
        let Some(list) = entries.as_array_mut() else { continue };
        let before = list.len();
        list.retain_mut(|entry| {
            let Some(hooks) = entry.get_mut("hooks").and_then(Value::as_array_mut) else {
                return !is_ours(entry);
            };
            let had = hooks.len();
            hooks.retain(|h| !is_ours(h));
            // Drop the wrapper only when our hook was the last thing in it
            had == hooks.len() || !hooks.is_empty()
        });
        if list.is_empty() && before > 0 {
            emptied.push(event.clone());
        }
    }
    for event in emptied {
        events.shift_remove(&event);
    }
    if events.is_empty() {
        root.shift_remove("hooks");
    }
}

fn add_to(tool: Tool, root: &mut Map<String, Value>, exe: &str) -> Result<(), String> {
    let hook = |action: &str| {
        let command = format!("\"{exe}\" --hook {action}");
        let mut h = json!({ "type": "command", "command": command, "timeout": 3 });
        if tool == Tool::Codex {
            h["commandWindows"] = json!(command);
        }
        h
    };
    if tool == Tool::Antigravity {
        root.insert(
            "vibescroll".into(),
            json!({ "PreInvocation": [hook("busy")], "Stop": [hook("idle")] }),
        );
        return Ok(());
    }
    let events = root
        .entry("hooks")
        .or_insert_with(|| json!({}))
        .as_object_mut()
        .ok_or("\"hooks\" is not an object")?;
    for (event, action, matcher) in [
        ("UserPromptSubmit", "busy", None),
        ("PreToolUse", "busy", Some(".*")),
        ("Stop", "idle", None),
        ("Notification", "idle", None),
        ("SessionEnd", "idle", None),
    ] {
        let mut entry = json!({ "hooks": [hook(action)] });
        if let Some(m) = matcher {
            entry["matcher"] = json!(m);
        }
        events
            .entry(event)
            .or_insert_with(|| json!([]))
            .as_array_mut()
            .ok_or_else(|| format!("\"{event}\" is not a list"))?
            .push(entry);
    }
    Ok(())
}

/// Changes a settings file that belongs to another program: unreadable files stay untouched,
/// key order is kept, and the previous version is saved next to it.
fn edit_json(
    path: &Path,
    change: impl FnOnce(&mut Map<String, Value>) -> Result<(), String>,
) -> Result<(), String> {
    let old = match fs::read_to_string(path) {
        Ok(text) => Some(text),
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => None,
        Err(e) => return Err(file_error(path, e)),
    };
    let text = old.as_deref().unwrap_or("").trim_start_matches('\u{feff}');
    let mut value: Value = if text.trim().is_empty() {
        json!({})
    } else {
        serde_json::from_str(text).map_err(|e| file_error(path, e))?
    };
    let root = value
        .as_object_mut()
        .ok_or_else(|| file_error(path, "not a JSON object"))?;
    change(root).map_err(|e| file_error(path, e))?;
    if let Some(old) = &old {
        let backup = sibling(path, "vibescroll.bak");
        fs::write(&backup, old).map_err(|e| file_error(&backup, e))?;
    }
    let mut out = serde_json::to_string_pretty(&value).map_err(|e| e.to_string())?;
    out.push('\n');
    write_file(path, &out)
}

/// Writes through symlinks (dotfile setups) and never leaves a half-written file behind.
fn write_file(path: &Path, text: &str) -> Result<(), String> {
    if let Some(dir) = path.parent() {
        fs::create_dir_all(dir).map_err(|e| file_error(dir, e))?;
    }
    let real = fs::canonicalize(path).unwrap_or_else(|_| path.to_path_buf());
    let tmp = sibling(&real, "vibescroll.tmp");
    fs::write(&tmp, text)
        .and_then(|_| fs::rename(&tmp, &real))
        .map_err(|e| file_error(path, e))
}

fn sibling(path: &Path, suffix: &str) -> PathBuf {
    let name = path.file_name().unwrap_or_default().to_string_lossy();
    path.with_file_name(format!("{name}.{suffix}"))
}

fn file_error(path: &Path, e: impl std::fmt::Display) -> String {
    format!("{}: {e}", path.display())
}

// ---------------------------------------------------------------- command line

/// Handles the commands that need no window. Returns the exit code, or `None` to start the app.
pub fn run_cli(args: &[String]) -> Option<i32> {
    match args.get(1).map(String::as_str)? {
        "--hook" => {
            hook_client(args.get(2).map(String::as_str), args.get(3).cloned());
            // A hook must never fail the tool that called it
            Some(0)
        }
        // For the installer: 10 = at least one tool is here and not connected yet
        "--ai-detect" => Some(if status().iter().any(|t| t.installed && !t.connected) { 10 } else { 0 }),
        "--ai-connect" => {
            let mut failed = enable_ai_mode().is_err();
            for tool in TOOLS.into_iter().filter(|t| t.installed()) {
                failed |= tool.connect().is_err();
            }
            Some(i32::from(failed))
        }
        "--ai-disconnect" => {
            let failed = TOOLS.into_iter().filter(|t| t.disconnect().is_err()).count();
            Some(i32::from(failed > 0))
        }
        _ => None,
    }
}

fn config_file() -> Option<PathBuf> {
    env_dir("APPDATA").map(|d| d.join(APP_ID).join("config.json"))
}

fn enable_ai_mode() -> Result<(), String> {
    let path = config_file().ok_or("APPDATA is not set")?;
    edit_json(&path, |root| {
        root.entry("schema_version").or_insert(json!(2));
        root.insert("mode".into(), json!("ai-coding"));
        Ok(())
    })
}

fn hook_client(action: Option<&str>, session: Option<String>) {
    let Some(action @ ("busy" | "idle")) = action else { return };
    let cfg: Value = config_file()
        .and_then(|p| fs::read_to_string(p).ok())
        .and_then(|t| serde_json::from_str(&t).ok())
        .unwrap_or_default();
    if cfg["mode"] != "ai-coding" {
        return;
    }
    let port = std::env::var("VIBESCROLL_PORT")
        .ok()
        .and_then(|p| p.parse().ok())
        .or_else(|| cfg["port"].as_u64().and_then(|p| u16::try_from(p).ok()))
        .unwrap_or(47821);
    let session = session.or_else(session_from_stdin).unwrap_or_else(|| "default".into());
    if post(port, action, &session).is_err() && action == "busy" {
        launch(&session);
    }
}

/// The tools pipe a JSON event into the hook. Waits briefly in case the pipe is never closed.
fn session_from_stdin() -> Option<String> {
    let (tx, rx) = std::sync::mpsc::channel();
    std::thread::spawn(move || {
        let mut raw = Vec::new();
        let _ = std::io::stdin().read_to_end(&mut raw);
        let _ = tx.send(raw);
    });
    let raw = rx.recv_timeout(CLIENT_TIMEOUT).ok()?;
    let event: Value = serde_json::from_slice(&raw).ok()?;
    ["session_id", "sessionId", "conversation_id", "conversationId"]
        .iter()
        .find_map(|k| event[*k].as_str())
        .map(clean_session)
        .filter(|s| !s.is_empty())
}

/// Session ids end up in a URL and on a command line, so only plain characters pass.
fn clean_session(raw: &str) -> String {
    raw.chars()
        .filter(|c| c.is_ascii_alphanumeric() || matches!(c, '-' | '_' | '.'))
        .take(48)
        .collect()
}

fn post(port: u16, action: &str, session: &str) -> std::io::Result<()> {
    let mut stream = TcpStream::connect_timeout(&SocketAddr::from(([127, 0, 0, 1], port)), CLIENT_TIMEOUT)?;
    stream.set_read_timeout(Some(CLIENT_TIMEOUT))?;
    write!(
        stream,
        "POST /{action}?session={} HTTP/1.1\r\nHost: 127.0.0.1:{port}\r\nContent-Length: 0\r\nConnection: close\r\n\r\n",
        clean_session(session)
    )?;
    // The request is delivered; a slow answer is no reason to start a second copy
    let _ = stream.read(&mut [0u8; 64]);
    Ok(())
}

fn launch(session: &str) {
    if config_file().is_some_and(|p| p.with_file_name("quit.flag").exists()) {
        return;
    }
    let Ok(exe) = std::env::current_exe() else { return };
    keep_pipes_private();
    let mut cmd = std::process::Command::new(exe);
    cmd.arg(format!("--initial-busy={}", clean_session(session)))
        .stdin(std::process::Stdio::null())
        .stdout(std::process::Stdio::null())
        .stderr(std::process::Stdio::null());
    #[cfg(target_os = "windows")]
    {
        use std::os::windows::process::CommandExt;
        const DETACHED_PROCESS: u32 = 0x0000_0008;
        const CREATE_NEW_PROCESS_GROUP: u32 = 0x0000_0200;
        cmd.creation_flags(DETACHED_PROCESS | CREATE_NEW_PROCESS_GROUP);
    }
    let _ = cmd.spawn();
}

/// The player outlives this process. If it inherited our pipes, the AI tool would wait for it forever.
fn keep_pipes_private() {
    #[cfg(target_os = "windows")]
    unsafe {
        #[link(name = "kernel32")]
        extern "system" {
            fn GetStdHandle(id: u32) -> isize;
            fn SetHandleInformation(handle: isize, mask: u32, flags: u32) -> i32;
        }
        const HANDLE_FLAG_INHERIT: u32 = 1;
        for id in [-10i32, -11, -12] {
            SetHandleInformation(GetStdHandle(id as u32), HANDLE_FLAG_INHERIT, 0);
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const EXE: &str = "C:/Apps/VibeScroll/vibescroll.exe";

    fn root(v: Value) -> Map<String, Value> {
        v.as_object().unwrap().clone()
    }

    #[test]
    fn connecting_and_disconnecting_leaves_other_settings_as_they_were() {
        for tool in [Tool::Claude, Tool::Codex, Tool::Antigravity] {
            let before = root(json!({
                "model": "opus",
                "hooks": {
                    "Stop": [{ "hooks": [{ "type": "command", "command": "python my-hook.py" }] }],
                    "Custom": []
                },
                "a": 1
            }));
            let mut now = before.clone();
            add_to(tool, &mut now, EXE).unwrap();
            assert_ne!(now, before);
            assert!(serde_json::to_string(&now).unwrap().contains("my-hook.py"));
            remove_from(tool, &mut now);
            assert_eq!(
                serde_json::to_string(&now).unwrap(),
                serde_json::to_string(&before).unwrap(),
                "{tool:?}"
            );
        }
    }

    #[test]
    fn replaces_the_old_python_hook_but_keeps_its_neighbours() {
        let mut now = root(json!({ "hooks": { "Stop": [{ "hooks": [
            { "type": "command", "command": "\"py\" \"A:/vibescroll/hooks/vibescroll-hook.py\" idle" },
            { "type": "command", "command": "echo vibescroll is great" }
        ] }] } }));
        remove_from(Tool::Claude, &mut now);
        assert_eq!(now["hooks"]["Stop"][0]["hooks"].as_array().unwrap().len(), 1);
        add_to(Tool::Claude, &mut now, EXE).unwrap();
        assert_eq!(now["hooks"]["Stop"].as_array().unwrap().len(), 2);
    }

    #[test]
    fn session_ids_cannot_carry_extra_arguments() {
        assert_eq!(clean_session("ab-1\" --x\r\nHost: y"), "ab-1--xHosty");
    }
}
