#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use base64::{engine::general_purpose::STANDARD as B64, Engine as _};
use std::sync::Mutex;
use tauri::State;
use tauri_plugin_dialog::DialogExt;

/// Files passed on the command line at launch (for example from a file association).
struct LaunchFiles(Mutex<Vec<String>>);

/// Show a native Save dialog and write the bytes to the chosen path.
/// Returns the saved path, or None when the user cancels.
#[tauri::command]
async fn save_file(
    app: tauri::AppHandle,
    name: String,
    data_base64: String,
) -> Result<Option<String>, String> {
    let bytes = B64
        .decode(data_base64.as_bytes())
        .map_err(|e| e.to_string())?;
    let picked = app
        .dialog()
        .file()
        .set_file_name(&name)
        .blocking_save_file();
    match picked {
        None => Ok(None),
        Some(fp) => {
            let p = fp.into_path().map_err(|e| e.to_string())?;
            std::fs::write(&p, &bytes).map_err(|e| e.to_string())?;
            Ok(Some(p.to_string_lossy().to_string()))
        }
    }
}

/// Read a local file chosen by the user (drag-and-drop or launch argument).
#[tauri::command]
fn read_file_base64(path: String) -> Result<String, String> {
    let bytes = std::fs::read(&path).map_err(|e| e.to_string())?;
    Ok(B64.encode(bytes))
}

/// Hand the launch files to the web app once, then clear them.
#[tauri::command]
fn take_launch_files(state: State<'_, LaunchFiles>) -> Vec<String> {
    let mut guard = state.0.lock().unwrap();
    std::mem::take(&mut *guard)
}

#[tauri::command]
fn exit_app(app: tauri::AppHandle) {
    app.exit(0);
}

fn main() {
    let launch: Vec<String> = std::env::args()
        .skip(1)
        .filter(|a| !a.starts_with('-') && std::path::Path::new(a).is_file())
        .collect();
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .manage(LaunchFiles(Mutex::new(launch)))
        .invoke_handler(tauri::generate_handler![
            save_file,
            read_file_base64,
            take_launch_files,
            exit_app
        ])
        .run(tauri::generate_context!())
        .expect("error while running Waraq");
}
