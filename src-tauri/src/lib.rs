mod detector;
mod slicer;

use serde::{Deserialize, Serialize};
use std::path::PathBuf;
use tauri::Manager;

const ALLOWED_IMAGE_EXTENSIONS: &[&str] = &["png", "webp", "jpg", "jpeg", "bmp"];

#[derive(Deserialize)]
#[serde(tag = "mode", rename_all = "camelCase")]
pub enum SliceConfig {
    #[serde(rename_all = "camelCase")]
    Grid {
        image_path: String,
        output_dir: String,
        prefix: String,
        #[serde(flatten)]
        params: slicer::GridSliceParams,
    },
    #[serde(rename_all = "camelCase")]
    Regions {
        image_path: String,
        output_dir: String,
        prefix: String,
        regions: Vec<slicer::SliceRegion>,
        skip_empty: bool,
    },
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SliceResult {
    pub exported_count: u32,
    pub skipped_count: u32,
    pub output_dir: String,
}

#[tauri::command]
async fn allow_asset_file(app: tauri::AppHandle, image_path: String) -> Result<String, String> {
    let path = PathBuf::from(&image_path);
    if !path.is_file() {
        return Err(format!(
            "Spritesheet path '{}' does not exist or is not a regular file.",
            path.display()
        ));
    }

    let ext = path
        .extension()
        .and_then(|e| e.to_str())
        .map(|e| e.to_ascii_lowercase())
        .unwrap_or_default();
    if !ALLOWED_IMAGE_EXTENSIONS.contains(&ext.as_str()) {
        return Err(format!("Unsupported spritesheet file extension: '.{ext}'."));
    }

    let canonical = std::fs::canonicalize(&path).map_err(|err| {
        format!(
            "Failed to resolve spritesheet path '{}': {err}",
            path.display()
        )
    })?;

    app.asset_protocol_scope()
        .allow_file(&canonical)
        .map_err(|err| format!("Failed to grant asset protocol access: {err}"))?;

    canonical
        .to_str()
        .map(|s| s.to_string())
        .ok_or_else(|| "Spritesheet path contains non-UTF-8 characters.".to_string())
}

#[tauri::command]
async fn slice_spritesheet(config: SliceConfig) -> Result<SliceResult, String> {
    let output_dir_display = match &config {
        SliceConfig::Grid { output_dir, .. } | SliceConfig::Regions { output_dir, .. } => {
            output_dir.clone()
        }
    };

    let (exported_count, skipped_count) = tauri::async_runtime::spawn_blocking(move || {
        match config {
            SliceConfig::Grid {
                image_path,
                output_dir,
                prefix,
                params,
            } => slicer::slice_spritesheet_file(
                &PathBuf::from(&image_path),
                &PathBuf::from(&output_dir),
                &prefix,
                params,
            ),
            SliceConfig::Regions {
                image_path,
                output_dir,
                prefix,
                regions,
                skip_empty,
            } => slicer::slice_spritesheet_regions(
                &PathBuf::from(&image_path),
                &PathBuf::from(&output_dir),
                &prefix,
                &regions,
                skip_empty,
            ),
        }
    })
    .await
    .map_err(|err| format!("Slicing task failed: {err}"))??;

    Ok(SliceResult {
        exported_count,
        skipped_count,
        output_dir: output_dir_display,
    })
}

#[tauri::command]
async fn detect_grid(image_path: String) -> Result<detector::DetectedGrid, String> {
    tauri::async_runtime::spawn_blocking(move || {
        detector::detect_grid_file(&PathBuf::from(&image_path))
    })
    .await
    .map_err(|err| format!("Grid detection task failed: {err}"))?
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .invoke_handler(tauri::generate_handler![
            slice_spritesheet,
            detect_grid,
            allow_asset_file
        ])
        .run(tauri::generate_context!())
        .unwrap_or_else(|err| {
            eprintln!("Fatal error while running sprite-slicer: {err}");
        });
}
