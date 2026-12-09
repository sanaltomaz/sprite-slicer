# Architecture Overview

## 1. High-Level Data Flow

```text
+-----------------------------------+       invoke("slice_spritesheet", SliceConfig)       +-----------------------------------+
|         Frontend (WebView)        | ---------------------------------------------------> |          Backend (Rust)           |
|                                   |                                                      |                                   |
|  - Native File Dialog (path)      |                                                      |  - Reads image directly from disk |
|  - HTML5 <canvas> Grid Preview    |                                                      |  - Crops sub-images via `image`   |
|  - Zoom / Pan & Grid Math         | <--------------------------------------------------- |  - Filters alpha == 0 tiles       |
+-----------------------------------+               Result<SliceResult, String>            |  - Writes PNGs to output_dir      |
                                                                                           +-----------------------------------+
```

2. Core Architectural Decisions

    Path-Based IPC (Zero Buffer Serialization): The WebView never sends Base64 strings or byte arrays over the Tauri IPC bridge. It passes only the file path (image_path) and numeric grid parameters. Rust reads the file directly from disk, avoiding serialization overhead and memory duplication.

    Pure Core Logic (slicer.rs): Image decoding, boundary math, transparency checks, and file I/O are isolated from Tauri's #[tauri::command] wrapper so the slicing engine can be tested independently with cargo test.

    Pixel-Accurate Canvas Rendering: The preview canvas disables image smoothing (imageSmoothingEnabled = false) and applies a +0.5px coordinate offset when stroking 1px grid lines to prevent subpixel anti-aliasing.

3. Module Responsibilities
Frontend (src/)

    canvas-preview.ts: Manages viewport state (zoom scale and pan offsets), draws the checkerboard transparency background, renders the source image at nearest-neighbor scale, and overlays the slicing grid in real time.

    main.ts: Synchronizes UI inputs (Cell Size vs. Grid Count, offsets, spacing), handles native file/directory dialogs via @tauri-apps/plugin-dialog, and delegates slicing via the typed IPC service.

    ipc.ts: Typed frontend IPC service layer wrapping @tauri-apps/api/core invoke("slice_spritesheet", config) calls.

Backend (src-tauri/src/)

    slicer.rs: Implements the slicing loop, validates tile dimensions against image bounds, checks whether all pixels in a sub-image have alpha == 0, and writes valid tiles as PNG files.

    lib.rs: Registers tauri_plugin_dialog and exposes slice_spritesheet to the frontend via tauri::generate_handler!.

    main.rs: Desktop application entrypoint delegating execution to lib::run().

4. IPC Contract
Request Payload (SliceConfig)
Rust

#[derive(serde::Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SliceConfig {
    pub image_path: String,
    pub output_dir: String,
    pub prefix: String,
    pub tile_w: u32,
    pub tile_h: u32,
    pub offset_x: u32,
    pub offset_y: u32,
    pub spacing_x: u32,
    pub spacing_y: u32,
    pub skip_empty: bool,
}

Response Payload (SliceResult)
Rust

#[derive(serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SliceResult {
    pub exported_count: u32,
    pub skipped_count: u32,
    pub output_dir: String,
}

5. Slicing Pipeline (slicer.rs)

    Validate Parameters: Ensure tile_w > 0 and tile_h > 0.

    Decode Image: Open image_path via image::open() and convert to RGBA8 to guarantee uniform 4-channel pixel inspection.

    Bounds Check: Verify that at least one tile fits (offset_x + tile_w <= img_w and offset_y + tile_h <= img_h).

    Iterate & Crop: Step y by tile_h + spacing_y and x by tile_w + spacing_x, extracting each sub-region with imageops::crop_imm.

    Alpha Filter: If skip_empty is enabled, skip tiles where sub_img.pixels().all(|p| p[3] == 0) and increment skipped_count.

    Persist Output: Write non-empty tiles to {output_dir}/{prefix}_{exported_count:03}.png and increment exported_count.

6. Error Handling & Edge Cases

    Invalid Dimensions: Returns Err("Tile width and height must be greater than zero.") before attempting any disk I/O.

    Out-of-Bounds Offset: Returns Err("Offset and tile dimensions exceed source image bounds.") if zero tiles fit within the image.

    Corrupted or Unsupported Files: Propagates descriptive decoding errors from the image crate (image::ImageError) mapped to user-readable String messages.

    Filesystem Failures: Ensures output_dir is created recursively (std::fs::create_dir_all) and surfaces permission or disk-full errors immediately without partial silent failures.