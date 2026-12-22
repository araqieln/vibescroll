//! Optional game-controller control: short press = next video, hold = previous video.
//! Xbox-style pads are read through XInput, every other pad (DualShock, DualSense, generic) through
//! winmm `joyGetPosEx`. Both only read state, so the game keeps receiving the same button.

use std::time::{Duration, Instant};

const HOLD: Duration = Duration::from_millis(450);

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Source {
    XInput,
    Joy,
}

/// One controller button. A binding only listens to the API it was recorded from, so a pad that is
/// visible through both APIs never fires twice.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Binding {
    pub source: Source,
    pub mask: u32,
}

impl Binding {
    pub fn parse(raw: &str) -> Option<Self> {
        let (src, mask) = raw.split_once(':')?;
        let source = match src {
            "xinput" => Source::XInput,
            "joy" => Source::Joy,
            _ => return None,
        };
        let mask: u32 = mask.parse().ok()?;
        (mask.count_ones() == 1).then_some(Self { source, mask })
    }

    pub fn encode(self) -> String {
        let src = match self.source {
            Source::XInput => "xinput",
            Source::Joy => "joy",
        };
        format!("{src}:{}", self.mask)
    }
}

/// Turns the raw pressed/released signal into one navigation step per press.
#[derive(Default)]
struct PressTracker {
    down_since: Option<Instant>,
    fired: bool,
}

impl PressTracker {
    /// Returns `Some(1)` (next) when a short press is released, `Some(-1)` (previous) once a hold is reached.
    fn update(&mut self, pressed: bool, now: Instant) -> Option<i32> {
        match (pressed, self.down_since) {
            (true, None) => {
                self.down_since = Some(now);
                self.fired = false;
                None
            }
            (true, Some(since)) if !self.fired && now.duration_since(since) >= HOLD => {
                self.fired = true;
                Some(-1)
            }
            (false, Some(_)) => {
                self.down_since = None;
                (!self.fired).then_some(1)
            }
            _ => None,
        }
    }
}

#[cfg(target_os = "windows")]
mod imp {
    use super::*;
    use crate::state::SharedState;
    use std::sync::{mpsc, Mutex, OnceLock};
    use std::thread;
    use tauri::AppHandle;

    const POLL: Duration = Duration::from_millis(12);
    const RESCAN: Duration = Duration::from_secs(2);
    const TRIGGER_THRESHOLD: u8 = 128;
    const LEFT_TRIGGER: u32 = 0x1_0000;
    const RIGHT_TRIGGER: u32 = 0x2_0000;
    const JOY_RETURNBUTTONS: u32 = 0x80;
    const MAX_JOYSTICKS: u32 = 16;

    #[repr(C)]
    #[derive(Default)]
    struct XInputState {
        packet: u32,
        buttons: u16,
        left_trigger: u8,
        right_trigger: u8,
        thumbs: [i16; 4],
    }

    #[repr(C)]
    #[derive(Default)]
    struct JoyInfoEx {
        size: u32,
        flags: u32,
        axes: [u32; 6],
        buttons: u32,
        button_number: u32,
        pov: u32,
        reserved: [u32; 2],
    }

    type XInputGetState = unsafe extern "system" fn(u32, *mut XInputState) -> u32;

    #[link(name = "kernel32")]
    extern "system" {
        fn LoadLibraryA(name: *const u8) -> isize;
        fn GetProcAddress(module: isize, name: *const u8) -> Option<unsafe extern "system" fn()>;
    }

    #[link(name = "winmm")]
    extern "system" {
        fn joyGetPosEx(id: u32, info: *mut JoyInfoEx) -> u32;
    }

    fn xinput() -> Option<XInputGetState> {
        static FUNC: OnceLock<Option<XInputGetState>> = OnceLock::new();
        *FUNC.get_or_init(|| unsafe {
            let module = LoadLibraryA(b"xinput1_4.dll\0".as_ptr());
            if module == 0 {
                return None;
            }
            GetProcAddress(module, b"XInputGetState\0".as_ptr())
                .map(|f| std::mem::transmute::<unsafe extern "system" fn(), XInputGetState>(f))
        })
    }

    fn read_xinput(slot: u32) -> Option<u32> {
        let mut st = XInputState::default();
        if unsafe { xinput()?(slot, &mut st) } != 0 {
            return None;
        }
        let mut mask = u32::from(st.buttons);
        if st.left_trigger > TRIGGER_THRESHOLD {
            mask |= LEFT_TRIGGER;
        }
        if st.right_trigger > TRIGGER_THRESHOLD {
            mask |= RIGHT_TRIGGER;
        }
        Some(mask)
    }

    fn read_joy(id: u32) -> Option<u32> {
        let mut info = JoyInfoEx {
            size: std::mem::size_of::<JoyInfoEx>() as u32,
            flags: JOY_RETURNBUTTONS,
            ..Default::default()
        };
        (unsafe { joyGetPosEx(id, &mut info) } == 0).then_some(info.buttons)
    }

    /// Connected pads. Probing empty slots is slow, so they are only searched every `RESCAN`.
    #[derive(Default)]
    struct Pads {
        xinput: Vec<u32>,
        joy: Vec<u32>,
        scanned_at: Option<Instant>,
    }

    impl Pads {
        /// Buttons held right now, combined over all pads of each API.
        fn read(&mut self, now: Instant) -> (u32, u32) {
            if self.scanned_at.is_none_or(|t| now.duration_since(t) >= RESCAN) {
                self.scanned_at = Some(now);
                self.xinput = (0..4).filter(|i| read_xinput(*i).is_some()).collect();
                self.joy = (0..MAX_JOYSTICKS).filter(|i| read_joy(*i).is_some()).collect();
            }
            (
                self.xinput.iter().filter_map(|i| read_xinput(*i)).fold(0, |a, b| a | b),
                self.joy.iter().filter_map(|i| read_joy(*i)).fold(0, |a, b| a | b),
            )
        }
    }

    fn capture_slot() -> &'static Mutex<Option<mpsc::Sender<Binding>>> {
        static SLOT: OnceLock<Mutex<Option<mpsc::Sender<Binding>>>> = OnceLock::new();
        SLOT.get_or_init(|| Mutex::new(None))
    }

    /// Waits for the next controller button the user presses (blocking; call off the main thread).
    pub fn capture_button(timeout: Duration) -> Option<Binding> {
        let (tx, rx) = mpsc::channel();
        *capture_slot().lock().unwrap_or_else(|e| e.into_inner()) = Some(tx);
        let got = rx.recv_timeout(timeout).ok();
        if got.is_none() {
            *capture_slot().lock().unwrap_or_else(|e| e.into_inner()) = None;
        }
        got
    }

    pub fn start_gamepad_service(app: AppHandle, shared: SharedState) {
        thread::spawn(move || {
            let mut pads = Pads::default();
            let mut tracker = PressTracker::default();
            let mut before_capture: Option<(u32, u32)> = None;
            loop {
                let capturing = capture_slot().lock().unwrap_or_else(|e| e.into_inner()).is_some();
                if capturing {
                    let (x, j) = pads.read(Instant::now());
                    // Buttons already held when recording starts do not count
                    let (px, pj) = *before_capture.get_or_insert((x, j));
                    let (new_x, new_j) = (x & !px, j & !pj);
                    before_capture = Some((px & x, pj & j));
                    let found = if new_x != 0 {
                        Some((Source::XInput, new_x))
                    } else if new_j != 0 {
                        Some((Source::Joy, new_j))
                    } else {
                        None
                    };
                    if let Some((source, bits)) = found {
                        let mask = 1 << bits.trailing_zeros();
                        if let Some(tx) =
                            capture_slot().lock().unwrap_or_else(|e| e.into_inner()).take()
                        {
                            let _ = tx.send(Binding { source, mask });
                        }
                    }
                    thread::sleep(POLL);
                    continue;
                }
                before_capture = None;

                let binding = shared.active_gamepad_binding();
                let Some(b) = binding else {
                    tracker = PressTracker::default();
                    thread::sleep(Duration::from_millis(250));
                    continue;
                };
                let now = Instant::now();
                let (x, j) = pads.read(now);
                let held = match b.source {
                    Source::XInput => x,
                    Source::Joy => j,
                };
                if let Some(dir) = tracker.update(held & b.mask != 0, now) {
                    crate::overlay::navigate_video_async(&app, dir);
                }
                thread::sleep(POLL);
            }
        });
    }
}

#[cfg(not(target_os = "windows"))]
mod imp {
    use super::*;
    pub fn capture_button(_timeout: Duration) -> Option<Binding> {
        None
    }
    pub fn start_gamepad_service(_app: tauri::AppHandle, _shared: crate::state::SharedState) {}
}

pub use imp::{capture_button, start_gamepad_service};

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn short_press_goes_next_and_hold_goes_back_once() {
        let t0 = Instant::now();
        let at = |ms| t0 + Duration::from_millis(ms);
        let mut p = PressTracker::default();
        assert_eq!(p.update(true, at(0)), None);
        assert_eq!(p.update(true, at(200)), None);
        assert_eq!(p.update(false, at(210)), Some(1));
        assert_eq!(p.update(false, at(220)), None);

        assert_eq!(p.update(true, at(1000)), None);
        assert_eq!(p.update(true, at(1450)), Some(-1));
        assert_eq!(p.update(true, at(3000)), None);
        assert_eq!(p.update(false, at(3010)), None);
    }

    #[test]
    fn binding_round_trips_and_rejects_garbage() {
        for raw in ["xinput:4096", "joy:32"] {
            assert_eq!(Binding::parse(raw).unwrap().encode(), raw);
        }
        for raw in ["", "xinput", "xinput:0", "joy:3", "mouse:1", "joy:-1"] {
            assert_eq!(Binding::parse(raw), None, "{raw}");
        }
    }
}
