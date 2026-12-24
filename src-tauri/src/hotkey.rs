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

/// Parses human-readable shortcut strings like "Alt+Shift+V", "Ctrl+F9" or a single key like "F9".
/// A single key is taken from every other app while VibeScroll runs; Settings says so next to it.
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
    // Symbols and letters outside A-Z move with the keyboard layout, so Settings saves "label@keycode"
    if let Some((_, code)) = up.split_once('@') {
        return code.parse().ok().filter(|vk| (0x08..=0xFE).contains(vk));
    }
    if let Some(n) = up.strip_prefix("NUMPAD").and_then(|n| n.parse::<u32>().ok()) {
        return (n <= 9).then_some(0x60 + n);
    }
    if let Some(num) = up.strip_prefix('F') {
        if let Ok(n) = num.parse::<u32>() {
            if (1..=24).contains(&n) {
                return Some(0x70 + (n - 1));
            }
        }
    }
    match up {
        "SPACE" => Some(0x20),
        "TAB" => Some(0x09),
        "PAUSE" => Some(0x13),
        "SCROLLLOCK" => Some(0x91),
        "NUMPADMULTIPLY" => Some(0x6A),
        "NUMPADADD" => Some(0x6B),
        "NUMPADSUBTRACT" => Some(0x6D),
        "NUMPADDECIMAL" => Some(0x6E),
        "NUMPADDIVIDE" => Some(0x6F),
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
    use std::sync::atomic::{AtomicBool, AtomicI32, AtomicIsize, AtomicU32, AtomicU64, Ordering};

    const HOTKEY_ID: i32 = 0x5653; // 'VS'
    const WM_HOTKEY: u32 = 0x0312;
    const WM_MOUSEWHEEL: u32 = 0x020A;
    const WH_MOUSE_LL: i32 = 14;
    const WM_APP_REBIND: u32 = 0x8001;
    const WM_APP_WHEEL_HOOK: u32 = 0x8002;
    const WHEEL_NOTCH: i32 = 120;
    const GWL_EXSTYLE: i32 = -20;
    const WS_EX_TOPMOST: isize = 0x0000_0008;

    /// Wheel step: direction, and the point it belongs to when it was turned over the player.
    type WheelStep = (i32, Option<(i32, i32)>);

    #[repr(C)]
    #[derive(Clone, Copy)]
    struct Point {
        x: i32,
        y: i32,
    }

    #[repr(C)]
    struct Rect {
        left: i32,
        top: i32,
        right: i32,
        bottom: i32,
    }

    #[repr(C)]
    struct MsLlHookStruct {
        pt: Point,
        mouse_data: u32,
        flags: u32,
        time: u32,
        dw_extra_info: usize,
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

    type HookProc = unsafe extern "system" fn(i32, usize, isize) -> isize;

    #[link(name = "user32")]
    extern "system" {
        fn RegisterHotKey(hwnd: isize, id: i32, fs_modifiers: u32, vk: u32) -> i32;
        fn UnregisterHotKey(hwnd: isize, id: i32) -> i32;
        fn GetMessageW(lp_msg: *mut Msg, hwnd: isize, min: u32, max: u32) -> i32;
        fn PeekMessageW(lp_msg: *mut Msg, hwnd: isize, min: u32, max: u32, remove: u32) -> i32;
        fn PostThreadMessageW(id_thread: u32, msg: u32, w_param: usize, l_param: isize) -> i32;
        fn SetWindowsHookExW(id_hook: i32, lpfn: HookProc, hmod: isize, dw_thread_id: u32) -> isize;
        fn UnhookWindowsHookEx(hhk: isize) -> i32;
        fn CallNextHookEx(hhk: isize, n_code: i32, w_param: usize, l_param: isize) -> isize;
        fn GetWindowRect(hwnd: isize, lp_rect: *mut Rect) -> i32;
        fn GetWindowLongPtrW(hwnd: isize, index: i32) -> isize;
    }

    #[link(name = "kernel32")]
    extern "system" {
        fn GetCurrentThreadId() -> u32;
        fn GetLastError() -> u32;
        fn GetTickCount64() -> u64;
    }

    struct RebindRequest {
        hotkey: Option<ParsedHotkey>,
        reply: mpsc::Sender<Result<(), String>>,
    }

    static WORKER_TID: AtomicU32 = AtomicU32::new(0);
    static PENDING_REBIND: OnceLock<Mutex<Option<RebindRequest>>> = OnceLock::new();
    static GAME_MODE_ENABLED: AtomicBool = AtomicBool::new(false);
    static OVERLAY_VISIBLE: AtomicBool = AtomicBool::new(false);
    static OVERLAY_HWND: AtomicIsize = AtomicIsize::new(0);
    static LAST_WHEEL_MS: AtomicU64 = AtomicU64::new(0);
    /// Touchpads send many small steps; they add up to one notch.
    static WHEEL_SUM: AtomicI32 = AtomicI32::new(0);
    static WHEEL_TX: OnceLock<Mutex<Option<mpsc::Sender<WheelStep>>>> = OnceLock::new();

    fn pending_slot() -> &'static Mutex<Option<RebindRequest>> {
        PENDING_REBIND.get_or_init(|| Mutex::new(None))
    }

    fn wheel_tx_slot() -> &'static Mutex<Option<mpsc::Sender<WheelStep>>> {
        WHEEL_TX.get_or_init(|| Mutex::new(None))
    }

    fn send_wheel(step: WheelStep) {
        if let Ok(guard) = wheel_tx_slot().try_lock() {
            if let Some(tx) = guard.as_ref() {
                let _ = tx.send(step);
            }
        }
    }

    unsafe extern "system" fn mouse_wheel_proc(n_code: i32, w_param: usize, l_param: isize) -> isize {
        if n_code >= 0
            && w_param == WM_MOUSEWHEEL as usize
            && OVERLAY_VISIBLE.load(Ordering::Relaxed)
            && l_param != 0
        {
            let info = &*(l_param as *const MsLlHookStruct);
            // If cursor is already over VibeScroll, let WebView2 handle wheel natively (avoid double-skip)
            let mut inside_overlay = false;
            let hwnd = OVERLAY_HWND.load(Ordering::Relaxed);
            if hwnd != 0 {
                let mut rc = Rect {
                    left: 0,
                    top: 0,
                    right: 0,
                    bottom: 0,
                };
                if GetWindowRect(hwnd, &mut rc) != 0 {
                    if info.pt.x >= rc.left
                        && info.pt.x <= rc.right
                        && info.pt.y >= rc.top
                        && info.pt.y <= rc.bottom
                    {
                        inside_overlay = true;
                    }
                }
            }
            let delta = ((info.mouse_data >> 16) & 0xFFFF) as i16;
            // Click-through: Windows would scroll the window behind the player instead.
            // A player that is not kept on top may be covered by another window, so it gets nothing.
            if inside_overlay
                && crate::click_through::is_passing()
                && GetWindowLongPtrW(hwnd, GWL_EXSTYLE) & WS_EX_TOPMOST != 0
            {
                let sum = WHEEL_SUM.load(Ordering::Relaxed);
                // Turning back starts over
                let sum = i32::from(delta) + if (sum < 0) == (delta < 0) { sum } else { 0 };
                if sum.abs() >= WHEEL_NOTCH {
                    send_wheel((if sum < 0 { 1 } else { -1 }, Some((info.pt.x, info.pt.y))));
                    WHEEL_SUM.store(0, Ordering::Relaxed);
                } else {
                    WHEEL_SUM.store(sum, Ordering::Relaxed);
                }
                return 1;
            }
            if !inside_overlay && GAME_MODE_ENABLED.load(Ordering::Relaxed) {
                if delta != 0 {
                    let now = GetTickCount64();
                    let prev = LAST_WHEEL_MS.load(Ordering::Relaxed);
                    if now.saturating_sub(prev) >= 210
                        && LAST_WHEEL_MS
                            .compare_exchange(prev, now, Ordering::SeqCst, Ordering::Relaxed)
                            .is_ok()
                    {
                        let dir = if delta < 0 { 1 } else { -1 };
                        send_wheel((dir, None));
                    }
                }
            }
        }
        CallNextHookEx(0, n_code, w_param, l_param)
    }

    pub fn set_overlay_state(visible: bool, hwnd: isize) {
        OVERLAY_VISIBLE.store(visible, Ordering::SeqCst);
        if hwnd != 0 {
            OVERLAY_HWND.store(hwnd, Ordering::SeqCst);
        }
    }

    pub fn set_wheel_modes(game_mode: bool, click_through: bool) {
        GAME_MODE_ENABLED.store(game_mode, Ordering::SeqCst);
        let tid = WORKER_TID.load(Ordering::SeqCst);
        if tid != 0 {
            unsafe {
                PostThreadMessageW(tid, WM_APP_WHEEL_HOOK, usize::from(game_mode || click_through), 0);
            }
        }
    }

    pub fn start_hotkey_service(app: AppHandle, shared: SharedState, initial: &str, game_mode: bool, click_through: bool) {
        let initial_label = initial.to_string();
        let initial_parsed = parse_hotkey(initial).ok().flatten();
        let (ready_tx, ready_rx) = mpsc::channel::<u32>();
        let (wheel_tx, wheel_rx) = mpsc::channel::<WheelStep>();
        *wheel_tx_slot().lock().unwrap_or_else(|e| e.into_inner()) = Some(wheel_tx);
        GAME_MODE_ENABLED.store(game_mode, Ordering::SeqCst);

        // Non-blocking worker dispatching global wheel events to the active overlay panes
        let app_for_wheel = app.clone();
        thread::spawn(move || {
            while let Ok((dir, point)) = wheel_rx.recv() {
                match point {
                    Some((x, y)) => crate::overlay::wheel_at(&app_for_wheel, dir, x, y),
                    None => crate::overlay::global_wheel_async(&app_for_wheel, dir),
                }
            }
        });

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

            let mut mouse_hook: isize = 0;
            if game_mode || click_through {
                mouse_hook = unsafe { SetWindowsHookExW(WH_MOUSE_LL, mouse_wheel_proc, 0, 0) };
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
                } else if msg.message == WM_APP_WHEEL_HOOK {
                    let want = msg.w_param != 0;
                    if want && mouse_hook == 0 {
                        mouse_hook = unsafe { SetWindowsHookExW(WH_MOUSE_LL, mouse_wheel_proc, 0, 0) };
                    } else if !want && mouse_hook != 0 {
                        unsafe {
                            UnhookWindowsHookEx(mouse_hook);
                        }
                        mouse_hook = 0;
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

            if mouse_hook != 0 {
                unsafe {
                    UnhookWindowsHookEx(mouse_hook);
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
    pub fn start_hotkey_service(
        _app: AppHandle,
        _shared: SharedState,
        _initial: &str,
        _game_mode: bool,
        _click_through: bool,
    ) {
    }
    pub fn update_hotkey(raw: &str) -> Result<(), String> {
        let _ = parse_hotkey(raw)?;
        Ok(())
    }
    pub fn set_wheel_modes(_game_mode: bool, _click_through: bool) {}
    pub fn set_overlay_state(_visible: bool, _hwnd: isize) {}
}

pub use imp::{set_wheel_modes, set_overlay_state, start_hotkey_service, update_hotkey};

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn accepts_single_keys_and_combinations() {
        let key = |raw: &str| parse_hotkey(raw).unwrap().map(|h| (h.modifiers & !MOD_NOREPEAT, h.vk));
        assert_eq!(key(""), None);
        assert_eq!(key("F9"), Some((0, 0x78)));
        assert_eq!(key("V"), Some((0, 0x56)));
        assert_eq!(key("Numpad0"), Some((0, 0x60)));
        assert_eq!(key("NumpadAdd"), Some((0, 0x6B)));
        assert_eq!(key("Alt+Shift+V"), Some((MOD_ALT | MOD_SHIFT, 0x56)));
        assert_eq!(key("Ctrl+\u{d6}@192"), Some((MOD_CONTROL, 0xC0)));
        assert!(parse_hotkey("X@999").is_err());
        assert!(parse_hotkey("Shift").is_err());
        assert!(parse_hotkey("Enter").is_err());
        assert!(parse_hotkey("A+B").is_err());
    }
}
