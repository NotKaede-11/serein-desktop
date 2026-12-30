use crate::vault::{atomic_replace, is_link, temporary_sibling};
use std::{collections::BTreeMap, fs, io::Write, path::PathBuf};
use tauri::Manager;

fn directory(app: &tauri::AppHandle) -> Result<PathBuf, String> {
    let dir = app
        .path()
        .app_config_dir()
        .map_err(|e| e.to_string())?
        .join("snippets");
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    if is_link(&dir).map_err(|e| e.to_string())? {
        return Err("The snippets directory cannot be a link.".into());
    }
    Ok(dir)
}

fn valid(name: &str) -> bool {
    name.len() > 4
        && name.len() <= 100
        && name.ends_with(".css")
        && !name.starts_with(['.', ' '])
        && name
            .chars()
            .all(|c| c.is_alphanumeric() || " .-_".contains(c))
}

#[tauri::command]
pub fn read_snippets(app: tauri::AppHandle) -> Result<BTreeMap<String, String>, String> {
    let mut result = BTreeMap::new();
    for item in fs::read_dir(directory(&app)?)
        .map_err(|e| e.to_string())?
        .flatten()
    {
        let name = item.file_name().to_string_lossy().into_owned();
        if valid(&name)
            && !is_link(&item.path()).unwrap_or(true)
            && item
                .metadata()
                .is_ok_and(|m| m.is_file() && m.len() <= 100_000)
        {
            if let Ok(css) = fs::read_to_string(item.path()) {
                result.insert(name, css);
            }
        }
    }
    Ok(result)
}

#[tauri::command]
pub fn save_snippet(
    app: tauri::AppHandle,
    name: String,
    css: String,
    previous: Option<String>,
) -> Result<(), String> {
    if !valid(&name) || css.len() > 100_000 {
        return Err("Use a simple .css filename and at most 100 KB.".into());
    }
    let path = directory(&app)?.join(name);
    let tmp = temporary_sibling(&path).map_err(|e| e.to_string())?;
    let mut file = fs::OpenOptions::new()
        .write(true)
        .create_new(true)
        .open(&tmp)
        .map_err(|e| e.to_string())?;
    let result = (|| -> std::io::Result<()> {
        file.write_all(css.as_bytes())?;
        file.sync_all()?;
        drop(file);
        if let Some(expected) = previous {
            if is_link(&path)? || fs::read_to_string(&path)? != expected {
                return Err(std::io::Error::other(
                    "This snippet changed on disk. Reopen it before editing.",
                ));
            }
            atomic_replace(&tmp, &path).map_err(std::io::Error::other)?;
        } else {
            fs::hard_link(&tmp, &path)?;
        }
        Ok(())
    })();
    let _ = fs::remove_file(tmp);
    result.map_err(|e| e.to_string())
}

#[tauri::command]
pub fn open_snippets_folder(app: tauri::AppHandle) -> Result<(), String> {
    std::process::Command::new("explorer.exe")
        .arg(directory(&app)?)
        .spawn()
        .map(|_| ())
        .map_err(|e| e.to_string())
}
