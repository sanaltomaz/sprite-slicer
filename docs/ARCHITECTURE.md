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
- `canvas/canvas-renderer.ts`: Stateless 2D Canvas rendering (`renderScene`, cached `CanvasPattern` checkerboard with viewport culling, crisp `+0.5px` culled grid overlay, region boxes, labels, resize handles, and centralized `RENDER_THEME`).
- `canvas/canvas-input.ts`: Pointer, wheel, and keyboard input controller with deterministic `AbortController` cleanup.
- `canvas/canvas-preview.ts`: Facade coordinating `CanvasViewport`, `RegionEditor`, `CanvasInputController`, `renderScene`, `O(1)` alpha Summed-Area Table, `ResizeObserver`, and `requestAnimationFrame`.
- `ui/region-inspector.ts`: Top toolbar tool-mode switching (`Pan` / `Select (+)` / `Erase (-)`), `Clear Selection`, and active region `X/Y/W/H` inspector sync.
- `ui/grid-panel.ts`: Sidebar grid mode (`Cell Size` vs `Grid Count`), margins/spacing sync, `Auto-detect (Beta)` trigger, file/directory dialogs, drag-and-drop, and PNG export.

### Backend (`src-tauri/src/`)

- `slicer.rs`: Implements grid slicing (`slice_rgba_image` with `GridSliceParams`) and freeform region slicing (`slice_rgba_regions`), validates bounds (including `margin_right` / `margin_bottom`), filters `alpha == 0` tiles, and encodes PNG frames with a reusable scratch buffer and buffered `PngEncoder`.
- `detector.rs`: Implements Beta grid dimension auto-detection (`detect_grid_file`, `detect_grid_rgba`) via alpha projection and divisor fallback using raw RGBA8 slice access.
- `lib.rs`: Registers `tauri_plugin_dialog` and exposes `slice_spritesheet`, `detect_grid`, and `allow_asset_file` commands to the frontend via `tauri::generate_handler!`.
- `main.rs`: Desktop application entrypoint delegating execution to `lib::run()`.

## 4. IPC Contract

### Request Payload (`SliceConfig`)

```rust
#[derive(serde::Deserialize)]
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