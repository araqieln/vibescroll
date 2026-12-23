//! The player turning into the bubble and back. A picture of the player moves instead of the player itself:
//! resizing the real window made the site lay itself out again at every step.

/// Screen rectangle in physical pixels: x, y, width, height.
pub type Area = (i32, i32, i32, i32);

/// A picture as premultiplied BGRA, with half-size copies for drawing it small.
pub struct Picture {
    levels: Vec<(usize, usize, Vec<u8>)>,
}

impl Picture {
    pub fn new(w: usize, h: usize, pixels: Vec<u8>) -> Self {
        let mut levels = vec![(w, h, pixels)];
        while let Some((w, h, px)) = levels.last().filter(|(w, h, _)| *w > 64 && *h > 64) {
            let (hw, hh) = (w / 2, h / 2);
            let mut half = vec![0u8; hw * hh * 4];
            for y in 0..hh {
                for x in 0..hw {
                    for c in 0..4 {
                        let at = |dx: usize, dy: usize| u32::from(px[((y * 2 + dy) * w + x * 2 + dx) * 4 + c]);
                        half[(y * hw + x) * 4 + c] = ((at(0, 0) + at(1, 0) + at(0, 1) + at(1, 1)) / 4) as u8;
                    }
                }
            }
            levels.push((hw, hh, half));
        }
        Self { levels }
    }

    /// The smallest copy that still has a pixel for every pixel drawn at `scale`.
    fn level(&self, scale: f32) -> (&(usize, usize, Vec<u8>), f32) {
        let mut i = 0;
        let mut factor = 1.0;
        while i + 1 < self.levels.len() && scale * factor * 2.0 <= 1.0 {
            i += 1;
            factor *= 2.0;
        }
        (&self.levels[i], factor)
    }
}

/// How far the change has come, 0 = player, 1 = bubble.
fn blend_between(progress: f32) -> f32 {
    let t = ((progress - 0.45) / 0.45).clamp(0.0, 1.0);
    t * t * (3.0 - 2.0 * t)
}

/// Draws one step: a rounded box of `w` x `h` with the player, the bubble, or a mix of both in it.
/// `stride` is the row length of `out` in pixels.
#[allow(clippy::too_many_arguments)]
fn draw(out: &mut [u8], stride: usize, w: usize, h: usize, radius: f32, player: Option<&Picture>, bubble: &Picture, progress: f32) {
    const PLATE: [f32; 3] = [24.0, 19.0, 19.0];
    let mix = if player.is_some() { blend_between(progress) } else { 1.0 };
    let (wf, hf) = (w as f32, h as f32);

    // The player fills the box without being squeezed, the bubble's face sits in the middle
    let cover = player.map(|p| {
        let (pw, ph, _) = &p.levels[0];
        let scale = (wf / *pw as f32).max(hf / *ph as f32);
        let (level, factor) = p.level(scale);
        let step = 1.0 / (scale * factor);
        let left = (level.0 as f32 - wf * step) / 2.0;
        let columns: Vec<usize> = (0..w).map(|x| ((left + (x as f32 + 0.5) * step) as usize).min(level.0 - 1) * 4).collect();
        (level, step, (level.1 as f32 - hf * step) / 2.0, columns)
    });
    let side = wf.min(hf);
    let (face, face_factor) = bubble.level(side / bubble.levels[0].0 as f32);
    let face_step = 1.0 / (side / bubble.levels[0].0 as f32 * face_factor);
    let (face_x, face_y) = ((wf - side) / 2.0, (hf - side) / 2.0);

    for y in 0..h {
        let row = &mut out[y * stride * 4..(y * stride + w) * 4];
        let source = cover.as_ref().map(|(level, step, top, _)| ((top + (y as f32 + 0.5) * step) as usize).min(level.1 - 1) * level.0 * 4);
        let corner_y = (radius - (y as f32 + 0.5)).max(y as f32 + 0.5 - (hf - radius)).max(0.0);
        if let (Some((level, _, _, columns)), Some(start), true) = (&cover, source, mix == 0.0 && corner_y == 0.0) {
            // Nearly the whole picture while it is still large
            for (dst, column) in row.chunks_exact_mut(4).zip(columns) {
                dst[..3].copy_from_slice(&level.2[start + column..start + column + 3]);
                dst[3] = 255;
            }
            continue;
        }
        for x in 0..w {
            let mut rgb = [0.0f32; 3];
            if let (Some((level, _, _, columns)), Some(start)) = (&cover, source) {
                let i = start + columns[x];
                for c in 0..3 {
                    rgb[c] = f32::from(level.2[i + c]);
                }
            }
            if mix > 0.0 {
                let mut top = PLATE;
                let (fx, fy) = ((x as f32 + 0.5 - face_x) * face_step - 0.5, (y as f32 + 0.5 - face_y) * face_step - 0.5);
                if fx > -1.0 && fy > -1.0 && fx < face.0 as f32 && fy < face.1 as f32 {
                    let px = smooth_pixel(face, fx, fy);
                    for c in 0..3 {
                        top[c] = px[c] + PLATE[c] * (1.0 - px[3] / 255.0);
                    }
                }
                for c in 0..3 {
                    rgb[c] += (top[c] - rgb[c]) * mix;
                }
            }
            let corner_x = (radius - (x as f32 + 0.5)).max(x as f32 + 0.5 - (wf - radius)).max(0.0);
            let alpha = if corner_x > 0.0 && corner_y > 0.0 {
                (radius - corner_x.hypot(corner_y) + 0.5).clamp(0.0, 1.0)
            } else {
                1.0
            };
            let i = x * 4;
            for c in 0..3 {
                row[i + c] = (rgb[c] * alpha + 0.5) as u8;
            }
            row[i + 3] = (alpha * 255.0 + 0.5) as u8;
        }
    }
}

fn smooth_pixel((w, h, px): &(usize, usize, Vec<u8>), x: f32, y: f32) -> [f32; 4] {
    let (x0, y0) = (x.floor(), y.floor());
    let (tx, ty) = (x - x0, y - y0);
    let mut sum = [0.0; 4];
    for (dx, dy, weight) in [(0.0, 0.0, (1.0 - tx) * (1.0 - ty)), (1.0, 0.0, tx * (1.0 - ty)), (0.0, 1.0, (1.0 - tx) * ty), (1.0, 1.0, tx * ty)] {
        let (ix, iy) = (x0 + dx, y0 + dy);
        if ix < 0.0 || iy < 0.0 || ix >= *w as f32 || iy >= *h as f32 {
            continue;
        }
        let i = (iy as usize * w + ix as usize) * 4;
        for c in 0..4 {
            sum[c] += f32::from(px[i + c]) * weight;
        }
    }
    sum
}

/// Leaves without a jerk, is quick in the middle and settles gently.
fn ease(t: f32) -> f32 {
    1.0 - (1.0 - t.clamp(0.0, 1.0).powf(1.35)).powi(4)
}

fn between(a: Area, b: Area, t: f32) -> Area {
    let mid = |a: i32, b: i32| a + ((b - a) as f32 * t).round() as i32;
    (mid(a.0, b.0), mid(a.1, b.1), mid(a.2, b.2).max(1), mid(a.3, b.3).max(1))
}

#[cfg(target_os = "windows")]
mod imp {
    use super::*;
    use std::sync::mpsc::{channel, Receiver, Sender};
    use std::sync::{Arc, Mutex};
    use std::thread::{self, JoinHandle};
    use std::time::{Duration, Instant};

    const SHRINK_MS: f32 = 300.0;
    const GROW_MS: f32 = 340.0;
    const FADE_MS: f32 = 90.0;
    /// The site needs a moment to draw itself after its window appears.
    const SETTLE: Duration = Duration::from_millis(45);
    /// A page that has to load first gets this long, so its loading screen stays out of sight.
    const SETTLE_FRESH: Duration = Duration::from_millis(900);
    const WINDOW_RADIUS: f32 = 8.0;
    /// Never keep a picture on screen longer than this, whatever happens to the player.
    const MAX_HOLD: Duration = Duration::from_secs(4);

    const EX_STYLE: u32 = 0x0008_0000 | 0x0000_0020 | 0x0000_0080 | 0x0000_0008 | 0x0800_0000; // layered, click-through, tool, topmost, no activate
    const WS_POPUP: u32 = 0x8000_0000;
    const PW_RENDERFULLCONTENT: u32 = 2;
    const PM_REMOVE: u32 = 1;
    const SW_SHOWNOACTIVATE: i32 = 4;
    const SWP_SHOW_IN_PLACE: u32 = 0x0053; // keep size and position, do not activate, show
    const SPI_GETCLIENTAREAANIMATION: u32 = 0x1042;
    const ULW_ALPHA: u32 = 2;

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

    #[allow(clashing_extern_declarations)]
    #[link(name = "user32")]
    extern "system" {
        #[allow(clippy::too_many_arguments)]
        fn CreateWindowExW(ex: u32, class: *const u16, title: *const u16, style: u32, x: i32, y: i32, w: i32, h: i32, parent: isize, menu: isize, instance: isize, param: isize) -> isize;
        fn DestroyWindow(hwnd: isize) -> i32;
        fn ShowWindow(hwnd: isize, cmd: i32) -> i32;
        fn SetWindowPos(hwnd: isize, after: isize, x: i32, y: i32, w: i32, h: i32, flags: u32) -> i32;
        fn PeekMessageW(msg: *mut [usize; 8], hwnd: isize, min: u32, max: u32, remove: u32) -> i32;
        fn DispatchMessageW(msg: *const [usize; 8]) -> isize;
        fn PrintWindow(hwnd: isize, dc: isize, flags: u32) -> i32;
        fn GetDC(hwnd: isize) -> isize;
        fn ReleaseDC(hwnd: isize, dc: isize) -> i32;
        fn SystemParametersInfoW(action: u32, param: u32, value: *mut i32, flags: u32) -> i32;
        #[allow(clippy::too_many_arguments)]
        fn UpdateLayeredWindow(hwnd: isize, dst_dc: isize, dst: *const [i32; 2], size: *const [i32; 2], src_dc: isize, src: *const [i32; 2], key: u32, blend: *const [u8; 4], flags: u32) -> i32;
    }

    #[link(name = "gdi32")]
    extern "system" {
        fn CreateCompatibleDC(dc: isize) -> isize;
        fn DeleteDC(dc: isize) -> i32;
        fn SelectObject(dc: isize, obj: isize) -> isize;
        fn DeleteObject(obj: isize) -> i32;
        fn GdiFlush() -> i32;
        fn CreateDIBSection(dc: isize, info: *const BitmapInfoHeader, usage: u32, bits: *mut *mut u8, section: isize, offset: u32) -> isize;
    }

    #[link(name = "dwmapi")]
    extern "system" {
        fn DwmFlush() -> i32;
    }

    /// A drawing surface Windows can show; freed when dropped.
    struct Canvas {
        dc: isize,
        bitmap: isize,
        old: isize,
        bits: *mut u8,
        len: usize,
        width: usize,
    }

    impl Canvas {
        fn new(w: i32, h: i32) -> Option<Self> {
            let info = BitmapInfoHeader {
                size: std::mem::size_of::<BitmapInfoHeader>() as u32,
                width: w,
                height: -h, // top-down rows
                planes: 1,
                bit_count: 32,
                ..Default::default()
            };
            unsafe {
                let dc = CreateCompatibleDC(0);
                let mut bits = std::ptr::null_mut();
                let bitmap = CreateDIBSection(dc, &info, 0, &mut bits, 0, 0);
                if bitmap == 0 || bits.is_null() {
                    DeleteDC(dc);
                    return None;
                }
                Some(Self { dc, bitmap, old: SelectObject(dc, bitmap), bits, len: (w * h * 4) as usize, width: w as usize })
            }
        }

        fn pixels(&mut self) -> &mut [u8] {
            unsafe { std::slice::from_raw_parts_mut(self.bits, self.len) }
        }
    }

    impl Drop for Canvas {
        fn drop(&mut self) {
            unsafe {
                SelectObject(self.dc, self.old);
                DeleteObject(self.bitmap);
                DeleteDC(self.dc);
            }
        }
    }

    /// The window that shows the moving picture.
    pub struct Ghost {
        hwnd: isize,
        canvas: Canvas,
        opacity: f32,
    }

    impl Ghost {
        /// `largest` is the biggest size it will ever draw.
        fn new(largest: (i32, i32), opacity: u8) -> Option<Self> {
            let canvas = Canvas::new(largest.0, largest.1)?;
            let class: Vec<u16> = "Static\0".encode_utf16().collect();
            let hwnd = unsafe { CreateWindowExW(EX_STYLE, class.as_ptr(), std::ptr::null(), WS_POPUP, 0, 0, 1, 1, 0, 0, 0, 0) };
            (hwnd != 0).then_some(Self { hwnd, canvas, opacity: f32::from(opacity) / 100.0 })
        }

        fn show(&mut self, area: Area, radius: f32, player: Option<&Picture>, bubble: &Picture, progress: f32) {
            let (w, h) = (area.2 as usize, area.3 as usize);
            let stride = self.canvas.width;
            draw(self.canvas.pixels(), stride, w, h, radius, player, bubble, progress);
            // The resting bubble is a little see-through
            self.present(area, 1.0 - (1.0 - crate::bubble::IDLE_OPACITY) * ((progress - 0.9) / 0.1).clamp(0.0, 1.0));
        }

        fn present(&mut self, area: Area, alpha: f32) {
            let blend = [0, 0, (255.0 * alpha * self.opacity).round() as u8, 1];
            unsafe {
                let screen = GetDC(0);
                UpdateLayeredWindow(self.hwnd, screen, &[area.0, area.1], &[area.2, area.3], self.canvas.dc, &[0, 0], 0, &blend, ULW_ALPHA);
                ReleaseDC(0, screen);
            }
        }

        fn wait_for_screen(&self) {
            unsafe {
                let mut msg = [0usize; 8];
                while PeekMessageW(&mut msg, self.hwnd, 0, 0, PM_REMOVE) != 0 {
                    DispatchMessageW(&msg);
                }
                DwmFlush();
            }
        }
    }

    impl Drop for Ghost {
        fn drop(&mut self) {
            unsafe { DestroyWindow(self.hwnd) };
        }
    }

    fn animations_on() -> bool {
        let mut on = 1;
        unsafe { SystemParametersInfoW(SPI_GETCLIENTAREAANIMATION, 0, &mut on, 0) };
        on != 0
    }

    /// What the player shows right now, also where another window covers it.
    fn photograph(hwnd: isize, w: i32, h: i32) -> Option<Picture> {
        let mut canvas = Canvas::new(w, h)?;
        let ok = unsafe { PrintWindow(hwnd, canvas.dc, PW_RENDERFULLCONTENT) != 0 && GdiFlush() != 0 };
        let pixels = canvas.pixels().to_vec();
        (ok && pixels.chunks_exact(4).any(|p| p[..3] != [0, 0, 0])).then(|| Picture::new(w as usize, h as usize, pixels))
    }

    /// The player as it was when it shrank; the way back starts with it.
    static LAST: Mutex<Option<Arc<Picture>>> = Mutex::new(None);

    pub struct Look {
        /// Where the player is or will be.
        pub player: Area,
        pub bubble: Area,
        pub scale: f64,
        /// Of the player window, in percent.
        pub opacity: u8,
        /// The finished bubble, `side` x `side` pixels.
        pub face: Vec<u8>,
        pub side: usize,
    }

    fn step(ghost: &mut Ghost, look: &Look, picture: Option<&Picture>, face: &Picture, progress: f32) {
        let area = between(look.player, look.bubble, progress);
        let window = WINDOW_RADIUS * look.scale as f32;
        let round = area.2.min(area.3) as f32 / 2.0;
        ghost.show(area, window + (round - window) * progress.powi(2), picture, face, progress);
    }

    /// Shrinks a picture of the player into the bubble. `hide_player` runs as soon as the picture covers it.
    /// The picture stays until the returned value is dropped, so the real bubble can appear underneath.
    pub fn shrink(hwnd: isize, look: Look, hide_player: impl FnOnce()) -> Option<Ghost> {
        if !animations_on() {
            return None;
        }
        let picture = photograph(hwnd, look.player.2, look.player.3).map(Arc::new);
        *LAST.lock().unwrap_or_else(|e| e.into_inner()) = picture.clone();
        let mut ghost = Ghost::new((look.player.2, look.player.3), look.opacity)?;
        let face = Picture::new(look.side, look.side, look.face.clone());
        step(&mut ghost, &look, picture.as_deref(), &face, 0.0);
        unsafe { ShowWindow(ghost.hwnd, SW_SHOWNOACTIVATE) };
        ghost.wait_for_screen();
        hide_player();
        let start = Instant::now();
        loop {
            let t = start.elapsed().as_secs_f32() * 1000.0 / SHRINK_MS;
            step(&mut ghost, &look, picture.as_deref(), &face, ease(t));
            ghost.wait_for_screen();
            if t >= 1.0 {
                return Some(ghost);
            }
        }
    }

    /// The bubble growing into the player.
    pub struct Growing {
        ghost: isize,
        grown: Receiver<()>,
        leave: Sender<()>,
        thread: JoinHandle<()>,
    }

    impl Growing {
        /// Puts the player window under the grown picture and gives its page time to draw itself.
        /// `fresh`: the page has to load first. `play` starts it.
        pub fn hand_over(self, player: isize, fresh: bool, play: impl FnOnce()) {
            let _ = self.grown.recv_timeout(MAX_HOLD);
            unsafe { SetWindowPos(player, self.ghost, 0, 0, 0, 0, SWP_SHOW_IN_PLACE) };
            play();
            thread::sleep(if fresh { SETTLE_FRESH } else { SETTLE });
            let _ = self.leave.send(());
            let _ = self.thread.join();
        }
    }

    /// Returns once the picture covers the bubble; it grows and waits on its own thread. Without a
    /// `hand_over` it goes away by itself.
    pub fn grow(look: Look) -> Option<Growing> {
        if !animations_on() {
            return None;
        }
        let (leave, may_leave) = channel::<()>();
        let (is_grown, grown) = channel::<()>();
        let (shown, first_frame) = channel::<isize>();
        let thread = thread::spawn(move || {
            let picture = LAST.lock().unwrap_or_else(|e| e.into_inner()).take();
            let Some(mut ghost) = Ghost::new((look.player.2, look.player.3), look.opacity) else { return };
            let face = Picture::new(look.side, look.side, look.face.clone());
            step(&mut ghost, &look, picture.as_deref(), &face, 1.0);
            unsafe { ShowWindow(ghost.hwnd, SW_SHOWNOACTIVATE) };
            ghost.wait_for_screen();
            let _ = shown.send(ghost.hwnd);
            let start = Instant::now();
            loop {
                let t = start.elapsed().as_secs_f32() * 1000.0 / GROW_MS;
                step(&mut ghost, &look, picture.as_deref(), &face, 1.0 - ease(t));
                ghost.wait_for_screen();
                if t >= 1.0 {
                    break;
                }
            }
            let _ = is_grown.send(());
            let _ = may_leave.recv_timeout(MAX_HOLD);
            let start = Instant::now();
            loop {
                let left = 1.0 - start.elapsed().as_secs_f32() * 1000.0 / FADE_MS;
                if left <= 0.0 {
                    return;
                }
                ghost.present(look.player, left);
                ghost.wait_for_screen();
            }
        });
        let ghost = first_frame.recv_timeout(Duration::from_millis(500)).ok()?;
        Some(Growing { ghost, grown, leave, thread })
    }
}

#[cfg(target_os = "windows")]
pub use imp::{grow, shrink, Look};

#[cfg(test)]
mod tests {
    use super::*;

    fn picture(w: usize, h: usize, color: [u8; 4]) -> Picture {
        Picture::new(w, h, color.repeat(w * h))
    }

    #[test]
    fn begins_as_the_player_and_ends_as_a_round_bubble() {
        let (player, bubble) = (picture(180, 320, [10, 20, 30, 255]), picture(60, 60, [200, 100, 50, 255]));
        let at = |out: &[u8], stride: usize, x: usize, y: usize| out[(y * stride + x) * 4..(y * stride + x) * 4 + 4].to_vec();
        let mut out = vec![0; 180 * 320 * 4];
        draw(&mut out, 180, 180, 320, 8.0, Some(&player), &bubble, 0.0);
        assert_eq!(at(&out, 180, 90, 160), [10, 20, 30, 255]);
        assert_eq!(at(&out, 180, 0, 0)[3], 0);
        draw(&mut out, 180, 60, 60, 30.0, Some(&player), &bubble, 1.0);
        assert_eq!(at(&out, 180, 30, 30), [200, 100, 50, 255]);
        assert_eq!(at(&out, 180, 2, 2)[3], 0);
    }

    #[test]
    fn the_way_starts_and_ends_exactly_on_the_two_rectangles() {
        let (a, b) = ((100, 50, 720, 1260), (718, 1208, 102, 102));
        assert_eq!(between(a, b, ease(0.0)), a);
        assert_eq!(between(a, b, ease(1.0)), b);
    }
}
