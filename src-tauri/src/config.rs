use serde::{Deserialize, Serialize};
use std::fs;
use std::path::PathBuf;
use tauri::{AppHandle, Manager};

pub const HOOK_HOST: &str = "127.0.0.1";
pub const DEFAULT_PORT: u16 = 47821;
pub const DEFAULT_DEBOUNCE_MS: u64 = 600;
pub const STALE_SESSION_SECS: u64 = 600;
pub const DEFAULT_SCALE_PERCENT: u8 = 22;
pub const DEFAULT_HOTKEY: &str = "Alt+Shift+V";

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq, Hash)]
#[serde(rename_all = "kebab-case")]
pub enum Platform {
    Instagram,
    Tiktok,
    Youtube,
    X,
    #[serde(other)]
    LegacyOther,
}

impl Platform {
    pub fn all_default() -> [Platform; 4] {
        [Platform::Instagram, Platform::Tiktok, Platform::Youtube, Platform::X]
    }

    pub fn id(self) -> &'static str {
        match self {
            Platform::Instagram | Platform::LegacyOther => "instagram",
            Platform::Tiktok => "tiktok",
            Platform::Youtube => "youtube",
            Platform::X => "x",
        }
    }

    pub fn label(self) -> &'static str {
        match self {
            Platform::Instagram | Platform::LegacyOther => "Reels",
            Platform::Tiktok => "TikTok",
            Platform::Youtube => "Shorts",
            Platform::X => "X",
        }
    }

    pub fn feed_url(self) -> &'static str {
        match self {
            Platform::Instagram | Platform::LegacyOther => "https://www.instagram.com/reels/",
            Platform::Tiktok => "https://www.tiktok.com/foryou",
            Platform::Youtube => "https://www.youtube.com/shorts",
            Platform::X => "https://x.com/home",
        }
    }

    pub fn login_url(self) -> &'static str {
        match self {
            Platform::Instagram | Platform::LegacyOther => {
                "https://www.instagram.com/accounts/login/"
            }
            Platform::Tiktok => "https://www.tiktok.com/login",
            Platform::Youtube => {
                "https://accounts.google.com/ServiceLogin?service=youtube&continue=https://www.youtube.com/shorts"
            }
            Platform::X => "https://x.com/i/flow/login",
        }
    }

    pub fn cookie_probe_url(self) -> &'static str {
        match self {
            Platform::Instagram | Platform::LegacyOther => "https://www.instagram.com/",
            Platform::Tiktok => "https://www.tiktok.com/",
            Platform::Youtube => "https://www.youtube.com/",
            Platform::X => "https://x.com/",
        }
    }

    pub fn from_id(s: &str) -> Option<Platform> {
        match s {
            "instagram" | "ig" | "reels" => Some(Platform::Instagram),
            "tiktok" | "tt" => Some(Platform::Tiktok),
            "youtube" | "yt" | "shorts" => Some(Platform::Youtube),
            "x" => Some(Platform::X),
            _ => None,
        }
    }
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "kebab-case")]
pub enum AppMode {
    Free,
    AiCoding,
}

impl Default for AppMode {
    fn default() -> Self {
        AppMode::Free
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(default)]
pub struct PlatformEntry {
    pub id: Platform,
    pub connected: bool,
    pub visible: bool,
}

impl Default for PlatformEntry {
    fn default() -> Self {
        Self {
            id: Platform::Instagram,
            connected: false,
            visible: true,
        }
    }
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "kebab-case")]
pub enum Corner {
    BottomRight,
    BottomLeft,
    TopRight,
    TopLeft,
}

fn default_platforms() -> Vec<PlatformEntry> {
    Platform::all_default()
        .into_iter()
        .map(|id| PlatformEntry {
            id,
            connected: false,
            visible: true,
        })
        .collect()
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(default)]
pub struct AppConfig {
    pub schema_version: u8,
    pub onboarded: bool,
    pub mode: AppMode,
    pub platform: Platform,
    pub platforms: Vec<PlatformEntry>,
    pub hotkey: String,
    pub port: u16,
    pub debounce_ms: u64,
    pub stale_timeout_secs: u64,
    pub scale_percent: u8,
    /// Window opacity in percent; 100 = solid.
    pub opacity: u8,
    /// Mouse clicks go to the window behind the player.
    pub click_through: bool,
    pub corner: Corner,
    /// Windows display name (e.g. `\\.\DISPLAY2`); empty = wherever the player already is.
    pub monitor: String,
    /// Loads only the selected platform: no split view, no Friends tab, no parked panes.
    pub saver_mode: bool,
    pub multi_stream: bool,
    pub friends_enabled: bool,
    /// Keeps the Instagram inbox list open in the background, so new videos show within seconds.
    pub friends_live: bool,
    pub gamepad_enabled: bool,
    /// `xinput:<mask>` or `joy:<mask>` as produced by `gamepad::Binding`; empty = not assigned.
    pub gamepad_button: String,
    pub auto_scroll: bool,
    /// Passes over sponsored videos.
    pub skip_ads: bool,
    pub unmute_on_show: bool,
    pub volume: f32,
    pub playback_rate: f32,
    pub always_on_top: bool,
    pub game_mode: bool,
    pub always_open: bool,
    pub pin_to_harness: bool,
    pub frameless: bool,
    pub enabled: bool,
    pub language: String,
    pub accent_theme: String,
    pub surface_theme: String,
}

impl Default for AppConfig {
    fn default() -> Self {
        Self {
            schema_version: 3,
            onboarded: false,
            mode: AppMode::Free,
            platform: Platform::Instagram,
            platforms: default_platforms(),
            hotkey: DEFAULT_HOTKEY.to_string(),
            port: DEFAULT_PORT,
            debounce_ms: DEFAULT_DEBOUNCE_MS,
            stale_timeout_secs: STALE_SESSION_SECS,
            scale_percent: DEFAULT_SCALE_PERCENT,
            opacity: 100,
            click_through: false,
            corner: Corner::BottomRight,
            monitor: String::new(),
            saver_mode: false,
            multi_stream: true,
            friends_enabled: true,
            friends_live: true,
            gamepad_enabled: false,
            gamepad_button: String::new(),
            auto_scroll: true,
            skip_ads: true,
            unmute_on_show: true,
            volume: 0.35,
            playback_rate: 1.0,
            always_on_top: true,
            game_mode: false,
            always_open: false,
            pin_to_harness: false,
            frameless: true,
            enabled: true,
            language: "tr".to_string(),
            accent_theme: "sakura".to_string(),
            surface_theme: "obsidian".to_string(),
        }
    }
}

impl AppConfig {
    pub fn sanitized(mut self) -> Self {
        self.schema_version = 3;

        // Deduplicate & strip LegacyOther from platforms, then append any missing defaults
        let mut clean_platforms: Vec<PlatformEntry> = Vec::with_capacity(4);
        for entry in self.platforms.into_iter() {
            if entry.id == Platform::LegacyOther {
                continue;
            }
            if clean_platforms.iter().any(|p| p.id == entry.id) {
                continue;
            }
            clean_platforms.push(entry);
        }
        for id in Platform::all_default() {
            if !clean_platforms.iter().any(|p| p.id == id) {
                clean_platforms.push(PlatformEntry {
                    id,
                    connected: false,
                    visible: true,
                });
            }
        }

        // If at least one platform is connected, ensure at least one connected platform stays visible
        let any_connected = clean_platforms.iter().any(|p| p.connected);
        if any_connected && !clean_platforms.iter().any(|p| p.connected && p.visible) {
            if let Some(first_conn) = clean_platforms.iter_mut().find(|p| p.connected) {
                first_conn.visible = true;
            }
        }

        self.platforms = clean_platforms;

        // Keep active platform aligned with an available connected+visible entry when possible
        if self.platform == Platform::LegacyOther {
            self.platform = Platform::Instagram;
        }
        if any_connected {
            let active_ok = self
                .platforms
                .iter()
                .any(|p| p.id == self.platform && p.connected && p.visible);
            if !active_ok {
                if let Some(first) = self.platforms.iter().find(|p| p.connected && p.visible) {
                    self.platform = first.id;
                }
            }
        }

        self.hotkey = self.hotkey.trim().to_string();
        if crate::gamepad::Binding::parse(&self.gamepad_button).is_none() {
            self.gamepad_button.clear();
        }
        if self.port < 1024 {
            self.port = DEFAULT_PORT;
        }
        self.debounce_ms = self.debounce_ms.min(15_000);
        self.stale_timeout_secs = self.stale_timeout_secs.clamp(30, 3600);
        self.scale_percent = self.scale_percent.clamp(14, 35);
        self.opacity = self.opacity.clamp(30, 100);
        self.friends_live &= self.friends_enabled;
        self.volume = self.volume.clamp(0.0, 1.0);
        self.playback_rate = if self.playback_rate >= 1.75 { 2.0 } else { 1.0 };
        if !matches!(self.language.as_str(), "tr" | "en" | "de" | "ja") {
            self.language = "tr".to_string();
        }
        if !matches!(
            self.accent_theme.as_str(),
            "crimson" | "sakura" | "violet" | "cyan" | "emerald" | "amber"
        ) {
            self.accent_theme = "sakura".to_string();
        }
        if !matches!(self.surface_theme.as_str(), "obsidian" | "midnight" | "paper") {
            self.surface_theme = "obsidian".to_string();
        }
        self
    }

    pub fn is_ai_mode(&self) -> bool {
        self.mode == AppMode::AiCoding
    }

    pub fn multi_on(&self) -> bool {
        self.multi_stream && !self.saver_mode
    }

    pub fn friends_on(&self) -> bool {
        self.friends_enabled && !self.saver_mode
    }

    /// Platforms shown in the top switcher pill (connected AND visible, in user order).
    /// Falls back to visible platforms if none are marked connected yet.
    pub fn switcher_platforms(&self) -> Vec<Platform> {
        let connected_visible: Vec<Platform> = self
            .platforms
            .iter()
            .filter(|p| p.connected && p.visible)
            .map(|p| p.id)
            .collect();
        if !connected_visible.is_empty() {
            return connected_visible;
        }
        let visible: Vec<Platform> = self
            .platforms
            .iter()
            .filter(|p| p.visible)
            .map(|p| p.id)
            .collect();
        if !visible.is_empty() {
            return visible;
        }
        vec![self.platform]
    }

    pub fn accent_hex(&self) -> &'static str {
        match self.accent_theme.as_str() {
            "crimson" => "#ff3b5c",
            "sakura" => "#f472b6",
            "violet" => "#a855f7",
            "cyan" => "#06b6d4",
            "emerald" => "#22c55e",
            "amber" => "#f59e0b",
            _ => "#f472b6",
        }
    }
}

pub fn config_path(app: &AppHandle) -> PathBuf {
    let dir = app
        .path()
        .app_config_dir()
        .unwrap_or_else(|_| PathBuf::from("."));
    dir.join("config.json")
}

/// Present after an explicit Quit so AI harness hooks do not start VibeScroll again.
pub fn quit_marker_path(app: &AppHandle) -> PathBuf {
    config_path(app).with_file_name("quit.flag")
}

pub fn webview_profile_dir(app: &AppHandle) -> PathBuf {
    let dir = app
        .path()
        .app_local_data_dir()
        .unwrap_or_else(|_| PathBuf::from(".vibescroll-profile"));
    dir.join("webview-profile")
}

pub fn load_config(app: &AppHandle) -> AppConfig {
    let path = config_path(app);
    if !path.exists() {
        // Fresh install: onboarded = false, Free mode default
        return AppConfig::default().sanitized();
    }

    let raw = match fs::read_to_string(&path) {
        Ok(r) => r,
        Err(_) => return AppConfig::default().sanitized(),
    };

    let val: serde_json::Value = match serde_json::from_str(&raw) {
        Ok(v) => v,
        Err(_) => {
            // Preserve corrupt config before falling back
            let backup = path.with_extension("json.bad");
            let _ = fs::rename(&path, backup);
            return AppConfig::default().sanitized();
        }
    };

    let version = val
        .get("schema_version")
        .and_then(|v| v.as_u64())
        .unwrap_or(1);

    let mut cfg: AppConfig = match serde_json::from_value(val) {
        Ok(c) => c,
        Err(_) => {
            let backup = path.with_extension("json.bad");
            let _ = fs::rename(&path, backup);
            return AppConfig::default().sanitized();
        }
    };

    if version < 3 {
        // Pinning was on by default and hid the player on every Alt+Tab; now it is a choice
        cfg.pin_to_harness = false;
    }
    if version < 2 {
        // Migrate v0.1 -> v0.2: Free standalone mode is now default; preserve user preferences
        // and show onboarding on first v0.2 launch so user can pick/connect platforms cleanly.
        cfg.mode = AppMode::Free;
        cfg.onboarded = false;
        cfg.hotkey = DEFAULT_HOTKEY.to_string();
        cfg.platforms = default_platforms();
    }

    cfg.sanitized()
}

pub fn save_config(app: &AppHandle, cfg: &AppConfig) -> Result<(), String> {
    let path = config_path(app);
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent).map_err(|e| e.to_string())?;
    }
    let body = serde_json::to_string_pretty(cfg).map_err(|e| e.to_string())?;
    let tmp = path.with_extension("json.tmp");
    fs::write(&tmp, body).map_err(|e| e.to_string())?;
    fs::rename(&tmp, &path).map_err(|e| {
        let _ = fs::remove_file(&tmp);
        e.to_string()
    })
}
