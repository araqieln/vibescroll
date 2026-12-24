//! Lightweight Win32 foreground-window, process-name harness detection,
//! Alt+Tab switcher filtering, and owner-window helpers.

#[derive(Debug, Clone, Copy)]
pub struct WindowRect {
    pub left: i32,
    pub top: i32,
    pub right: i32,
    pub bottom: i32,
}

impl WindowRect {
    pub fn width(&self) -> i32 {
        (self.right - self.left).max(0)
    }
    pub fn height(&self) -> i32 {
        (self.bottom - self.top).max(0)
    }
}

#[cfg(target_os = "windows")]
mod imp {
    use super::WindowRect;

    const GWL_STYLE: i32 = -16;
    const GWL_EXSTYLE: i32 = -20;
    const WS_EX_LAYERED: isize = 0x0008_0000;
    const WS_EX_TRANSPARENT: isize = 0x0000_0020;
    const LWA_ALPHA: u32 = 2;
    const WS_EX_TOOLWINDOW: isize = 0x0000_0080;
    const WS_EX_CLIENTEDGE: isize = 0x0000_0200;
    const WS_EX_WINDOWEDGE: isize = 0x0000_0100;
    const WS_CAPTION: isize = 0x00C0_0000;
    const WS_THICKFRAME: isize = 0x0004_0000;
    const WS_BORDER: isize = 0x0080_0000;
    const WS_DLGFRAME: isize = 0x0040_0000;
    const WS_SYSMENU: isize = 0x0008_0000;
    const WS_MINIMIZEBOX: isize = 0x0002_0000;
    const WS_MAXIMIZEBOX: isize = 0x0001_0000;
    const WS_POPUP: isize = 0x8000_0000u32 as isize;
    const PROCESS_QUERY_LIMITED_INFORMATION: u32 = 0x1000;
    const HWND_TOPMOST: isize = -1;
    const SWP_NOSIZE: u32 = 0x0001;
    const SWP_NOMOVE: u32 = 0x0002;
    const SWP_NOZORDER: u32 = 0x0004;
    const SWP_NOACTIVATE: u32 = 0x0010;
    const SWP_FRAMECHANGED: u32 = 0x0020;
    const QUNS_RUNNING_D3D_FULL_SCREEN: i32 = 3;
    const DWMWA_USE_IMMERSIVE_DARK_MODE: u32 = 20;
    const DWMWA_WINDOW_CORNER_PREFERENCE: u32 = 33;
    const DWMWCP_ROUND: u32 = 2;
    const DWMWA_BORDER_COLOR: u32 = 34;
    const DWMWA_COLOR_NONE: u32 = 0xFFFF_FFFE;
    const GCLP_HBRBACKGROUND: i32 = -10;

    #[repr(C)]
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

    type EnumWindowsProc = unsafe extern "system" fn(isize, isize) -> i32;

    #[link(name = "user32")]
    extern "system" {
        fn GetForegroundWindow() -> isize;
        fn GetWindowThreadProcessId(hwnd: isize, lpdw_process_id: *mut u32) -> u32;
        fn GetWindowRect(hwnd: isize, lp_rect: *mut Rect) -> i32;
        fn GetWindowTextW(hwnd: isize, lp_string: *mut u16, n_max_count: i32) -> i32;
        fn GetClassNameW(hwnd: isize, lp_class_name: *mut u16, n_max_count: i32) -> i32;
        fn GetWindowLongPtrW(hwnd: isize, n_index: i32) -> isize;
        fn EnumWindows(lp_enum_func: EnumWindowsProc, l_param: isize) -> i32;
        fn IsWindow(hwnd: isize) -> i32;
        fn IsIconic(hwnd: isize) -> i32;
        fn IsWindowVisible(hwnd: isize) -> i32;
        fn SetWindowPos(
            hwnd: isize,
            hwnd_insert_after: isize,
            x: i32,
            y: i32,
            cx: i32,
            cy: i32,
            u_flags: u32,
        ) -> i32;
    }

    #[link(name = "shell32")]
    extern "system" {
        fn SHQueryUserNotificationState(pquns: *mut i32) -> i32;
    }

    #[link(name = "dwmapi")]
    extern "system" {
        fn DwmSetWindowAttribute(
            hwnd: isize,
            dw_attribute: u32,
            pv_attribute: *const std::ffi::c_void,
            cb_attribute: u32,
        ) -> i32;
    }

    #[link(name = "gdi32")]
    extern "system" {
        fn GetStockObject(i: i32) -> isize;
    }

    #[link(name = "user32")]
    extern "system" {
        fn GetCursorPos(point: *mut Point) -> i32;
        fn GetAsyncKeyState(key: i32) -> i16;
        fn SetClassLongPtrW(hwnd: isize, n_index: i32, dw_new_long: isize) -> isize;
        fn SetWindowLongPtrW(hwnd: isize, n_index: i32, dw_new_long: isize) -> isize;
        fn SetLayeredWindowAttributes(hwnd: isize, key: u32, alpha: u8, flags: u32) -> i32;
    }

    #[link(name = "kernel32")]
    extern "system" {
        fn OpenProcess(dw_desired_access: u32, b_inherit_handle: i32, dw_process_id: u32) -> isize;
        fn QueryFullProcessImageNameW(
            h_process: isize,
            dw_flags: u32,
            lp_exe_name: *mut u16,
            lpdw_size: *mut u32,
        ) -> i32;
        fn CloseHandle(h_object: isize) -> i32;
    }

    pub fn foreground_window() -> Option<isize> {
        let hwnd = unsafe { GetForegroundWindow() };
        if hwnd == 0 {
            None
        } else {
            Some(hwnd)
        }
    }

    pub fn window_pid(hwnd: isize) -> Option<u32> {
        if hwnd == 0 {
            return None;
        }
        let mut pid: u32 = 0;
        unsafe {
            GetWindowThreadProcessId(hwnd, &mut pid);
        }
        if pid == 0 {
            None
        } else {
            Some(pid)
        }
    }

    pub fn is_own_window(hwnd: isize) -> bool {
        window_pid(hwnd) == Some(std::process::id())
    }

    pub fn is_window_usable(hwnd: isize) -> bool {
        if hwnd == 0 {
            return false;
        }
        unsafe { IsWindow(hwnd) != 0 && IsWindowVisible(hwnd) != 0 && IsIconic(hwnd) == 0 }
    }

    pub fn window_title(hwnd: isize) -> String {
        if hwnd == 0 {
            return String::new();
        }
        let mut buf = [0u16; 256];
        let len = unsafe { GetWindowTextW(hwnd, buf.as_mut_ptr(), buf.len() as i32) };
        if len <= 0 {
            return String::new();
        }
        String::from_utf16_lossy(&buf[..len as usize])
    }

    pub fn window_class_name(hwnd: isize) -> String {
        if hwnd == 0 {
            return String::new();
        }
        let mut buf = [0u16; 128];
        let len = unsafe { GetClassNameW(hwnd, buf.as_mut_ptr(), buf.len() as i32) };
        if len <= 0 {
            return String::new();
        }
        String::from_utf16_lossy(&buf[..len as usize])
    }

    /// Returns true while the user is holding Alt+Tab, Task View, or taskbar flyouts
    /// so VibeScroll ignores transient OS shell overlays and only reacts to actual app switches.
    pub fn is_transient_os_switcher(hwnd: isize) -> bool {
        if hwnd == 0 {
            return true;
        }
        let cls = window_class_name(hwnd);
        if matches!(
            cls.as_str(),
            "XamlExplorerHostIslandWindow"
                | "MultitaskingViewFrame"
                | "TaskSwitcherWnd"
                | "TaskSwitcherOverlayWnd"
                | "ForegroundStaging"
                | "Shell_TrayWnd"
                | "Shell_SecondaryTrayWnd"
                | "NotifyIconOverflowWindow"
                | "TopLevelWindowForOverflowXamlIsland"
        ) {
            return true;
        }
        let title = window_title(hwnd);
        if title == "Task Switching" || title == "Görev Değiştirme" {
            return true;
        }
        false
    }

    pub fn window_process_name(hwnd: isize) -> Option<String> {
        let pid = window_pid(hwnd)?;
        let handle = unsafe { OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, 0, pid) };
        if handle == 0 {
            return None;
        }
        let mut buf = [0u16; 512];
        let mut size = buf.len() as u32;
        let ok = unsafe { QueryFullProcessImageNameW(handle, 0, buf.as_mut_ptr(), &mut size) };
        unsafe {
            CloseHandle(handle);
        }
        if ok == 0 || size == 0 {
            return None;
        }
        let full = String::from_utf16_lossy(&buf[..size as usize]);
        let name = full
            .rsplit(['\\', '/'])
            .next()
            .unwrap_or(&full)
            .to_lowercase();
        Some(name)
    }

    pub fn window_rect(hwnd: isize) -> Option<WindowRect> {
        if !is_window_usable(hwnd) {
            return None;
        }
        let mut r = Rect {
            left: 0,
            top: 0,
            right: 0,
            bottom: 0,
        };
        let ok = unsafe { GetWindowRect(hwnd, &mut r) };
        if ok == 0 {
            None
        } else {
            Some(WindowRect {
                left: r.left,
                top: r.top,
                right: r.right,
                bottom: r.bottom,
            })
        }
    }

    // NOTE: Never use cross-process SetWindowLongPtrW(GWLP_HWNDPARENT, owner_hwnd).
    // On Windows, cross-process window ownership attaches both processes' Win32 input queues,
    // which causes synchronous UI deadlocks (Event 1002 Application Hang) between WebView2 and
    // Electron harnesses like Antigravity/VS Code. Harness scoping is handled safely via
    // foreground polling + suspend/resume without ever mutating cross-process ownership.

    fn is_ignored_shell_process(exe: &str) -> bool {
        matches!(
            exe,
            "explorer.exe"
                | "searchhost.exe"
                | "shellexperiencehost.exe"
                | "startmenuexperiencehost.exe"
                | "applicationframehost.exe"
                | "vibescroll.exe"
        )
    }

    /// A tab titled "Claude" is a web page, not a tool that can call our hooks.
    fn is_browser(exe: &str) -> bool {
        matches!(
            exe,
            "chrome.exe"
                | "msedge.exe"
                | "firefox.exe"
                | "zen.exe"
                | "brave.exe"
                | "opera.exe"
                | "vivaldi.exe"
                | "arc.exe"
                | "helium.exe"
                | "librewolf.exe"
                | "chromium.exe"
        )
    }

    fn is_known_harness_process(exe: &str) -> bool {
        matches!(
            exe,
            "antigravity.exe"
                | "claude.exe"
                | "codex.exe"
                | "opencode.exe"
                | "opencode-desktop.exe"
                | "code.exe"
                | "code - insiders.exe"
                | "cursor.exe"
                | "windsurf.exe"
                | "zed.exe"
                | "windowsterminal.exe"
                | "wezterm-gui.exe"
                | "alacritty.exe"
                | "mintty.exe"
                | "pwsh.exe"
                | "powershell.exe"
                | "cmd.exe"
                | "warp.exe"
                | "hyper.exe"
                | "idea64.exe"
                | "webstorm64.exe"
                | "pycharm64.exe"
                | "rustrover64.exe"
        )
    }

    fn is_candidate_app_window(hwnd: isize) -> bool {
        if !is_window_usable(hwnd) || is_own_window(hwnd) || is_transient_os_switcher(hwnd) {
            return false;
        }
        let ex = unsafe { GetWindowLongPtrW(hwnd, GWL_EXSTYLE) };
        if (ex & WS_EX_TOOLWINDOW) != 0 {
            return false;
        }
        let title = window_title(hwnd);
        if title.trim().is_empty()
            || title == "Program Manager"
            || title == "Windows Input Experience"
        {
            return false;
        }
        match window_rect(hwnd) {
            Some(r) => r.width() >= 300 && r.height() >= 240,
            None => false,
        }
    }

    fn is_harness_window(hwnd: isize) -> bool {
        if let Some(exe) = window_process_name(hwnd) {
            if is_known_harness_process(&exe) {
                return true;
            }
            if is_ignored_shell_process(&exe) || is_browser(&exe) {
                return false;
            }
        }
        let t = window_title(hwnd).to_lowercase();
        [
            "antigravity",
            "claude",
            "codex",
            "visual studio code",
            "cursor",
            "windsurf",
            "opencode",
            "windows terminal",
        ]
        .iter()
        .any(|k| t.contains(k))
    }

    unsafe extern "system" fn enum_cb(hwnd: isize, lparam: isize) -> i32 {
        if is_candidate_app_window(hwnd) && is_harness_window(hwnd) {
            *(lparam as *mut Option<isize>) = Some(hwnd);
            return 0;
        }
        1
    }

    /// The AI tool's window: the one in front, else the topmost one that is open.
    pub fn detect_harness_window() -> Option<isize> {
        let in_front = foreground_window()
            .filter(|h| is_candidate_app_window(*h) && is_harness_window(*h));
        if in_front.is_some() {
            return in_front;
        }
        let mut found: Option<isize> = None;
        unsafe {
            EnumWindows(enum_cb, (&mut found as *mut Option<isize>) as isize);
        }
        found
    }

    /// Reasserts HWND_TOPMOST without activating or stealing focus (keeps borderless games focused).
    pub fn reassert_topmost_noactivate(hwnd: isize) {
        if hwnd == 0 {
            return;
        }
        unsafe {
            SetWindowPos(
                hwnd,
                HWND_TOPMOST,
                0,
                0,
                0,
                0,
                SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE,
            );
        }
    }

    /// Moves/resizes without activating or changing z-order. `rect` is `(x, y, width, height)`.
    /// Detects Direct3D exclusive fullscreen (Windows cannot composite desktop overlays over it).
    pub fn is_exclusive_fullscreen() -> bool {
        let mut state: i32 = 0;
        let hr = unsafe { SHQueryUserNotificationState(&mut state) };
        hr == 0 && state == QUNS_RUNNING_D3D_FULL_SCREEN
    }

    /// Eliminates white Win32 non-client border & host background bleed around frameless overlay.
    /// When `frameless` is true, strips WS_CAPTION/WS_BORDER/WS_THICKFRAME so WindowRect == ClientRect
    /// (zero 7px Win32 non-client margin) while keeping Windows 11 rounded corners and no resize handles.
    /// See-through player and clicks that reach the window behind it. Solid windows are not layered at all.
    pub fn set_window_opacity(hwnd: isize, percent: u8, click_through: bool) {
        unsafe {
            let ex = GetWindowLongPtrW(hwnd, GWL_EXSTYLE);
            // Passing the mouse on is switched by `click_through.rs`, moment by moment
            let mut wanted = ex & !WS_EX_LAYERED;
            if percent < 100 || click_through {
                wanted |= WS_EX_LAYERED;
            }
            if !click_through {
                wanted &= !WS_EX_TRANSPARENT;
            }
            if wanted != ex {
                SetWindowLongPtrW(hwnd, GWL_EXSTYLE, wanted);
            }
            if wanted & WS_EX_LAYERED != 0 {
                SetLayeredWindowAttributes(hwnd, 0, (u32::from(percent) * 255 / 100) as u8, LWA_ALPHA);
            }
        }
    }

    pub fn set_mouse_passing(hwnd: isize, passing: bool) {
        unsafe {
            let ex = GetWindowLongPtrW(hwnd, GWL_EXSTYLE);
            let wanted = if passing { ex | WS_EX_TRANSPARENT } else { ex & !WS_EX_TRANSPARENT };
            if wanted != ex {
                SetWindowLongPtrW(hwnd, GWL_EXSTYLE, wanted);
            }
        }
    }

    /// Cursor position on the screen, and whether a main mouse button is held down.
    pub fn mouse_state() -> ((i32, i32), bool) {
        let mut at = Point { x: 0, y: 0 };
        unsafe {
            GetCursorPos(&mut at);
            ((at.x, at.y), GetAsyncKeyState(1) < 0 || GetAsyncKeyState(2) < 0)
        }
    }

    pub fn apply_borderless_dark_chrome(hwnd: isize, frameless: bool) {
        if hwnd == 0 {
            return;
        }
        unsafe {
            let black_brush = GetStockObject(4);
            if black_brush != 0 {
                SetClassLongPtrW(hwnd, GCLP_HBRBACKGROUND, black_brush);
            }
            if frameless {
                let style = GetWindowLongPtrW(hwnd, GWL_STYLE);
                let stripped = (style
                    & !(WS_CAPTION
                        | WS_THICKFRAME
                        | WS_BORDER
                        | WS_DLGFRAME
                        | WS_SYSMENU
                        | WS_MINIMIZEBOX
                        | WS_MAXIMIZEBOX))
                    | WS_POPUP;
                if stripped != style {
                    SetWindowLongPtrW(hwnd, GWL_STYLE, stripped);
                }
                let ex = GetWindowLongPtrW(hwnd, GWL_EXSTYLE);
                let ex_stripped = ex & !(WS_EX_CLIENTEDGE | WS_EX_WINDOWEDGE);
                if ex_stripped != ex {
                    SetWindowLongPtrW(hwnd, GWL_EXSTYLE, ex_stripped);
                }
                SetWindowPos(
                    hwnd,
                    0,
                    0,
                    0,
                    0,
                    0,
                    SWP_NOMOVE | SWP_NOSIZE | SWP_NOZORDER | SWP_NOACTIVATE | SWP_FRAMECHANGED,
                );
            }
            let dark: u32 = 1;
            DwmSetWindowAttribute(
                hwnd,
                DWMWA_USE_IMMERSIVE_DARK_MODE,
                (&dark as *const u32) as *const std::ffi::c_void,
                std::mem::size_of::<u32>() as u32,
            );
            let corner: u32 = DWMWCP_ROUND;
            DwmSetWindowAttribute(
                hwnd,
                DWMWA_WINDOW_CORNER_PREFERENCE,
                (&corner as *const u32) as *const std::ffi::c_void,
                std::mem::size_of::<u32>() as u32,
            );
            let no_border: u32 = DWMWA_COLOR_NONE;
            DwmSetWindowAttribute(
                hwnd,
                DWMWA_BORDER_COLOR,
                (&no_border as *const u32) as *const std::ffi::c_void,
                std::mem::size_of::<u32>() as u32,
            );
        }
    }
}

#[cfg(not(target_os = "windows"))]
mod imp {
    use super::WindowRect;

    pub fn foreground_window() -> Option<isize> {
        None
    }
    pub fn is_own_window(_hwnd: isize) -> bool {
        false
    }
    pub fn is_window_usable(_hwnd: isize) -> bool {
        false
    }
    pub fn is_transient_os_switcher(_hwnd: isize) -> bool {
        false
    }
    pub fn window_title(_hwnd: isize) -> String {
        String::new()
    }
    pub fn window_process_name(_hwnd: isize) -> Option<String> {
        None
    }
    pub fn window_rect(_hwnd: isize) -> Option<WindowRect> {
        None
    }
    pub fn detect_harness_window() -> Option<isize> {
        None
    }
    pub fn reassert_topmost_noactivate(_hwnd: isize) {}
    pub fn is_exclusive_fullscreen() -> bool {
        false
    }
    pub fn apply_borderless_dark_chrome(_hwnd: isize, _frameless: bool) {}
}

pub use imp::{
    apply_borderless_dark_chrome, detect_harness_window, foreground_window,
    is_exclusive_fullscreen, is_own_window, is_transient_os_switcher, is_window_usable,
    reassert_topmost_noactivate, window_process_name, window_rect,
};
#[cfg(target_os = "windows")]
pub use imp::{mouse_state, set_mouse_passing, set_window_opacity};
