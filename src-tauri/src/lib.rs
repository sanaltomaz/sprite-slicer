mod detector;
mod slicer;

use serde::{Deserialize, Serialize};
use std::path::PathBuf;
use tauri::Manager;

const ALLOWED_IMAGE_EXTENSIONS: &[&str] = &["png", "webp", "jpg", "jpeg", "bmp"];

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SliceConfig {
    pub image_path: String,
    pub output_dir: String,
    pub prefix: String,
    pub tile_w: u32,
    pub tile_h: u32,
    pub offset_x: u32,
    pub offset_y: u32,
    #[serde(default)]
    pub margin_right: u32,
    #[serde(default)]
    pub margin_bottom: u32,
    pub spacing_x: u32,
    pub spacing_y: u32,
    pub skip_empty: bool,
    #[serde(default)]
    pub regions: Option<Vec<slicer::SliceRegion>>,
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
    let output_dir_display = config.output_dir.clone();

    let (exported_count, skipped_count) = tauri::async_runtime::spawn_blocking(move || {
        let image_path = PathBuf::from(&config.image_path);
        let output_dir = PathBuf::from(&config.output_dir);

        match config.regions {
            Some(regions) => slicer::slice_spritesheet_regions(
                &image_path,
                &output_dir,
                &config.prefix,
                &regions,
                config.skip_empty,
            ),
            None => slicer::slice_spritesheet_file(
                &image_path,
                &output_dir,
                &config.prefix,
                config.tile_w,
                config.tile_h,
                config.offset_x,
                config.offset_y,
                config.margin_right,
                config.margin_bottom,
                config.spacing_x,
                config.spacing_y,
                config.skip_empty,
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
