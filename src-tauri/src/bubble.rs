//! Floating mascot bubble shown while the player is minimized (click = restore, drag = move).
//! Drawn as a native layered window instead of a WebView, so it costs almost no memory.

#[cfg(target_os = "windows")]
use tauri::AppHandle;

/// Bubble rectangle in physical screen pixels (always square).
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct BubbleRect {
    pub x: i32,
    pub y: i32,
    pub size: i32,
}

/// Logical diameter.
pub const DIAMETER: f64 = 68.0;
/// The bubble stays a little see-through until the mouse is on it.
pub const IDLE_OPACITY: f32 = 0.65;

/// Renders the bubble as premultiplied BGRA (`size * size * 4` bytes).
/// `logo` is straight RGBA, `logo_side` pixels wide and high.
fn render(size: i32, accent: [u8; 3], unread: bool, logo: &[u8], logo_side: usize) -> Vec<u8> {
    let n = size.max(1) as usize;
    let s = n as f32;
    let center = s / 2.0;
    let radius = center - 1.0;
    let ring = (s * 0.05).max(2.0);
    let (dot_c, dot_r) = ((s * 0.82, s * 0.18), s * 0.13);
    let logo_box = s * 0.84;
    let logo_start = (s - logo_box) / 2.0;
    let step = logo_side as f32 / logo_box;

    // Average of the logo pixels covered by one bubble pixel, as premultiplied RGBA in 0..=1
    let sample = |px: f32, py: f32| -> [f32; 4] {
        let (lx, ly) = ((px - logo_start) * step, (py - logo_start) * step);
        let mut sum = [0.0f32; 4];
        let mut count = 0.0f32;
        let k = step.ceil().max(1.0) as i32;
        for oy in 0..k {
            for ox in 0..k {
                count += 1.0;
                let (ix, iy) = (lx.floor() as i32 + ox, ly.floor() as i32 + oy);
                if ix < 0 || iy < 0 || ix >= logo_side as i32 || iy >= logo_side as i32 {
                    continue;
                }
                let i = (iy as usize * logo_side + ix as usize) * 4;
                let a = f32::from(logo[i + 3]) / 255.0;
                for c in 0..3 {
                    sum[c] += f32::from(logo[i + c]) / 255.0 * a;
                }
                sum[3] += a;
            }
        }
        sum.map(|v| v / count)
    };

    let mut out = vec![0u8; n * n * 4];
    for y in 0..n {
        for x in 0..n {
            let (px, py) = (x as f32 + 0.5, y as f32 + 0.5);
            let d = ((px - center).powi(2) + (py - center).powi(2)).sqrt();
            let inside = (radius - d + 0.5).clamp(0.0, 1.0);
            let inner = (radius - ring - d + 0.5).clamp(0.0, 1.0);

            // Accent ring, dark plate, mascot
            let l = sample(x as f32, y as f32);
            let plate = [0.075, 0.075, 0.095];
            let mut rgb = [0.0f32; 3];
            for c in 0..3 {
                let face = l[c] + plate[c] * (1.0 - l[3]);
                rgb[c] = f32::from(accent[c]) / 255.0 * (1.0 - inner) + face * inner;
            }
            let mut alpha = inside;

            if unread {
                let dd = ((px - dot_c.0).powi(2) + (py - dot_c.1).powi(2)).sqrt();
                let dot = (dot_r - dd + 0.5).clamp(0.0, 1.0);
                for (c, red) in [0.937, 0.267, 0.267].into_iter().enumerate() {
                    rgb[c] = rgb[c] * (1.0 - dot) + red * dot;
                }
                alpha = alpha.max(dot);
            }

            let i = (y * n + x) * 4;
            for (dst, src) in [(0, 2), (1, 1), (2, 0)] {
                out[i + dst] = (rgb[src] * alpha * 255.0).round() as u8;
            }
            out[i + 3] = (alpha * 255.0).round() as u8;
        }
    }
    out
}

fn parse_hex(hex: &str) -> [u8; 3] {
    let v = u32::from_str_radix(hex.trim_start_matches('#'), 16).unwrap_or(0xf472b6);
    [(v >> 16) as u8, (v >> 8) as u8, v as u8]
}

/// Nearest left/right edge of the monitor area `(x, y, w, h)`, keeping the bubble fully visible.
fn snap(b: BubbleRect, area: (i32, i32, i32, i32), margin: i32) -> (i32, i32) {
    let (ax, ay, aw, ah) = area;
    let x = if b.x + b.size / 2 < ax + aw / 2 {
        ax + margin
    } else {
        ax + aw - b.size - margin
    };
    let max_y = (ay + ah - b.size - margin).max(ay + margin);
    (x, b.y.clamp(ay + margin, max_y))
}

#[cfg(target_os = "windows")]
mod imp {
    use super::*;
    use std::sync::atomic::{AtomicIsize, Ordering};
    use std::sync::{mpsc, Mutex, MutexGuard, OnceLock};
    use std::thread;
    use std::time::Duration;

    const LOGO_PNG: &[u8] = include_bytes!("../icons/128x128@2x.png");

    const WM_DESTROY: u32 = 0x0002;
    const WM_MOUSEACTIVATE: u32 = 0x0021;
    const WM_TIMER: u32 = 0x0113;
    const WM_MOUSEMOVE: u32 = 0x0200;
    const WM_LBUTTONDOWN: u32 = 0x0201;
    const WM_LBUTTONUP: u32 = 0x0202;
    const WM_APP_SHOW: u32 = 0x8001;
    const WM_APP_HIDE: u32 = 0x8002;
    const WM_APP_REDRAW: u32 = 0x8003;
    const MA_NOACTIVATE: isize = 3;
    const WS_POPUP: u32 = 0x8000_0000;
    const WS_EX_TOPMOST: u32 = 0x0000_0008;
    const WS_EX_TOOLWINDOW: u32 = 0x0000_0080;
    const WS_EX_LAYERED: u32 = 0x0008_0000;
    const WS_EX_NOACTIVATE: u32 = 0x0800_0000;
    const HWND_TOPMOST: isize = -1;
    const SWP_NOSIZE: u32 = 0x0001;
    const SWP_NOMOVE: u32 = 0x0002;
    const SWP_NOZORDER: u32 = 0x0004;
    const SWP_NOACTIVATE: u32 = 0x0010;
    const SW_HIDE: i32 = 0;
    const SW_SHOWNOACTIVATE: i32 = 4;
    const IDC_HAND: usize = 32649;
    const ULW_ALPHA: u32 = 2;
    const TOPMOST_TIMER: usize = 1;
    const WM_MOUSELEAVE: u32 = 0x02A3;
    const TME_LEAVE: u32 = 0x0000_0002;
    const IDLE_ALPHA: u8 = (IDLE_OPACITY * 255.0) as u8;

    #[repr(C)]
    struct TrackMouse {
        size: u32,
        flags: u32,
        hwnd: isize,
        hover_time: u32,
    }

    #[repr(C)]
    #[derive(Clone, Copy, Default)]
    struct Point {
        x: i32,
        y: i32,
    }

    #[repr(C)]
    #[derive(Default)]
    struct Msg {
        hwnd: isize,
        message: u32,
        w_param: usize,
        l_param: isize,
        time: u32,
        pt: Point,
        l_private: u32,
    }

    #[repr(C)]
    struct WndClass {
        style: u32,
        wnd_proc: unsafe extern "system" fn(isize, u32, usize, isize) -> isize,
        cls_extra: i32,
        wnd_extra: i32,
        instance: isize,
        icon: isize,
        cursor: isize,
        background: isize,
        menu_name: *const u16,
        class_name: *const u16,
    }

    #[repr(C)]
    #[derive(Default)]
    struct BitmapInfoHeader {
        size: u32,
        width: i32,
        height: i32,
        planes: u16,
        bit_count: u16,
        compression: u32,
        size_image: u32,
        x_ppm: i32,
        y_ppm: i32,
        clr_used: u32,
        clr_important: u32,
    }

    #[repr(C)]
    struct BlendFunction {
        op: u8,
        flags: u8,
        source_alpha: u8,
        alpha_format: u8,
    }

    #[link(name = "user32")]
    extern "system" {
        fn RegisterClassW(class: *const WndClass) -> u16;
        #[allow(clippy::too_many_arguments)]
        fn CreateWindowExW(
            ex_style: u32,
            class_name: *const u16,
            title: *const u16,
            style: u32,
            x: i32,
            y: i32,
            w: i32,
            h: i32,
            parent: isize,
            menu: isize,
            instance: isize,
            param: isize,
        ) -> isize;
        fn DefWindowProcW(hwnd: isize, msg: u32, w: usize, l: isize) -> isize;
        fn GetMessageW(msg: *mut Msg, hwnd: isize, min: u32, max: u32) -> i32;
        fn DispatchMessageW(msg: *const Msg) -> isize;
        fn PostMessageW(hwnd: isize, msg: u32, w: usize, l: isize) -> i32;
        fn PostQuitMessage(code: i32);
        fn ShowWindow(hwnd: isize, cmd: i32) -> i32;
        fn SetWindowPos(hwnd: isize, after: isize, x: i32, y: i32, w: i32, h: i32, flags: u32) -> i32;
        fn SetCapture(hwnd: isize) -> isize;
        fn ReleaseCapture() -> i32;
        fn TrackMouseEvent(event: *mut TrackMouse) -> i32;
        fn GetCursorPos(pt: *mut Point) -> i32;
        fn LoadCursorW(instance: isize, name: usize) -> isize;
        fn SetTimer(hwnd: isize, id: usize, ms: u32, func: isize) -> usize;
        fn KillTimer(hwnd: isize, id: usize) -> i32;
        fn GetDC(hwnd: isize) -> isize;
        fn ReleaseDC(hwnd: isize, dc: isize) -> i32;
        #[allow(clippy::too_many_arguments)]
        fn UpdateLayeredWindow(
            hwnd: isize,
            dst_dc: isize,
            dst: *const Point,
            size: *const Point,
            src_dc: isize,
            src: *const Point,
            key: u32,
            blend: *const BlendFunction,
            flags: u32,
        ) -> i32;
    }

    #[link(name = "gdi32")]
    extern "system" {
        fn CreateCompatibleDC(dc: isize) -> isize;
        fn DeleteDC(dc: isize) -> i32;
        fn SelectObject(dc: isize, obj: isize) -> isize;
        fn DeleteObject(obj: isize) -> i32;
        fn CreateDIBSection(
            dc: isize,
            info: *const BitmapInfoHeader,
            usage: u32,
            bits: *mut *mut u8,
            section: isize,
            offset: u32,
        ) -> isize;
    }

    struct Drag {
        cursor: Point,
        window: (i32, i32),
        moved: bool,
    }

    struct Model {
        rect: BubbleRect,
        scale: f64,
        accent: [u8; 3],
        unread: bool,
        hovered: bool,
        visible: bool,
        /// Set once the user has moved the bubble since it appeared.
        dragged: bool,
        drag: Option<Drag>,
    }

    static HWND: AtomicIsize = AtomicIsize::new(0);
    static APP: OnceLock<AppHandle> = OnceLock::new();
    static MODEL: Mutex<Model> = Mutex::new(Model {
        rect: BubbleRect { x: 0, y: 0, size: 0 },
        scale: 1.0,
        accent: [0xf4, 0x72, 0xb6],
        unread: false,
        hovered: false,
        visible: false,
        dragged: false,
        drag: None,
    });

    fn model() -> MutexGuard<'static, Model> {
        MODEL.lock().unwrap_or_else(|e| e.into_inner())
    }

    fn logo() -> &'static (Vec<u8>, usize) {
        static LOGO: OnceLock<(Vec<u8>, usize)> = OnceLock::new();
        LOGO.get_or_init(|| match tauri::image::Image::from_bytes(LOGO_PNG) {
            Ok(img) => (img.rgba().to_vec(), img.width() as usize),
            Err(_) => (vec![0; 4], 1),
        })
    }

    /// Paints the bubble at `zoom` of its final size, centered on its final rectangle.
    fn paint(hwnd: isize, zoom: f32) {
        let (rect, accent, unread, hovered) = {
            let m = model();
            (m.rect, m.accent, m.unread, m.hovered)
        };
        let size = ((rect.size as f32 * zoom).round() as i32).max(1);
        let offset = (rect.size - size) / 2;
        let (rgba, side) = logo();
        let pixels = render(size, accent, unread, rgba, *side);
        let info = BitmapInfoHeader {
            size: std::mem::size_of::<BitmapInfoHeader>() as u32,
            width: size,
            height: -size, // top-down rows
            planes: 1,
            bit_count: 32,
            ..Default::default()
        };
        unsafe {
            let screen = GetDC(0);
            let dc = CreateCompatibleDC(screen);
            let mut bits: *mut u8 = std::ptr::null_mut();
            let bitmap = CreateDIBSection(dc, &info, 0, &mut bits, 0, 0);
            if bitmap != 0 && !bits.is_null() {
                std::ptr::copy_nonoverlapping(pixels.as_ptr(), bits, pixels.len());
                let old = SelectObject(dc, bitmap);
                let dst = Point { x: rect.x + offset, y: rect.y + offset };
                let extent = Point { x: size, y: size };
                let blend = BlendFunction { op: 0, flags: 0, source_alpha: if hovered { 255 } else { IDLE_ALPHA }, alpha_format: 1 };
                UpdateLayeredWindow(
                    hwnd,
                    screen,
                    &dst,
                    &extent,
                    dc,
                    &Point::default(),
                    0,
                    &blend,
                    ULW_ALPHA,
                );
                SelectObject(dc, old);
                DeleteObject(bitmap);
            }
            DeleteDC(dc);
            ReleaseDC(0, screen);
        }
    }

    fn finish_drag(hwnd: isize) {
        let Some(app) = APP.get() else { return };
        let rect = model().rect;
        let center = (rect.x + rect.size / 2, rect.y + rect.size / 2);
        let Some(area) = crate::overlay::monitor_area_at(app, center.0, center.1) else {
            return;
        };
        let size = (DIAMETER * area.scale).round() as i32;
        let start = BubbleRect { x: center.0 - size / 2, y: center.1 - size / 2, size };
        let (tx, ty) = snap(start, (area.x, area.y, area.w, area.h), (8.0 * area.scale) as i32);
        for i in 1..=8 {
            let t = i as f32 / 8.0;
            let ease = 1.0 - (1.0 - t).powi(3);
            {
                let mut m = model();
                m.scale = area.scale;
                m.rect = BubbleRect {
                    x: start.x + ((tx - start.x) as f32 * ease).round() as i32,
                    y: start.y + ((ty - start.y) as f32 * ease).round() as i32,
                    size,
                };
            }
            paint(hwnd, 1.0);
            thread::sleep(Duration::from_millis(12));
        }
    }

    unsafe extern "system" fn wnd_proc(hwnd: isize, msg: u32, w: usize, l: isize) -> isize {
        match msg {
            WM_MOUSEACTIVATE => return MA_NOACTIVATE,
            WM_APP_SHOW => {
                // Already in place at the end of the shrink animation
                let zooms: &[f32] = if w == 1 { &[1.0] } else { &[0.4, 0.6, 0.8, 0.95, 1.0] };
                paint(hwnd, zooms[0]);
                ShowWindow(hwnd, SW_SHOWNOACTIVATE);
                SetWindowPos(hwnd, HWND_TOPMOST, 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE);
                for zoom in &zooms[1..] {
                    thread::sleep(Duration::from_millis(14));
                    paint(hwnd, *zoom);
                }
                // Games and new topmost windows can cover it; cheap to put back on top once a second
                SetTimer(hwnd, TOPMOST_TIMER, 1000, 0);
                return 0;
            }
            WM_APP_HIDE => {
                KillTimer(hwnd, TOPMOST_TIMER);
                ShowWindow(hwnd, SW_HIDE);
                return 0;
            }
            WM_APP_REDRAW => {
                paint(hwnd, 1.0);
                return 0;
            }
            WM_TIMER => {
                SetWindowPos(hwnd, HWND_TOPMOST, 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE);
                return 0;
            }
            WM_LBUTTONDOWN => {
                let mut cursor = Point::default();
                GetCursorPos(&mut cursor);
                let mut m = model();
                let window = (m.rect.x, m.rect.y);
                m.drag = Some(Drag { cursor, window, moved: false });
                drop(m);
                SetCapture(hwnd);
                return 0;
            }
            WM_MOUSELEAVE => {
                model().hovered = false;
                paint(hwnd, 1.0);
                return 0;
            }
            WM_MOUSEMOVE => {
                let entered = !std::mem::replace(&mut model().hovered, true);
                if entered {
                    let size = std::mem::size_of::<TrackMouse>() as u32;
                    TrackMouseEvent(&mut TrackMouse { size, flags: TME_LEAVE, hwnd, hover_time: 0 });
                    paint(hwnd, 1.0);
                }
                let mut cursor = Point::default();
                GetCursorPos(&mut cursor);
                let target = {
                    let mut m = model();
                    let threshold = (5.0 * m.scale) as i32;
                    let Some(drag) = m.drag.as_mut() else { return 0 };
                    let (dx, dy) = (cursor.x - drag.cursor.x, cursor.y - drag.cursor.y);
                    if !drag.moved && dx.abs() + dy.abs() <= threshold {
                        return 0;
                    }
                    drag.moved = true;
                    let (x, y) = (drag.window.0 + dx, drag.window.1 + dy);
                    m.dragged = true;
                    m.rect.x = x;
                    m.rect.y = y;
                    (x, y)
                };
                SetWindowPos(hwnd, 0, target.0, target.1, 0, 0, SWP_NOSIZE | SWP_NOZORDER | SWP_NOACTIVATE);
                return 0;
            }
            WM_LBUTTONUP => {
                ReleaseCapture();
                let drag = model().drag.take();
                match drag {
                    Some(d) if d.moved => finish_drag(hwnd),
                    Some(_) => {
                        if let Some(app) = APP.get() {
                            let app = app.clone();
                            thread::spawn(move || crate::overlay::restore_from_bubble(&app));
                        }
                    }
                    None => {}
                }
                return 0;
            }
            WM_DESTROY => {
                HWND.store(0, Ordering::SeqCst);
                PostQuitMessage(0);
                return 0;
            }
            _ => {}
        }
        DefWindowProcW(hwnd, msg, w, l)
    }

    fn wide(s: &str) -> Vec<u16> {
        s.encode_utf16().chain(std::iter::once(0)).collect()
    }

    /// The window lives on its own thread, created the first time the player is minimized.
    fn ensure_window() -> isize {
        let existing = HWND.load(Ordering::SeqCst);
        if existing != 0 {
            return existing;
        }
        let (tx, rx) = mpsc::channel();
        thread::spawn(move || unsafe {
            let class_name = wide("VibeScrollBubble");
            let title = wide("VibeScroll");
            let class = WndClass {
                style: 0,
                wnd_proc,
                cls_extra: 0,
                wnd_extra: 0,
                instance: 0,
                icon: 0,
                cursor: LoadCursorW(0, IDC_HAND),
                background: 0,
                menu_name: std::ptr::null(),
                class_name: class_name.as_ptr(),
            };
            RegisterClassW(&class);
            let hwnd = CreateWindowExW(
                WS_EX_LAYERED | WS_EX_TOPMOST | WS_EX_TOOLWINDOW | WS_EX_NOACTIVATE,
                class_name.as_ptr(),
                title.as_ptr(),
                WS_POPUP,
                0,
                0,
                1,
                1,
                0,
                0,
                0,
                0,
            );
            HWND.store(hwnd, Ordering::SeqCst);
            let _ = tx.send(hwnd);
            if hwnd == 0 {
                return;
            }
            let mut msg = Msg::default();
            while GetMessageW(&mut msg, 0, 0, 0) > 0 {
                DispatchMessageW(&msg);
            }
        });
        rx.recv_timeout(Duration::from_secs(2)).unwrap_or(0)
    }

    fn post(msg: u32, w: usize) {
        let hwnd = HWND.load(Ordering::SeqCst);
        if hwnd != 0 {
            unsafe {
                PostMessageW(hwnd, msg, w, 0);
            }
        }
    }

    /// The finished bubble as premultiplied BGRA.
    pub fn face(side: i32, accent_hex: &str, unread: bool) -> Vec<u8> {
        let (rgba, logo_side) = logo();
        render(side, parse_hex(accent_hex), unread, rgba, *logo_side)
    }

    /// `in_place`: something already grew or shrank into the bubble, so it appears without popping up.
    /// Returns false when the window could not be created (the caller then keeps the player reachable).
    pub fn show(app: &AppHandle, x: i32, y: i32, scale: f64, accent_hex: &str, unread: bool, in_place: bool) -> bool {
        let _ = APP.set(app.clone());
        if ensure_window() == 0 {
            return false;
        }
        {
            let mut m = model();
            m.rect = BubbleRect { x, y, size: (DIAMETER * scale).round() as i32 };
            m.scale = scale;
            m.accent = parse_hex(accent_hex);
            m.unread = unread;
            m.hovered = false;
            m.visible = true;
            m.dragged = false;
            m.drag = None;
        }
        post(WM_APP_SHOW, usize::from(in_place));
        true
    }

    /// Hides the bubble. Returns where it was and whether the user had moved it.
    pub fn take() -> Option<(BubbleRect, bool)> {
        let mut m = model();
        if !m.visible {
            return None;
        }
        m.visible = false;
        let out = (m.rect, m.dragged);
        drop(m);
        post(WM_APP_HIDE, 0);
        Some(out)
    }

    pub fn peek() -> Option<(BubbleRect, bool)> {
        let m = model();
        m.visible.then_some((m.rect, m.dragged))
    }

    pub fn set_unread(unread: bool) {
        let mut m = model();
        if m.unread == unread {
            return;
        }
        m.unread = unread;
        let visible = m.visible;
        drop(m);
        if visible {
            post(WM_APP_REDRAW, 0);
        }
    }
}

#[cfg(not(target_os = "windows"))]
mod imp {
    use super::BubbleRect;
    pub fn show(_app: &tauri::AppHandle, _x: i32, _y: i32, _scale: f64, _accent: &str, _unread: bool, _in_place: bool) -> bool {
        false
    }
    pub fn face(_side: i32, _accent: &str, _unread: bool) -> Vec<u8> {
        Vec::new()
    }
    pub fn take() -> Option<(BubbleRect, bool)> {
        None
    }
    pub fn peek() -> Option<(BubbleRect, bool)> {
        None
    }
    pub fn set_unread(_unread: bool) {}
}

pub use imp::{face, peek, set_unread, show, take};

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn renders_a_round_bubble_with_an_optional_red_dot() {
        let logo = vec![255u8; 16 * 16 * 4];
        let px = |buf: &[u8], x: usize, y: usize| -> [u8; 4] {
            buf[(y * 64 + x) * 4..][..4].try_into().unwrap()
        };
        let plain = render(64, [10, 200, 30], false, &logo, 16);
        assert_eq!(px(&plain, 0, 0)[3], 0, "corner is transparent");
        assert_eq!(px(&plain, 32, 32), [255, 255, 255, 255], "logo in the middle");
        assert_eq!(px(&plain, 32, 2), [30, 200, 10, 255], "accent ring, BGRA");
        let dotted = render(64, [10, 200, 30], true, &logo, 16);
        assert_eq!(px(&dotted, 52, 11), [68, 68, 239, 255], "red dot, BGRA");
    }

    #[test]
    fn snaps_to_the_nearest_side_on_a_monitor_left_of_the_primary() {
        let area = (-1080, 0, 1080, 1920);
        let at = |x, y| BubbleRect { x, y, size: 70 };
        assert_eq!(snap(at(-1000, 500), area, 8), (-1072, 500));
        assert_eq!(snap(at(-200, 5000), area, 8), (-78, 1842));
        assert_eq!(snap(at(-200, -90), area, 8), (-78, 8));
    }
}
