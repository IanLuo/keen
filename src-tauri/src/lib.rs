mod macos;
mod pack;
mod settings;
mod summon;

use macos::PriorApp;
use settings::{Settings, DEFAULT_HOTKEY};
use std::sync::Mutex;
use std::time::Duration;
use summon::{selection_or_empty, SummonChoice};
use tauri::menu::{CheckMenuItem, Menu, MenuEvent, PredefinedMenuItem, Submenu};
#[cfg(target_os = "macos")]
use tauri::RunEvent;
use tauri::{
    AppHandle, Emitter, LogicalPosition, LogicalSize, Manager, PhysicalPosition, WebviewWindow,
    WindowEvent,
};
use tauri_plugin_clipboard_manager::ClipboardExt;
use tauri_plugin_global_shortcut::{GlobalShortcutExt, ShortcutState};

struct KeenState {
    settings: Mutex<Settings>,
    config_dir: Mutex<Option<std::path::PathBuf>>,
    prior: Mutex<Option<PriorApp>>,
    /// Last position we placed programmatically, in physical pixels.
    expected: Mutex<Option<(i32, i32)>>,
    pin: Mutex<Option<CheckMenuItem<tauri::Wry>>>,
}

#[derive(Clone, serde::Serialize)]
#[serde(rename_all = "camelCase")]
struct SummonEvent {
    mode: String,
    text: String,
}

pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_clipboard_manager::init())
        .manage(KeenState {
            settings: Mutex::new(Settings::default()),
            config_dir: Mutex::new(None),
            prior: Mutex::new(None),
            expected: Mutex::new(None),
            pin: Mutex::new(None),
        })
        .plugin(
            tauri_plugin_global_shortcut::Builder::new()
                .with_handler(|app, _shortcut, event| {
                    if event.state == ShortcutState::Pressed {
                        summon(app);
                    }
                })
                .build(),
        )
        .setup(|app| {
            #[cfg(target_os = "macos")]
            app.set_activation_policy(tauri::ActivationPolicy::Regular);

            let config_dir = app
                .path()
                .app_config_dir()
                .unwrap_or_else(|_| std::path::PathBuf::from("."));
            let mut settings = settings::load_or_create(&config_dir);
            if let Ok(override_hotkey) = std::env::var("KEEN_HOTKEY") {
                if !override_hotkey.trim().is_empty() {
                    settings.hotkey = override_hotkey;
                }
            }
            {
                let state = app.state::<KeenState>();
                *lock(&state.settings) = settings.clone();
                *lock(&state.config_dir) = Some(config_dir.clone());
            }
            eprintln!(
                "keen: config {}",
                settings::config_file(&config_dir).display()
            );

            install_menu(app.handle(), &settings)?;
            let window = app
                .get_webview_window("main")
                .ok_or_else(|| anyhow_string("main window missing"))?;
            let _ = window.set_fullscreen(false);
            let _ = window.set_maximizable(false);
            let _ = window.set_always_on_top(settings.always_on_top);
            place_window(&window, app.handle(), true);
            remember_prior(app.handle());
            let _ = window.show();
            let _ = window.set_focus();
            macos::activate_self();
            register_hotkey(app.handle(), &settings.hotkey);
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![pack_status, dismiss])
        .on_window_event(|window, event| match event {
            WindowEvent::CloseRequested { api, .. } => {
                api.prevent_close();
                let _ = window.hide();
            }
            WindowEvent::Moved(position) => remember_move(window, *position),
            WindowEvent::Focused(true) => {
                if window.is_fullscreen().unwrap_or(false) {
                    let _ = window.set_fullscreen(false);
                }
            }
            _ => {}
        })
        .build(tauri::generate_context!())
        .expect("failed to build Keen")
        .run(|app, event| {
            // Dock click. Reopen exists only on macOS.
            #[cfg(target_os = "macos")]
            if let RunEvent::Reopen { .. } = event {
                if let Some(window) = app.get_webview_window("main") {
                    place_window(&window, app, false);
                    let _ = window.show();
                    let _ = window.set_focus();
                    macos::activate_self();
                    let _ = app.emit(
                        "keen-summon",
                        SummonEvent {
                            mode: "refocus".into(),
                            text: String::new(),
                        },
                    );
                }
            }
            #[cfg(not(target_os = "macos"))]
            let _ = (app, event);
        });
}

fn anyhow_string(message: &str) -> Box<dyn std::error::Error> {
    Box::new(std::io::Error::new(std::io::ErrorKind::Other, message))
}

fn lock<T>(mutex: &Mutex<T>) -> std::sync::MutexGuard<'_, T> {
    mutex.lock().unwrap_or_else(|err| err.into_inner())
}

fn install_menu(app: &AppHandle, settings: &Settings) -> tauri::Result<()> {
    let pin = CheckMenuItem::with_id(
        app,
        "always-on-top",
        "Always on Top",
        true,
        settings.always_on_top,
        Some("CmdOrCtrl+Shift+T"),
    )?;
    *lock(&app.state::<KeenState>().pin) = Some(pin.clone());

    let app_menu = Submenu::with_items(
        app,
        "Keen",
        true,
        &[
            &PredefinedMenuItem::about(app, None, None)?,
            &PredefinedMenuItem::separator(app)?,
            &pin,
            &PredefinedMenuItem::separator(app)?,
            &PredefinedMenuItem::hide(app, None)?,
            &PredefinedMenuItem::hide_others(app, None)?,
            &PredefinedMenuItem::separator(app)?,
            &PredefinedMenuItem::quit(app, None)?,
        ],
    )?;
    // Edit menu is what makes ⌘V / ⌘C / ⌘A / ⌘Z work in the macOS webview.
    let edit_menu = Submenu::with_items(
        app,
        "Edit",
        true,
        &[
            &PredefinedMenuItem::undo(app, None)?,
            &PredefinedMenuItem::redo(app, None)?,
            &PredefinedMenuItem::separator(app)?,
            &PredefinedMenuItem::cut(app, None)?,
            &PredefinedMenuItem::copy(app, None)?,
            &PredefinedMenuItem::paste(app, None)?,
            &PredefinedMenuItem::select_all(app, None)?,
        ],
    )?;
    let menu = Menu::with_items(app, &[&app_menu, &edit_menu])?;
    app.set_menu(menu)?;
    app.on_menu_event(|app, event| on_menu(app, event));
    Ok(())
}

fn on_menu(app: &AppHandle, event: MenuEvent) {
    if event.id().as_ref() != "always-on-top" {
        return;
    }
    let state = app.state::<KeenState>();
    let Some(pin) = lock(&state.pin).clone() else {
        return;
    };
    // The menu item flips itself before this event. Read that state; don't flip again.
    let checked = pin.is_checked().unwrap_or(false);
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.set_always_on_top(checked);
    }
    let mut settings = lock(&state.settings).clone();
    settings.always_on_top = checked;
    *lock(&state.settings) = settings.clone();
    let dir = lock(&state.config_dir).clone();
    if let Some(dir) = dir {
        if let Err(err) = settings::save(&dir, &settings) {
            eprintln!("keen: could not save always-on-top: {err}");
        }
    }
}

fn register_hotkey(app: &AppHandle, hotkey: &str) {
    let shortcut = if hotkey.trim().is_empty() {
        DEFAULT_HOTKEY
    } else {
        hotkey
    };
    match app.global_shortcut().register(shortcut) {
        Ok(()) => eprintln!("keen: hotkey {shortcut}"),
        Err(err) => {
            eprintln!("keen: hotkey {shortcut} failed: {err}");
            if shortcut != DEFAULT_HOTKEY {
                match app.global_shortcut().register(DEFAULT_HOTKEY) {
                    Ok(()) => eprintln!("keen: fell back to {DEFAULT_HOTKEY}"),
                    Err(fallback) => eprintln!("keen: default hotkey failed: {fallback}"),
                }
            }
        }
    }
}

fn summon(app: &AppHandle) {
    let Some(window) = app.get_webview_window("main") else {
        return;
    };
    let front = macos::capture_front();
    let ours = std::process::id();
    let visible = window.is_visible().unwrap_or(false);
    let choice = selection_or_empty(&front.selection, front.pid == ours, visible);
    if matches!(choice, SummonChoice::Refocus) {
        let _ = window.show();
        let _ = window.unminimize();
        let _ = window.set_focus();
        macos::activate_self();
        let _ = app.emit(
            "keen-summon",
            SummonEvent {
                mode: "refocus".into(),
                text: String::new(),
            },
        );
        return;
    }

    if front.pid != 0 && front.pid != ours {
        *lock(&app.state::<KeenState>().prior) = Some(PriorApp {
            pid: front.pid,
            bundle_id: front.bundle_id.clone(),
            name: front.name.clone(),
        });
    }

    place_window(&window, app, false);
    let _ = window.show();
    let _ = window.unminimize();
    let _ = window.set_focus();
    macos::activate_self();

    let (mode, text) = match choice {
        SummonChoice::Inject(text) => ("inject", text),
        SummonChoice::Empty | SummonChoice::Refocus => ("empty", String::new()),
    };
    let _ = app.emit(
        "keen-summon",
        SummonEvent {
            mode: mode.into(),
            text,
        },
    );
}

fn remember_prior(app: &AppHandle) {
    let front = macos::capture_front();
    if front.pid != 0 && front.pid != std::process::id() {
        *lock(&app.state::<KeenState>().prior) = Some(PriorApp {
            pid: front.pid,
            bundle_id: front.bundle_id,
            name: front.name,
        });
    }
}

fn place_window(window: &WebviewWindow, app: &AppHandle, startup: bool) {
    let Some(monitor) = window
        .current_monitor()
        .ok()
        .flatten()
        .or_else(|| window.primary_monitor().ok().flatten())
    else {
        return;
    };
    let scale = monitor.scale_factor();
    let area = monitor.work_area();
    let origin_x = area.position.x as f64 / scale;
    let origin_y = area.position.y as f64 / scale;
    let screen_w = area.size.width as f64 / scale;
    let screen_h = area.size.height as f64 / scale;
    let max_w = (screen_w / 2.0).min(640.0).max(320.0);
    let max_h = (screen_h / 2.0).max(220.0);
    let _ = window.set_max_size(Some(LogicalSize::new(max_w, max_h)));
    let _ = window.set_maximizable(false);
    if window.is_fullscreen().unwrap_or(false) {
        let _ = window.set_fullscreen(false);
    }

    let outer = window
        .outer_size()
        .unwrap_or(tauri::PhysicalSize::new(600, 320));
    let mut width = outer.width as f64 / scale;
    let mut height = outer.height as f64 / scale;
    if width > max_w {
        width = max_w;
    }
    if height > max_h {
        height = max_h;
    }
    if startup {
        let preferred = 600.0_f64.min(max_w);
        if (width - preferred).abs() > 1.0 {
            width = preferred;
        }
    }
    let _ = window.set_size(LogicalSize::new(width, height));

    let state = app.state::<KeenState>();
    let settings = lock(&state.settings).clone();
    let parked = settings.user_moved
        && settings.x.is_some()
        && settings.y.is_some()
        && settings
            .x
            .zip(settings.y)
            .is_some_and(|(x, y)| point_on_a_monitor(app, x, y));
    let (x, y) = if parked {
        (
            settings.x.unwrap_or(origin_x),
            settings.y.unwrap_or(origin_y),
        )
    } else {
        let y_offset = (screen_h * 0.07).clamp(24.0, 120.0);
        (origin_x + (screen_w - width) / 2.0, origin_y + y_offset)
    };

    let physical_x = (x * scale).round() as i32;
    let physical_y = (y * scale).round() as i32;
    *lock(&state.expected) = Some((physical_x, physical_y));
    let _ = window.set_position(LogicalPosition::new(x, y));
}

fn point_on_a_monitor(app: &AppHandle, x: f64, y: f64) -> bool {
    let Ok(monitors) = app.available_monitors() else {
        return true;
    };
    if monitors.is_empty() {
        return true;
    }
    monitors.iter().any(|monitor| {
        let scale = monitor.scale_factor();
        let area = monitor.work_area();
        let left = area.position.x as f64 / scale;
        let top = area.position.y as f64 / scale;
        let right = left + area.size.width as f64 / scale;
        let bottom = top + area.size.height as f64 / scale;
        x >= left - 40.0 && x < right && y >= top - 40.0 && y < bottom
    })
}

fn remember_move(window: &tauri::Window, position: PhysicalPosition<i32>) {
    let app = window.app_handle();
    let state = app.state::<KeenState>();
    if let Some((x, y)) = *lock(&state.expected) {
        if (position.x - x).abs() < 16 && (position.y - y).abs() < 16 {
            return;
        }
    }
    let scale = window.scale_factor().unwrap_or(1.0);
    let logical_x = position.x as f64 / scale;
    let logical_y = position.y as f64 / scale;
    let mut settings = lock(&state.settings).clone();
    settings.user_moved = true;
    settings.x = Some(logical_x);
    settings.y = Some(logical_y);
    *lock(&state.settings) = settings.clone();
    *lock(&state.expected) = Some((position.x, position.y));
    let dir = lock(&state.config_dir).clone();
    if let Some(dir) = dir {
        if let Err(err) = settings::save(&dir, &settings) {
            eprintln!("keen: could not save window position: {err}");
        }
    }
}

#[tauri::command]
fn pack_status(app: AppHandle) -> pack::PackStatus {
    pack::load(&app)
}

#[tauri::command]
fn dismiss(
    app: AppHandle,
    window: WebviewWindow,
    mode: String,
    text: String,
    replace_selection: bool,
) -> Result<(), String> {
    if mode == "commit" {
        if let Err(err) = app.clipboard().write_text(text) {
            eprintln!("keen: clipboard write failed: {err}");
        }
    }
    let _ = window.hide();
    let prior = lock(&app.state::<KeenState>().prior).clone();
    let replace = mode == "commit" && replace_selection;
    if let Some(prior) = prior {
        std::thread::spawn(move || {
            macos::restore(&prior);
            if replace {
                std::thread::sleep(Duration::from_millis(140));
                macos::paste_keystroke();
            }
        });
    }
    Ok(())
}
