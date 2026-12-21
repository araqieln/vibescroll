//! Global Boss-Key (hide / restore overlay) via Win32 RegisterHotKey on a dedicated OS thread.
//! Uses RegisterHotKey (not WH_KEYBOARD_LL) so it works inside games and never flags anti-cheat,
//! and runs off the Tauri main thread so it can never deadlock with op_lock or WebView2 COM STA.

use crate::state::SharedState;
use std::sync::{mpsc, Mutex, OnceLock};
use std::thread;
use std::time::{Duration, Instant};
use tauri::AppHandle;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct ParsedHotkey {
    pub modifiers: u32,
    pub vk: u32,
}

const MOD_ALT: u32 = 0x0001;
const MOD_CONTROL: u32 = 0x0002;
const MOD_SHIFT: u32 = 0x0004;
const MOD_WIN: u32 = 0x0008;
const MOD_NOREPEAT: u32 = 0x4000;

/// Parses human-readable shortcut strings like "Alt+Shift+V", "Ctrl+Alt+S", "Ctrl+F9".
/// Requires at least one modifier key so normal typing/gaming keys cannot be hijacked.
pub fn parse_hotkey(raw: &str) -> Result<Option<ParsedHotkey>, String> {
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        return Ok(None);
    }

    let mut mods: u32 = 0;
    let mut vk: Option<u32> = None;

    for part in trimmed.split('+').map(|s| s.trim()).filter(|s| !s.is_empty()) {
        let up = part.to_uppercase();
        match up.as_str() {
            "ALT" => mods |= MOD_ALT,
            "CTRL" | "CONTROL" => mods |= MOD_CONTROL,
            "SHIFT" => mods |= MOD_SHIFT,
            "WIN" | "SUPER" | "META" => mods |= MOD_WIN,
            _ => {
                if vk.is_some() {
                    return Err(format!("Multiple keys in shortcut: {raw}"));
                }
                vk = Some(parse_vk(&up).ok_or_else(|| format!("Unsupported key: {part}"))?);
            }
        }
    }

    if mods == 0 {
        return Err("Shortcut must include Ctrl, Alt, or Shift".to_string());
    }
    let key = vk.ok_or_else(|| "Shortcut is missing a key".to_string())?;

    Ok(Some(ParsedHotkey {
        modifiers: mods | MOD_NOREPEAT,
        vk: key,
    }))
}

fn parse_vk(up: &str) -> Option<u32> {
    if up.len() == 1 {
        let b = up.as_bytes()[0];
        if b.is_ascii_uppercase() || b.is_ascii_digit() {
            return Some(b as u32);
        }
    }
    if let Some(num) = up.strip_prefix('F') {
        if let Ok(n) = num.parse::<u32>() {
            if (1..=12).contains(&n) {
                return Some(0x70 + (n - 1));
            }
        }
    }
    match up {
        "SPACE" => Some(0x20),
        "TAB" => Some(0x09),
        "INSERT" | "INS" => Some(0x2D),
        "DELETE" | "DEL" => Some(0x2E),
        "HOME" => Some(0x24),
        "END" => Some(0x23),
        "PAGEUP" | "PGUP" => Some(0x21),
        "PAGEDOWN" | "PGDN" => Some(0x22),
        "UP" | "ARROWUP" => Some(0x26),
        "DOWN" | "ARROWDOWN" => Some(0x28),
        "LEFT" | "ARROWLEFT" => Some(0x25),
        "RIGHT" | "ARROWRIGHT" => Some(0x27),
        "BACKQUOTE" | "`" | "~" => Some(0xC0),
        "MINUS" | "-" => Some(0xBD),
        "EQUAL" | "=" => Some(0xBB),
        "BRACKETLEFT" | "[" => Some(0xDB),
        "BRACKETRIGHT" | "]" => Some(0xDD),
        "SEMICOLON" | ";" => Some(0xBA),
        "QUOTE" | "'" => Some(0xDE),
        "COMMA" | "," => Some(0xBC),
        "PERIOD" | "." => Some(0xBE),
        "SLASH" | "/" => Some(0xBF),
        "BACKSLASH" | "\\" => Some(0xDC),
        _ => None,
    }
}

#[cfg(target_os = "windows")]
mod imp {
    use super::*;
    use std::sync::atomic::{AtomicU32, Ordering};

    const HOTKEY_ID: i32 = 0x5653; // 'VS'
    const WM_HOTKEY: u32 = 0x0312;
    const WM_APP_REBIND: u32 = 0x8001;

    #[repr(C)]
    struct Point {
        x: i32,
        y: i32,
    }

    #[repr(C)]
    struct Msg {
        hwnd: isize,
        message: u32,
        w_param: usize,
        l_param: isize,
        time: u32,
        pt: Point,
        l_private: u32,
    }

    #[link(name = "user32")]
    extern "system" {
        fn RegisterHotKey(hwnd: isize, id: i32, fs_modifiers: u32, vk: u32) -> i32;
        fn UnregisterHotKey(hwnd: isize, id: i32) -> i32;
        fn GetMessageW(lp_msg: *mut Msg, hwnd: isize, min: u32, max: u32) -> i32;
        fn PeekMessageW(lp_msg: *mut Msg, hwnd: isize, min: u32, max: u32, remove: u32) -> i32;
        fn PostThreadMessageW(id_thread: u32, msg: u32, w_param: usize, l_param: isize) -> i32;
    }

    #[link(name = "kernel32")]
    extern "system" {
        fn GetCurrentThreadId() -> u32;
        fn GetLastError() -> u32;
    }

    struct RebindRequest {
        hotkey: Option<ParsedHotkey>,
        reply: mpsc::Sender<Result<(), String>>,
    }

    static WORKER_TID: AtomicU32 = AtomicU32::new(0);
    static PENDING_REBIND: OnceLock<Mutex<Option<RebindRequest>>> = OnceLock::new();

    fn pending_slot() -> &'static Mutex<Option<RebindRequest>> {
        PENDING_REBIND.get_or_init(|| Mutex::new(None))
    }

    pub fn start_hotkey_service(app: AppHandle, shared: SharedState, initial: &str) {
        let initial_label = initial.to_string();
        let initial_parsed = parse_hotkey(initial).ok().flatten();
        let (ready_tx, ready_rx) = mpsc::channel::<u32>();

        thread::spawn(move || {
            let tid = unsafe { GetCurrentThreadId() };
            // Force Windows to create the thread's message queue before signaling ready
            let mut msg = Msg {
                hwnd: 0,
                message: 0,
                w_param: 0,
                l_param: 0,
                time: 0,
                pt: Point { x: 0, y: 0 },
                l_private: 0,
            };
            unsafe {
                PeekMessageW(&mut msg, 0, 0, 0, 0);
            }

            let mut current: Option<ParsedHotkey> = None;
            if let Some(hk) = initial_parsed {
                let ok = unsafe { RegisterHotKey(0, HOTKEY_ID, hk.modifiers, hk.vk) };
                if ok != 0 {
                    current = Some(hk);
                } else {
                    eprintln!("[vibescroll] initial hotkey '{initial_label}' already in use");
                }
            }

            WORKER_TID.store(tid, Ordering::SeqCst);
            let _ = ready_tx.send(tid);

            let mut last_fire = Instant::now() - Duration::from_secs(1);

            loop {
                let ret = unsafe { GetMessageW(&mut msg, 0, 0, 0) };
                if ret <= 0 {
                    break;
                }
                if msg.message == WM_HOTKEY && msg.w_param == HOTKEY_ID as usize {
                    let now = Instant::now();
                    if now.duration_since(last_fire) >= Duration::from_millis(250) {
                        last_fire = now;
                        let app_clone = app.clone();
                        let shared_clone = shared.clone();
                        thread::spawn(move || {
                            shared_clone.toggle_boss_hide(&app_clone);
                        });
                    }
                } else if msg.message == WM_APP_REBIND {
                    let req = pending_slot()
                        .lock()
                        .unwrap_or_else(|e| e.into_inner())
                        .take();
                    if let Some(req) = req {
                        let prev = current;
                        if prev.is_some() {
                            unsafe {
                                UnregisterHotKey(0, HOTKEY_ID);
                            }
                            current = None;
                        }
                        let res = match req.hotkey {
                            None => Ok(()),
                            Some(hk) => {
                                let ok = unsafe { RegisterHotKey(0, HOTKEY_ID, hk.modifiers, hk.vk) };
                                if ok != 0 {
                                    current = Some(hk);
                                    Ok(())
                                } else {
                                    let err_code = unsafe { GetLastError() };
                                    // Restore previous binding on conflict
                                    if let Some(old) = prev {
                                        if unsafe {
                                            RegisterHotKey(0, HOTKEY_ID, old.modifiers, old.vk)
                                        } != 0
                                        {
                                            current = Some(old);
                                        }
                                    }
                                    Err(if err_code == 1409 {
                                        "Shortcut is already used by another app".to_string()
                                    } else {
                                        format!("Failed to register shortcut (code {err_code})")
                                    })
                                }
                            }
                        };
                        let _ = req.reply.send(res);
                    }
                }
            }

            if current.is_some() {
                unsafe {
                    UnregisterHotKey(0, HOTKEY_ID);
                }
            }
        });

        let _ = ready_rx.recv_timeout(Duration::from_secs(2));
    }

    pub fn update_hotkey(raw: &str) -> Result<(), String> {
        let parsed = parse_hotkey(raw)?;
        let tid = WORKER_TID.load(Ordering::SeqCst);
        if tid == 0 {
            return Ok(());
        }
        let (tx, rx) = mpsc::channel();
        {
            let mut slot = pending_slot().lock().unwrap_or_else(|e| e.into_inner());
            *slot = Some(RebindRequest {
                hotkey: parsed,
                reply: tx,
            });
        }
        unsafe {
            PostThreadMessageW(tid, WM_APP_REBIND, 0, 0);
        }
        rx.recv_timeout(Duration::from_secs(2))
            .map_err(|_| "Hotkey service timed out".to_string())?
    }
}

#[cfg(not(target_os = "windows"))]
mod imp {
    use super::*;
    pub fn start_hotkey_service(_app: AppHandle, _shared: SharedState, _initial: &str) {}
    pub fn update_hotkey(raw: &str) -> Result<(), String> {
        let _ = parse_hotkey(raw)?;
        Ok(())
    }
}

pub use imp::{start_hotkey_service, update_hotkey};
