use serde::{Deserialize, Serialize};
use std::fs;
use std::path::PathBuf;

pub const DEFAULT_HOTKEY: &str = "CommandOrControl+Shift+K";

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Settings {
    pub hotkey: String,
    pub always_on_top: bool,
    pub user_moved: bool,
    pub x: Option<f64>,
    pub y: Option<f64>,
}

impl Default for Settings {
    fn default() -> Self {
        Self {
            hotkey: DEFAULT_HOTKEY.to_string(),
            always_on_top: false,
            user_moved: false,
            x: None,
            y: None,
        }
    }
}

pub fn config_file(dir: &std::path::Path) -> PathBuf {
    dir.join("keen.json")
}

pub fn load_or_create(dir: &std::path::Path) -> Settings {
    let path = config_file(dir);
    if let Ok(raw) = fs::read_to_string(&path) {
        if let Ok(settings) = serde_json::from_str::<Settings>(&raw) {
            return settings;
        }
        eprintln!("keen: could not parse {}; using defaults", path.display());
    }
    let settings = Settings::default();
    if let Err(err) = save(dir, &settings) {
        eprintln!("keen: could not write default config: {err}");
    }
    settings
}

pub fn save(dir: &std::path::Path, settings: &Settings) -> Result<(), String> {
    fs::create_dir_all(dir).map_err(|err| err.to_string())?;
    let raw = serde_json::to_string_pretty(settings).map_err(|err| err.to_string())?;
    fs::write(config_file(dir), raw + "\n").map_err(|err| err.to_string())
}
