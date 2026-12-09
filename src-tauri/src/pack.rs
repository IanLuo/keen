use serde::{Deserialize, Serialize};
use std::fs;
use std::path::{Path, PathBuf};
use std::time::UNIX_EPOCH;
use tauri::{AppHandle, Manager};

const EMBEDDED_PACK: &str = include_str!("../../packs/sample.json");

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Card {
    pub term: String,
    #[serde(default)]
    pub patterns: Vec<String>,
    pub bad: String,
    pub good: String,
    #[serde(default = "default_visual")]
    pub visual: String,
    #[serde(default)]
    pub gloss: Option<String>,
}

fn default_visual() -> String {
    "ink".to_string()
}

#[derive(Debug, Clone, Serialize, Deserialize)]
struct PackFile {
    #[serde(default)]
    #[allow(dead_code)]
    name: String,
    cards: Vec<Card>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PackStatus {
    pub revision: String,
    pub cards: Vec<Card>,
    pub source: String,
}

pub fn load(app: &AppHandle) -> PackStatus {
    for candidate in candidates(app) {
        match read_file(&candidate.path) {
            Ok(status) => {
                cache_pack(app, &status.cards);
                return status;
            }
            Err(err) => {
                eprintln!("keen: skip pack {}: {err}", candidate.path.display());
            }
        }
    }

    if let Some(path) = cache_path(app) {
        if let Ok(status) = read_file(&path) {
            eprintln!("keen: using cached pack");
            return status;
        }
    }

    match parse_pack(EMBEDDED_PACK, "embedded") {
        Ok(mut status) => {
            status.source = "embedded".to_string();
            status.revision = "embedded".to_string();
            eprintln!("keen: using embedded sample pack");
            status
        }
        Err(err) => {
            eprintln!("keen: embedded pack failed: {err}");
            PackStatus {
                revision: "empty".to_string(),
                cards: Vec::new(),
                source: "empty".to_string(),
            }
        }
    }
}

struct Candidate {
    path: PathBuf,
}

fn candidates(app: &AppHandle) -> Vec<Candidate> {
    let mut out = Vec::new();
    if let Ok(path) = std::env::var("KEEN_PACK") {
        out.push(Candidate {
            path: PathBuf::from(path),
        });
    }
    let dev = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../packs/sample.json");
    out.push(Candidate { path: dev });
    if let Ok(resource) = app
        .path()
        .resolve("packs/sample.json", tauri::path::BaseDirectory::Resource)
    {
        out.push(Candidate { path: resource });
    }
    out
}

fn read_file(path: &Path) -> Result<PackStatus, String> {
    let raw = fs::read_to_string(path).map_err(|err| err.to_string())?;
    let mut status = parse_pack(&raw, &path.display().to_string())?;
    status.revision = revision_of(path);
    status.source = path.display().to_string();
    Ok(status)
}

fn parse_pack(raw: &str, label: &str) -> Result<PackStatus, String> {
    let file: PackFile = serde_json::from_str(raw).map_err(|err| format!("{label}: {err}"))?;
    Ok(PackStatus {
        revision: label.to_string(),
        cards: file.cards,
        source: label.to_string(),
    })
}

fn revision_of(path: &Path) -> String {
    let modified = fs::metadata(path)
        .and_then(|meta| meta.modified())
        .ok()
        .and_then(|time| time.duration_since(UNIX_EPOCH).ok())
        .map(|dur| dur.as_millis().to_string())
        .unwrap_or_else(|| "0".to_string());
    let len = fs::metadata(path).map(|meta| meta.len()).unwrap_or(0);
    format!("{modified}:{len}")
}

fn cache_path(app: &AppHandle) -> Option<PathBuf> {
    app.path()
        .app_config_dir()
        .ok()
        .map(|dir| dir.join("pack-cache.json"))
}

fn cache_pack(app: &AppHandle, cards: &[Card]) {
    let Some(path) = cache_path(app) else {
        return;
    };
    let Some(dir) = path.parent() else {
        return;
    };
    let file = PackFile {
        name: "cache".to_string(),
        cards: cards.to_vec(),
    };
    let Ok(raw) = serde_json::to_string_pretty(&file) else {
        return;
    };
    if fs::create_dir_all(dir).is_ok() {
        let _ = fs::write(path, raw);
    }
}
