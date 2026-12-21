use serde::{Deserialize, Serialize};
use std::fs;
use std::path::PathBuf;
use tauri::{AppHandle, Manager};

pub const HOOK_HOST: &str = "127.0.0.1";
pub const DEFAULT_PORT: u16 = 47821;
pub const DEFAULT_DEBOUNCE_MS: u64 = 600;
pub const STALE_SESSION_SECS: u64 = 600;
pub const DEFAULT_SCALE_PERCENT: u8 = 20;

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "kebab-case")]
pub enum Platform {
    Instagram,
    Tiktok,
    Youtube,
    #[serde(other)]
    LegacyOther,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "kebab-case")]
pub enum Corner {
    BottomRight,
    BottomLeft,
    TopRight,
    TopLeft,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(default)]
pub struct AppConfig {
    pub platform: Platform,
    pub port: u16,
    pub debounce_ms: u64,
    pub stale_timeout_secs: u64,
    pub scale_percent: u8,
    pub corner: Corner,
    pub auto_scroll: bool,
    pub unmute_on_show: bool,
    pub volume: f32,
    pub playback_rate: f32,
    pub always_on_top: bool,
    pub always_open: bool,
    pub standalone_mode: bool,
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
            platform: Platform::Instagram,
            port: DEFAULT_PORT,
            debounce_ms: DEFAULT_DEBOUNCE_MS,
            stale_timeout_secs: STALE_SESSION_SECS,
            scale_percent: DEFAULT_SCALE_PERCENT,
            corner: Corner::BottomRight,
            auto_scroll: true,
            unmute_on_show: true,
            volume: 0.7,
            playback_rate: 1.0,
            always_on_top: true,
            always_open: true,
            standalone_mode: false,
            pin_to_harness: true,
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
        if self.platform == Platform::LegacyOther {
            self.platform = Platform::Instagram;
        }
        if self.port < 1024 {
            self.port = DEFAULT_PORT;
        }
        self.debounce_ms = self.debounce_ms.min(15_000);
        self.stale_timeout_secs = self.stale_timeout_secs.clamp(30, 3600);
        self.scale_percent = self.scale_percent.clamp(14, 35);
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

    pub fn target_url(&self) -> String {
        match self.platform {
            Platform::Instagram | Platform::LegacyOther => {
                "https://www.instagram.com/reels/".to_string()
            }
            Platform::Tiktok => "https://www.tiktok.com/foryou".to_string(),
            Platform::Youtube => "https://www.youtube.com/shorts".to_string(),
        }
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

pub fn webview_profile_dir(app: &AppHandle) -> PathBuf {
    let dir = app
        .path()
        .app_local_data_dir()
        .unwrap_or_else(|_| PathBuf::from(".vibescroll-profile"));
    dir.join("webview-profile")
}

pub fn load_config(app: &AppHandle) -> AppConfig {
    let path = config_path(app);
    match fs::read_to_string(&path) {
        Ok(raw) => serde_json::from_str::<AppConfig>(&raw)
            .unwrap_or_default()
            .sanitized(),
        Err(_) => AppConfig::default(),
    }
}

pub fn save_config(app: &AppHandle, cfg: &AppConfig) -> Result<(), String> {
    let path = config_path(app);
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent).map_err(|e| e.to_string())?;
    }
    let body = serde_json::to_string_pretty(cfg).map_err(|e| e.to_string())?;
    fs::write(&path, body).map_err(|e| e.to_string())
}
