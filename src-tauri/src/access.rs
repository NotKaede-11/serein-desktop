//! The renderer can name the current vault but cannot grant itself a new root.
use crate::{
    preferences::JsonStore,
    vault::{VaultEngine, VaultError},
};
use std::{
    path::{Path, PathBuf},
    sync::Mutex,
};
use tauri::Manager;

static ACTIVE: Mutex<Option<VaultEngine>> = Mutex::new(None);
static DROPS: Mutex<Vec<PathBuf>> = Mutex::new(Vec::new());

pub fn dropped(paths: &[PathBuf]) {
    if let Ok(mut slot) = DROPS.lock() {
        *slot = paths.to_vec();
    }
}

pub fn consume_drop(path: &str) -> Result<(), String> {
    let mut files = DROPS.lock().map_err(|_| "Drop unavailable")?;
    let i = files
        .iter()
        .position(|p| p == Path::new(path))
        .ok_or("Drop the file into Serein first")?;
    files.remove(i);
    Ok(())
}

pub fn current(path: impl AsRef<Path>) -> Result<VaultEngine, VaultError> {
    let guard = ACTIVE.lock().map_err(|_| VaultError::VaultUnavailable)?;
    let vault = guard
        .as_ref()
        .filter(|v| v.root() == path.as_ref())
        .ok_or(VaultError::VaultUnavailable)?;
    vault.check_storage()?;
    Ok(vault.clone())
}

fn grant(app: &tauri::AppHandle) -> Result<JsonStore, String> {
    Ok(JsonStore::new(
        app.path()
            .app_config_dir()
            .map_err(|e| e.to_string())?
            .join("approved-folder.json"),
    ))
}

fn folder(app: &tauri::AppHandle, path: PathBuf, local: bool) -> Result<VaultEngine, String> {
    let root = path.canonicalize().map_err(|e| e.to_string())?;
    if root != path {
        return Err("The selected folder moved. Select it again.".into());
    }
    let external = if local {
        None
    } else {
        let key = blake3::hash(root.to_string_lossy().as_bytes()).to_hex();
        Some(
            app.path()
                .local_data_dir()
                .map_err(|e| e.to_string())?
                .join("serein")
                .join("caches")
                .join(key.as_str()),
        )
    };
    let vault = VaultEngine::from_folder(root, external).map_err(|e| e.to_string())?;
    vault.check_tree().map_err(|e| e.to_string())?;
    Ok(vault)
}

pub fn activate(vault: VaultEngine) -> Result<String, String> {
    let path = vault.root().to_string_lossy().into_owned();
    *ACTIVE.lock().map_err(|_| "Vault is busy")? = Some(vault);
    dropped(&[]);
    Ok(path)
}

pub fn restore(app: &tauri::AppHandle, root: &str) -> Result<VaultEngine, String> {
    if let Ok(v) = current(root) {
        return Ok(v);
    }
    if ACTIVE.lock().map_err(|_| "Vault busy")?.is_some() {
        return Err("Select this folder again.".into());
    }
    let path = PathBuf::from(root);
    let sample = std::env::temp_dir().join("serein-synthetic-vaults");
    let vault = if sample
        .canonicalize()
        .is_ok_and(|base| path.parent() == Some(&base))
        && path.canonicalize().is_ok_and(|p| p == path)
    {
        VaultEngine::open(path).map_err(|e| e.to_string())?
    } else {
        let record = grant(app)?.load()?.value.unwrap_or_default();
        if record["root"].as_str() != Some(root) {
            return Err("Select this folder to authorize access.".into());
        }
        folder(app, path, record["local"].as_bool().unwrap_or(false))?
    };
    activate(vault.clone())?;
    Ok(vault)
}

#[tauri::command]
pub async fn choose_vault(app: tauri::AppHandle, local: bool) -> Result<Option<String>, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let Some(path) = rfd::FileDialog::new()
            .set_title("Open Markdown folder")
            .pick_folder()
        else {
            return Ok(None);
        };
        let path = path.canonicalize().map_err(|e| e.to_string())?;
        let vault = folder(&app, path.clone(), local)?;
        grant(&app)?.save(&serde_json::json!({"root":path,"local":local}))?;
        activate(vault).map(Some)
    })
    .await
    .map_err(|e| e.to_string())?
}
