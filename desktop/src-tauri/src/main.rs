#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use base64::{engine::general_purpose::STANDARD as B64, Engine as _};
use serde::Serialize;
use sha2::{Digest, Sha256};
use std::fs::{self, File};
use std::io::{Read, Write};
use std::net::TcpListener;
use std::path::{Path, PathBuf};
use std::process::{Child, Command, Stdio};
use std::sync::Mutex;
use std::thread;
use std::time::{Duration, Instant};
use tauri::{AppHandle, Emitter, Manager, State};
use tauri_plugin_dialog::DialogExt;

#[cfg(windows)]
use std::os::windows::process::CommandExt;

#[cfg(windows)]
const CREATE_NO_WINDOW: u32 = 0x0800_0000;

/* ---------- Nuqta Arabic OCR: separate download, nothing bundled ---------- */

const RUNTIME_URL: &str =
    "https://github.com/ggml-org/llama.cpp/releases/download/b13880/llama-b13880-bin-win-cpu-x64.zip";
const MODEL_URL: &str =
    "https://huggingface.co/SalahALHaismawi/Nuqta-Arabic-OCR-0.8B-GGUF/resolve/main/nuqta-ocr-0.8b-Q4_K_M.gguf";
const MMPROJ_URL: &str =
    "https://huggingface.co/SalahALHaismawi/Nuqta-Arabic-OCR-0.8B-GGUF/resolve/main/nuqta-ocr-0.8b-mmproj-f16.gguf";
const MODEL_NAME: &str = "nuqta-ocr-0.8b-Q4_K_M.gguf";
const MMPROJ_NAME: &str = "nuqta-ocr-0.8b-mmproj-f16.gguf";
const MODEL_SHA256: &str = "e68f6da1531330fa499e30f4b8d240936299ee6e1e2865dd01aa8ec482960f07";
const MMPROJ_SHA256: &str = "ca24aaf3a572147676411ba661f754eeadb66aa1daf8d133dc001e556370ed41";
const MODEL_BYTES: u64 = 559_595_520;
const MMPROJ_BYTES: u64 = 204_986_688;
const RUNTIME_BYTES: u64 = 27_845_554;
const PACK_TOTAL_BYTES: u64 = MODEL_BYTES + MMPROJ_BYTES + RUNTIME_BYTES;
const SERVER_START_TIMEOUT_SECS: u64 = 180;
const PROMPT_AS_WRITTEN: &str = "Transcribe the Arabic text in this image exactly as written. Include only the diacritics (tashkeel) that are visible in the image.";
const PROMPT_BARE: &str = "Transcribe the Arabic text in this image without any diacritics.";

/// Files passed on the command line at launch (for example from a file association).
struct LaunchFiles(Mutex<Vec<String>>);

/// Managed state for the optional Nuqta engine.
#[derive(Default)]
struct NuqtaState {
    child: Mutex<Option<Child>>,
    port: Mutex<Option<u16>>,
    downloading: Mutex<bool>,
    ocr_lock: Mutex<()>,
}

#[derive(Serialize)]
struct NuqtaStatus {
    installed: bool,
    running: bool,
    dir: String,
    model_bytes: u64,
    download_bytes: u64,
}

#[derive(Serialize, Clone)]
struct NuqtaProgress {
    phase: String,
    file: String,
    downloaded: u64,
    total: u64,
    overall: u64,
    overall_total: u64,
    percent: f64,
}

struct PackFiles {
    dir: PathBuf,
    server: PathBuf,
    model: PathBuf,
    mmproj: PathBuf,
}

/* ---------- existing commands ---------- */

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
    stop_server_inner(&app);
    app.exit(0);
}

/* ---------- pack location helpers ---------- */

fn app_data(app: &AppHandle) -> Result<PathBuf, String> {
    app.path().app_data_dir().map_err(|e| e.to_string())
}

fn default_pack_dir(app: &AppHandle) -> Result<PathBuf, String> {
    Ok(app_data(app)?.join("nuqta-pack"))
}

fn override_path(app: &AppHandle) -> Result<PathBuf, String> {
    Ok(app_data(app)?.join("nuqta-pack-folder.txt"))
}

/// Folder chosen by the user, or the default download folder.
fn pack_root(app: &AppHandle) -> Result<PathBuf, String> {
    if let Ok(op) = override_path(app) {
        if let Ok(txt) = fs::read_to_string(&op) {
            let p = PathBuf::from(txt.trim());
            if p.is_dir() {
                return Ok(p);
            }
        }
    }
    default_pack_dir(app)
}

fn find_file(dir: &Path, name: &str, depth: usize) -> Option<PathBuf> {
    if depth == 0 {
        return None;
    }
    let entries = fs::read_dir(dir).ok()?;
    let mut dirs = Vec::new();
    for e in entries.flatten() {
        let p = e.path();
        if p.is_file() {
            let hit = p
                .file_name()
                .and_then(|n| n.to_str())
                .map(|n| n.eq_ignore_ascii_case(name))
                .unwrap_or(false);
            if hit {
                return Some(p);
            }
        } else if p.is_dir() {
            dirs.push(p);
        }
    }
    for d in dirs {
        if let Some(f) = find_file(&d, name, depth - 1) {
            return Some(f);
        }
    }
    None
}

fn find_ggufs(dir: &Path, out: &mut Vec<PathBuf>, depth: usize) {
    if depth == 0 {
        return;
    }
    if let Ok(entries) = fs::read_dir(dir) {
        for e in entries.flatten() {
            let p = e.path();
            if p.is_file() {
                let is_gguf = p
                    .extension()
                    .and_then(|x| x.to_str())
                    .map(|x| x.eq_ignore_ascii_case("gguf"))
                    .unwrap_or(false);
                if is_gguf {
                    out.push(p);
                }
            } else if p.is_dir() {
                find_ggufs(&p, out, depth - 1);
            }
        }
    }
}

fn lower_name(p: &Path) -> String {
    p.file_name()
        .and_then(|n| n.to_str())
        .map(|n| n.to_lowercase())
        .unwrap_or_default()
}

/// Find llama-server.exe and the two Nuqta .gguf files inside a folder.
fn pack_files_in(dir: &Path) -> Option<PackFiles> {
    if !dir.is_dir() {
        return None;
    }
    let server = find_file(dir, "llama-server.exe", 3)?;
    let mut ggufs = Vec::new();
    find_ggufs(dir, &mut ggufs, 3);
    let mmproj = ggufs.iter().find(|p| lower_name(p).contains("mmproj"))?.clone();
    let model = ggufs
        .iter()
        .filter(|p| **p != mmproj)
        .find(|p| lower_name(p).contains("nuqta"))
        .or_else(|| ggufs.iter().find(|p| **p != mmproj))?
        .clone();
    Some(PackFiles {
        dir: dir.to_path_buf(),
        server,
        model,
        mmproj,
    })
}

fn build_status(app: &AppHandle, state: &NuqtaState) -> NuqtaStatus {
    let running = {
        let mut g = state.child.lock().unwrap();
        match g.as_mut() {
            Some(c) => match c.try_wait() {
                Ok(None) => true,
                _ => {
                    *g = None;
                    false
                }
            },
            None => false,
        }
    };
    let root = pack_root(app).unwrap_or_default();
    match pack_files_in(&root) {
        Some(p) => {
            let model_bytes = fs::metadata(&p.model).map(|m| m.len()).unwrap_or(0);
            NuqtaStatus {
                installed: true,
                running,
                dir: p.dir.to_string_lossy().to_string(),
                model_bytes,
                download_bytes: PACK_TOTAL_BYTES,
            }
        }
        None => NuqtaStatus {
            installed: false,
            running,
            dir: root.to_string_lossy().to_string(),
            model_bytes: 0,
            download_bytes: PACK_TOTAL_BYTES,
        },
    }
}

/* ---------- download helpers ---------- */

fn emit_progress(
    app: &AppHandle,
    phase: &str,
    file: &str,
    downloaded: u64,
    total: u64,
    overall: u64,
    overall_total: u64,
) {
    let pct = if overall_total > 0 {
        ((overall as f64 / overall_total as f64) * 100.0).min(100.0)
    } else {
        0.0
    };
    let _ = app.emit(
        "nuqta-pack-progress",
        NuqtaProgress {
            phase: phase.to_string(),
            file: file.to_string(),
            downloaded,
            total,
            overall,
            overall_total,
            percent: pct,
        },
    );
}

#[allow(clippy::too_many_arguments)]
fn download_file(
    app: &AppHandle,
    url: &str,
    dest: &Path,
    phase: &str,
    file_label: &str,
    base_overall: u64,
    expected_size: u64,
    overall_total: u64,
    agent: &ureq::Agent,
) -> Result<(), String> {
    let part = dest.with_file_name(format!(
        "{}.part",
        dest.file_name().and_then(|n| n.to_str()).unwrap_or("download")
    ));
    let _ = fs::remove_file(&part);
    let resp = agent
        .get(url)
        .set("User-Agent", "Waraq/3.1 (offline PDF reader)")
        .call()
        .map_err(|e| format!("Could not start the download of {file_label}: {e}"))?;
    let total: u64 = resp
        .header("Content-Length")
        .and_then(|s| s.parse().ok())
        .filter(|n: &u64| *n > 0)
        .unwrap_or(expected_size);
    let mut reader = resp.into_reader();
    let mut out = File::create(&part).map_err(|e| format!("Could not write the download: {e}"))?;
    let mut buf = vec![0u8; 256 * 1024];
    let mut got: u64 = 0;
    let mut last_emit = Instant::now() - Duration::from_secs(10);
    loop {
        let n = match reader.read(&mut buf) {
            Ok(n) => n,
            Err(e) => {
                let _ = fs::remove_file(&part);
                return Err(format!("The download of {file_label} stopped: {e}"));
            }
        };
        if n == 0 {
            break;
        }
        if let Err(e) = out.write_all(&buf[..n]) {
            let _ = fs::remove_file(&part);
            return Err(format!("Could not write the download: {e}"));
        }
        got += n as u64;
        if last_emit.elapsed() > Duration::from_millis(200) {
            emit_progress(
                app,
                phase,
                file_label,
                got,
                total,
                base_overall + got.min(expected_size.max(total)),
                overall_total,
            );
            last_emit = Instant::now();
        }
    }
    let _ = out.flush();
    drop(out);
    if got == 0 {
        let _ = fs::remove_file(&part);
        return Err(format!("The download of {file_label} was empty."));
    }
    fs::rename(&part, dest).map_err(|e| format!("Could not finish the download: {e}"))?;
    emit_progress(
        app,
        phase,
        file_label,
        got,
        total.max(got),
        base_overall + expected_size.max(total.min(got)),
        overall_total,
    );
    Ok(())
}

fn sha256_matches(path: &Path, expected: &str) -> bool {
    let Ok(mut f) = File::open(path) else {
        return false;
    };
    let mut hasher = Sha256::new();
    let mut buf = [0u8; 1024 * 1024];
    loop {
        match f.read(&mut buf) {
            Ok(0) => break,
            Ok(n) => hasher.update(&buf[..n]),
            Err(_) => return false,
        }
    }
    let got = hasher.finalize();
    let hex: String = got.iter().map(|b| format!("{:02x}", b)).collect();
    hex.eq_ignore_ascii_case(expected)
}

fn extract_zip(zip_path: &Path, dest: &Path) -> Result<(), String> {
    let file = File::open(zip_path).map_err(|e| e.to_string())?;
    let mut archive = zip::ZipArchive::new(file).map_err(|e| e.to_string())?;
    for i in 0..archive.len() {
        let mut entry = archive.by_index(i).map_err(|e| e.to_string())?;
        let Some(enclosed) = entry.enclosed_name().map(|p| p.to_path_buf()) else {
            continue;
        };
        let out_path = dest.join(enclosed);
        if entry.is_dir() {
            let _ = fs::create_dir_all(&out_path);
            continue;
        }
        if let Some(parent) = out_path.parent() {
            fs::create_dir_all(parent).map_err(|e| e.to_string())?;
        }
        let mut out = File::create(&out_path).map_err(|e| e.to_string())?;
        std::io::copy(&mut entry, &mut out).map_err(|e| e.to_string())?;
    }
    Ok(())
}

/* ---------- Nuqta commands ---------- */

#[tauri::command]
fn nuqta_status(app: AppHandle, state: State<'_, NuqtaState>) -> NuqtaStatus {
    build_status(&app, &state)
}

#[tauri::command]
async fn nuqta_download_pack(app: AppHandle) -> Result<NuqtaStatus, String> {
    let app2 = app.clone();
    tauri::async_runtime::spawn_blocking(move || download_pack_blocking(app2))
        .await
        .map_err(|e| e.to_string())?
}

fn download_pack_blocking(app: AppHandle) -> Result<NuqtaStatus, String> {
    let state = app.state::<NuqtaState>();
    {
        let mut busy = state.downloading.lock().unwrap();
        if *busy {
            return Err("The Nuqta pack is already downloading.".into());
        }
        *busy = true;
    }
    let res = (|| -> Result<(), String> {
        stop_server_inner(&app);
        let dir = default_pack_dir(&app)?;
        fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
        if let Ok(op) = override_path(&app) {
            let _ = fs::remove_file(op);
        }
        let agent = ureq::AgentBuilder::new()
            .timeout_connect(Duration::from_secs(30))
            .timeout_read(Duration::from_secs(180))
            .build();
        let overall_total = PACK_TOTAL_BYTES;

        // 1. llama.cpp runtime (small zip).
        let mut base: u64 = 0;
        if find_file(&dir, "llama-server.exe", 3).is_none() {
            let zip_path = dir.join("llama-runtime.zip");
            download_file(
                &app,
                RUNTIME_URL,
                &zip_path,
                "runtime",
                "llama.cpp runtime",
                base,
                RUNTIME_BYTES,
                overall_total,
                &agent,
            )?;
            emit_progress(
                &app,
                "extract",
                "Unpacking llama.cpp runtime",
                0,
                1,
                base + RUNTIME_BYTES,
                overall_total,
            );
            extract_zip(&zip_path, &dir)?;
            let _ = fs::remove_file(&zip_path);
            if find_file(&dir, "llama-server.exe", 3).is_none() {
                return Err("The llama.cpp runtime did not contain llama-server.exe.".into());
            }
        }
        base += RUNTIME_BYTES;

        // 2. Nuqta 0.8B Q4_K_M model (~560 MB).
        let model_path = dir.join(MODEL_NAME);
        let model_ok = fs::metadata(&model_path)
            .map(|m| m.len() == MODEL_BYTES)
            .unwrap_or(false)
            && sha256_matches(&model_path, MODEL_SHA256);
        if !model_ok {
            download_file(
                &app,
                MODEL_URL,
                &model_path,
                "model",
                "Nuqta OCR model (560 MB)",
                base,
                MODEL_BYTES,
                overall_total,
                &agent,
            )?;
            emit_progress(
                &app,
                "verify",
                "Checking the Nuqta model file",
                0,
                1,
                base + MODEL_BYTES,
                overall_total,
            );
            if !sha256_matches(&model_path, MODEL_SHA256) {
                let _ = fs::remove_file(&model_path);
                return Err(
                    "The downloaded Nuqta model failed its integrity check. Try again.".into(),
                );
            }
        }
        base += MODEL_BYTES;

        // 3. Vision encoder mmproj (~205 MB, always required by Nuqta).
        let mmproj_path = dir.join(MMPROJ_NAME);
        let mmproj_ok = fs::metadata(&mmproj_path)
            .map(|m| m.len() == MMPROJ_BYTES)
            .unwrap_or(false)
            && sha256_matches(&mmproj_path, MMPROJ_SHA256);
        if !mmproj_ok {
            download_file(
                &app,
                MMPROJ_URL,
                &mmproj_path,
                "mmproj",
                "Nuqta vision encoder (205 MB)",
                base,
                MMPROJ_BYTES,
                overall_total,
                &agent,
            )?;
            emit_progress(
                &app,
                "verify",
                "Checking the vision encoder file",
                0,
                1,
                base + MMPROJ_BYTES,
                overall_total,
            );
            if !sha256_matches(&mmproj_path, MMPROJ_SHA256) {
                let _ = fs::remove_file(&mmproj_path);
                return Err(
                    "The downloaded Nuqta vision encoder failed its integrity check. Try again."
                        .into(),
                );
            }
        }
        Ok(())
    })();

    *state.downloading.lock().unwrap() = false;
    match res {
        Ok(()) => {
            emit_progress(
                &app,
                "done",
                "Nuqta pack is ready",
                1,
                1,
                PACK_TOTAL_BYTES,
                PACK_TOTAL_BYTES,
            );
            let st = app.state::<NuqtaState>();
            Ok(build_status(&app, &st))
        }
        Err(e) => {
            let _ = app.emit(
                "nuqta-pack-progress",
                NuqtaProgress {
                    phase: "error".into(),
                    file: e.clone(),
                    downloaded: 0,
                    total: 0,
                    overall: 0,
                    overall_total: PACK_TOTAL_BYTES,
                    percent: 0.0,
                },
            );
            Err(e)
        }
    }
}

#[tauri::command]
async fn nuqta_locate_pack(app: AppHandle) -> Result<Option<NuqtaStatus>, String> {
    let app2 = app.clone();
    let picked = tauri::async_runtime::spawn_blocking(move || {
        app2.dialog().file().blocking_pick_folder()
    })
    .await
    .map_err(|e| e.to_string())?;
    let Some(fp) = picked else {
        return Ok(None);
    };
    let dir = fp.into_path().map_err(|e| e.to_string())?;
    if pack_files_in(&dir).is_none() {
        return Err("That folder does not contain the Nuqta pack (llama-server.exe and the two .gguf files).".into());
    }
    stop_server_inner(&app);
    let od = app_data(&app)?;
    fs::create_dir_all(&od).map_err(|e| e.to_string())?;
    fs::write(override_path(&app)?, dir.to_string_lossy().as_bytes())
        .map_err(|e| e.to_string())?;
    let st = app.state::<NuqtaState>();
    Ok(Some(build_status(&app, &st)))
}

#[tauri::command]
fn nuqta_remove_pack(app: AppHandle) -> Result<NuqtaStatus, String> {
    stop_server_inner(&app);
    if let Ok(op) = override_path(&app) {
        if op.exists() {
            let _ = fs::remove_file(op);
        }
    }
    let dir = default_pack_dir(&app)?;
    if dir.exists() {
        fs::remove_dir_all(&dir).map_err(|e| format!("Could not remove the pack: {e}"))?;
    }
    let st = app.state::<NuqtaState>();
    Ok(build_status(&app, &st))
}

#[tauri::command]
fn nuqta_stop(app: AppHandle) {
    stop_server_inner(&app);
}

/* ---------- llama-server lifecycle ---------- */

fn stop_server_inner(app: &AppHandle) {
    let state = app.state::<NuqtaState>();
    let mut g = state.child.lock().unwrap();
    if let Some(mut c) = g.take() {
        let _ = c.kill();
        let _ = c.wait();
    }
    {
        let mut p = state.port.lock().unwrap();
        *p = None;
    }
}

fn read_log_tail(path: &Path, max_chars: usize) -> String {
    let Ok(text) = fs::read_to_string(path) else {
        return String::new();
    };
    let trimmed = text.trim();
    let count = trimmed.chars().count();
    if count <= max_chars {
        return trimmed.to_string();
    }
    trimmed.chars().skip(count - max_chars).collect()
}

fn ensure_server(app: &AppHandle) -> Result<u16, String> {
    let state = app.state::<NuqtaState>();
    let files = find_pack(app).ok_or_else(|| "The Nuqta OCR pack is not installed.".to_string())?;

    // Reuse a running engine if it is still alive and answers health checks.
    let existing_port = {
        let mut g = state.child.lock().unwrap();
        match g.as_mut() {
            Some(child) => match child.try_wait() {
                Ok(None) => *state.port.lock().unwrap(),
                _ => {
                    *g = None;
                    *state.port.lock().unwrap() = None;
                    None
                }
            },
            None => None,
        }
    };
    if let Some(port) = existing_port {
        let probe = ureq::AgentBuilder::new()
            .timeout_connect(Duration::from_secs(1))
            .timeout_read(Duration::from_secs(2))
            .build();
        if let Ok(r) = probe.get(&format!("http://127.0.0.1:{port}/health")).call() {
            if r.status() == 200 {
                return Ok(port);
            }
        }
        stop_server_inner(app);
    }

    let listener = TcpListener::bind("127.0.0.1:0").map_err(|e| e.to_string())?;
    let port = listener.local_addr().map_err(|e| e.to_string())?.port();
    drop(listener);

    let log_path = app_data(app)?.join("nuqta-server.log");
    let log = File::create(&log_path).map_err(|e| format!("Could not write the engine log: {e}"))?;

    let mut cmd = Command::new(&files.server);
    cmd.current_dir(files.server.parent().unwrap_or(&files.dir));
    cmd.arg("-m")
        .arg(&files.model)
        .arg("--mmproj")
        .arg(&files.mmproj)
        .args([
            "-c",
            "8192",
            "--image-max-tokens",
            "4096",
            "--temp",
            "0",
            "--host",
            "127.0.0.1",
            "--port",
            &port.to_string(),
            "--jinja",
            "--reasoning-budget",
            "0",
            "--alias",
            "nuqta",
        ]);
    cmd.stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::from(log));
    #[cfg(windows)]
    cmd.creation_flags(CREATE_NO_WINDOW);

    let child = cmd
        .spawn()
        .map_err(|e| format!("Could not start the Nuqta engine: {e}"))?;
    {
        let mut g = state.child.lock().unwrap();
        *g = Some(child);
        *state.port.lock().unwrap() = Some(port);
    }

    let agent = ureq::AgentBuilder::new()
        .timeout_connect(Duration::from_secs(1))
        .timeout_read(Duration::from_secs(3))
        .build();
    let start = Instant::now();
    loop {
        {
            let mut g = state.child.lock().unwrap();
            if let Some(child) = g.as_mut() {
                if let Ok(Some(status)) = child.try_wait() {
                    *g = None;
                    *state.port.lock().unwrap() = None;
                    let tail = read_log_tail(&log_path, 500);
                    let detail = if tail.is_empty() {
                        String::new()
                    } else {
                        format!(" ({tail})")
                    };
                    return Err(format!(
                        "The Nuqta engine stopped during startup: {status}.{detail}"
                    ));
                }
            }
        }
        if let Ok(resp) = agent
            .get(&format!("http://127.0.0.1:{port}/health"))
            .call()
        {
            if resp.status() == 200 {
                return Ok(port);
            }
        }
        if start.elapsed() > Duration::from_secs(SERVER_START_TIMEOUT_SECS) {
            stop_server_inner(app);
            return Err("The Nuqta engine did not start in time. Try stopping it and running OCR again.".into());
        }
        thread::sleep(Duration::from_millis(300));
    }
}

fn strip_think(text: &str) -> String {
    let mut out = String::new();
    let mut rest = text;
    while let Some(a) = rest.find("<think>") {
        out.push_str(&rest[..a]);
        match rest[a..].find("</think>") {
            Some(b) => rest = &rest[a + b + "</think>".len()..],
            None => {
                rest = "";
                break;
            }
        }
    }
    out.push_str(rest);
    out.trim().to_string()
}

#[tauri::command]
async fn nuqta_ocr(app: AppHandle, image_base64: String, mode: String) -> Result<String, String> {
    tauri::async_runtime::spawn_blocking(move || nuqta_ocr_blocking(app, image_base64, mode))
        .await
        .map_err(|e| e.to_string())?
}

fn nuqta_ocr_blocking(app: AppHandle, image_base64: String, mode: String) -> Result<String, String> {
    let state = app.state::<NuqtaState>();
    let _guard = state.ocr_lock.lock().unwrap();
    let port = ensure_server(&app)?;
    let prompt = if mode == "bare" {
        PROMPT_BARE
    } else {
        PROMPT_AS_WRITTEN
    };
    let body = serde_json::json!({
        "model": "nuqta",
        "max_tokens": 4096,
        "temperature": 0.0,
        "top_p": 1.0,
        "messages": [{
            "role": "user",
            "content": [
                { "type": "image_url", "image_url": { "url": format!("data:image/png;base64,{image_base64}") } },
                { "type": "text", "text": prompt }
            ]
        }],
        "repeat_penalty": 1.0,
        "frequency_penalty": 0.0,
        "presence_penalty": 0.0,
        "chat_template_kwargs": { "enable_thinking": false }
    });
    let agent = ureq::AgentBuilder::new()
        .timeout_connect(Duration::from_secs(5))
        .timeout_read(Duration::from_secs(900))
        .build();
    let url = format!("http://127.0.0.1:{port}/v1/chat/completions");
    let payload = body.to_string();
    match agent
        .post(&url)
        .set("Content-Type", "application/json")
        .send_string(&payload)
    {
        Ok(r) => {
            let v: serde_json::Value = r
                .into_json()
                .map_err(|e| format!("The Nuqta engine returned an invalid answer: {e}"))?;
            let content = v["choices"][0]["message"]["content"]
                .as_str()
                .or_else(|| v["choices"][0]["text"].as_str())
                .unwrap_or("")
                .to_string();
            let clean = strip_think(&content);
            if clean.is_empty() {
                return Err("The Nuqta engine returned no text.".into());
            }
            Ok(clean)
        }
        Err(ureq::Error::Status(code, r)) => {
            let txt: String = r.into_string().unwrap_or_default().chars().take(300).collect();
            Err(format!("The Nuqta engine returned error {code}: {txt}"))
        }
        Err(e) => Err(format!("The Nuqta engine request failed: {e}")),
    }
}

fn find_pack(app: &AppHandle) -> Option<PackFiles> {
    let dir = pack_root(app).ok()?;
    pack_files_in(&dir)
}

fn main() {
    let launch: Vec<String> = std::env::args()
        .skip(1)
        .filter(|a| !a.starts_with('-') && std::path::Path::new(a).is_file())
        .collect();
    let app = tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .manage(LaunchFiles(Mutex::new(launch)))
        .manage(NuqtaState::default())
        .invoke_handler(tauri::generate_handler![
            save_file,
            read_file_base64,
            take_launch_files,
            exit_app,
            nuqta_status,
            nuqta_download_pack,
            nuqta_locate_pack,
            nuqta_remove_pack,
            nuqta_ocr,
            nuqta_stop
        ])
        .build(tauri::generate_context!())
        .expect("error while building Waraq");
    app.run(|handle, event| {
        if let tauri::RunEvent::Exit = event {
            stop_server_inner(handle);
        }
    });
}
