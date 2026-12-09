//! Focus and selection on macOS.
//!
//! Summon reads the focused element's selected text (AXSelectedText). It does
//! not read or watch the clipboard. An empty selection stays empty so the
//! user can type or press ⌘V themselves.

#[cfg(target_os = "macos")]
use std::process::Command;

#[derive(Debug, Clone)]
pub struct Front {
    pub pid: u32,
    pub bundle_id: String,
    pub name: String,
    pub selection: String,
}

impl Front {
    pub fn empty() -> Self {
        Self {
            pid: 0,
            bundle_id: String::new(),
            name: String::new(),
            selection: String::new(),
        }
    }
}

#[derive(Debug, Clone)]
pub struct PriorApp {
    pub pid: u32,
    pub bundle_id: String,
    pub name: String,
}

pub fn capture_front() -> Front {
    #[cfg(target_os = "macos")]
    {
        capture_front_macos()
    }
    #[cfg(not(target_os = "macos"))]
    {
        Front::empty()
    }
}

pub fn activate_self() {
    #[cfg(target_os = "macos")]
    {
        let pid = std::process::id();
        let script = format!(
            "tell application \"System Events\" to set frontmost of the first process whose unix id is {pid} to true"
        );
        if let Err(err) = osascript(&script) {
            eprintln!("keen: focus steal failed: {err}");
        }
    }
}

pub fn restore(prior: &PriorApp) {
    #[cfg(target_os = "macos")]
    {
        if is_bundle_id(&prior.bundle_id) {
            let script = format!("tell application id \"{}\" to activate", prior.bundle_id);
            if osascript(&script).is_ok() {
                return;
            }
        }
        if !prior.name.is_empty() && prior.name.len() < 200 {
            let script = format!(
                "tell application {} to activate",
                applescript_string(&prior.name)
            );
            if let Err(err) = osascript(&script) {
                eprintln!("keen: focus restore failed for pid {}: {err}", prior.pid);
            }
        }
    }
    #[cfg(not(target_os = "macos"))]
    {
        let _ = (prior.pid, &prior.bundle_id, &prior.name);
    }
}

pub fn paste_keystroke() {
    #[cfg(target_os = "macos")]
    {
        // Clipboard was already set by the caller. This only presses ⌘V.
        if let Err(err) =
            osascript("tell application \"System Events\" to keystroke \"v\" using command down")
        {
            eprintln!("keen: paste-back keystroke failed: {err}");
        }
    }
}

#[cfg(target_os = "macos")]
fn capture_front_macos() -> Front {
    // Record separator keeps multi-line selections intact.
    let script = r#"tell application "System Events"
  set p to first application process whose frontmost is true
  set uid to unix id of p
  set bid to ""
  try
    set bid to bundle identifier of p
  end try
  set pname to name of p
  set sel to ""
  try
    tell p
      set el to value of attribute "AXFocusedUIElement"
      set sel to value of attribute "AXSelectedText" of el
    end tell
  end try
  set rs to ASCII character 30
  return (uid as text) & rs & bid & rs & pname & rs & sel
end tell"#;
    match osascript(script) {
        Ok(raw) => parse_front(&raw),
        Err(err) => {
            eprintln!("keen: selection read failed ({err}); opening empty");
            Front::empty()
        }
    }
}

#[cfg(target_os = "macos")]
fn parse_front(raw: &str) -> Front {
    let raw = raw.strip_suffix('\n').unwrap_or(raw);
    let mut parts = raw.splitn(4, '\u{1e}');
    let pid = parts.next().unwrap_or("").trim().parse().unwrap_or(0);
    let bundle_id = parts.next().unwrap_or("").trim().to_string();
    let name = parts.next().unwrap_or("").trim().to_string();
    let selection = parts.next().unwrap_or("").to_string();
    Front {
        pid,
        bundle_id,
        name,
        selection,
    }
}

#[cfg(target_os = "macos")]
fn is_bundle_id(value: &str) -> bool {
    let mut chars = value.chars();
    let Some(first) = chars.next() else {
        return false;
    };
    if !first.is_ascii_alphanumeric() || value.len() > 200 {
        return false;
    }
    value
        .chars()
        .all(|ch| ch.is_ascii_alphanumeric() || ch == '.' || ch == '-')
}

#[cfg(target_os = "macos")]
fn applescript_string(value: &str) -> String {
    format!("\"{}\"", value.replace('\\', "\\\\").replace('"', "\\\""))
}

#[cfg(target_os = "macos")]
fn osascript(script: &str) -> Result<String, String> {
    let output = Command::new("osascript")
        .arg("-e")
        .arg(script)
        .output()
        .map_err(|err| err.to_string())?;
    if !output.status.success() {
        return Err(String::from_utf8_lossy(&output.stderr).trim().to_string());
    }
    Ok(String::from_utf8_lossy(&output.stdout).to_string())
}
