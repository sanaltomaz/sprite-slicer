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

## 3. Module Responsibilities

### Frontend (`src/`)

- `main.ts`: Clean application entrypoint (~21 lines) that resolves DOM references and wires `CanvasPreview`, `initRegionInspector`, and `initGridPanel`.
- `dom.ts`: Typed DOM element registry (`getAppElements()`) and integer input parsing helpers (`parsePositiveInt`, `parseNonNegativeInt`).
- `grid-math.ts`: Pure layout and geometry calculations (`computeColsAndRows`, `computeTileSizeFromCounts`, `computeGridCells`, `clampRegion`) shared by the UI and canvas.
- `ipc.ts`: Typed frontend IPC service layer wrapping `@tauri-apps/api/core` `invoke("slice_spritesheet", config)` and `invoke("detect_grid", { imagePath })`.
- `canvas/viewport.ts`: Camera state (`zoom`, `panX`, `panY`), `fitToScreen`, zoom-around-point, and screen ↔ image pixel coordinate transforms.
- `canvas/region-editor.ts`: Freeform selection state (`SliceRegion[]`), active region tracking, 8-handle hit-testing, resize/move drag math, marquee draft, and point erase.
- `canvas/canvas-renderer.ts`: Stateless 2D Canvas rendering (`renderScene`, checkerboard backdrop, crisp `+0.5px` grid overlay, region boxes, labels, and resize handles).
- `canvas/canvas-preview.ts`: Facade coordinating `CanvasViewport`, `RegionEditor`, `renderScene`, `ResizeObserver`, `requestAnimationFrame`, and pointer/keyboard events.
- `ui/region-inspector.ts`: Top toolbar tool-mode switching (`Pan` / `Select (+)` / `Erase (-)`), `Clear Selection`, and active region `X/Y/W/H` inspector sync.
- `ui/grid-panel.ts`: Sidebar grid mode (`Cell Size` vs `Grid Count`), margins/spacing sync, `Auto-detect (Beta)` trigger, file/directory dialogs, drag-and-drop, and PNG export.

### Backend (`src-tauri/src/`)

- `slicer.rs`: Implements grid slicing (`slice_rgba_image`) and freeform region slicing (`slice_rgba_regions`), validates bounds (including `margin_right` / `margin_bottom`), filters `alpha == 0` tiles, and writes PNG frames.
- `detector.rs`: Implements Beta grid dimension auto-detection (`detect_grid_file`, `detect_grid_rgba`) via alpha projection and divisor fallback.
- `lib.rs`: Registers `tauri_plugin_dialog` and exposes `slice_spritesheet` and `detect_grid` commands to the frontend via `tauri::generate_handler!`.
- `main.rs`: Desktop application entrypoint delegating execution to `lib::run()`.

## 4. IPC Contract

### Request Payload (`SliceConfig`)

```rust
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
    pub margin_right: u32,
    pub margin_bottom: u32,
    pub spacing_x: u32,
    pub spacing_y: u32,
    pub skip_empty: bool,
    pub regions: Option<Vec<SliceRegion>>,
}
```

### Response Payload (`SliceResult`)

```rust
#[derive(serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SliceResult {
    pub exported_count: u32,
    pub skipped_count: u32,
    pub output_dir: String,
}
```

### Auto-Detect Payload (`DetectedGrid`)

```rust
#[derive(serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DetectedGrid {
    pub tile_w: u32,
    pub tile_h: u32,
    pub offset_x: u32,
    pub offset_y: u32,
    pub margin_right: u32,
    pub margin_bottom: u32,
    pub spacing_x: u32,
    pub spacing_y: u32,
    pub method: String,
}
```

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