# SPEC-0006: Multi-Size Cell Selection Brush & Region Export

- **Status:** `Implemented`
- **Author:** `sprite-slicer`
- **Date:** `2026-12-09`
- **Related Requirements:** Post-MVP (extends `RF02`, `RF03`, `RF04`, `RF05`)
- **Related ADRs:** [ADR-0002](../adr/0002-path-based-tauri-ipc-contract.md), [ADR-0003](../adr/0003-pure-rust-slicer-with-rgba8-alpha-filtering.md)

## 1. Context & Goal

Many spritesheets mix sprite sizes on the same sheet (for example, `32x32` idle frames alongside `64x32` attack frames) or contain unwanted frames that are not 100% transparent. A single uniform grid cannot selectively capture mixed-size frames in one export pass.

This specification introduces a **Selection Brush** mode with **Select (`+`)** and **Erase (`-`)** tools. Users can click and drag on the canvas to paint cells using the active grid dimensions (`Tile W × Tile H`), change `Tile W / Tile H` (or `Offset` / `Spacing`) at any time to paint cells of a different size while preserving existing selections, remove unwanted selections with the eraser tool, and export all selected regions sequentially.

## 2. Scope

### In Scope
- Canvas interaction tools:
  - **Pan** (default navigation, or `Space + Drag` / Middle-click as before).
  - **Select Brush (`+`)**: click-and-drag snaps to the active grid (`tileW`, `tileH`, `offsetX`, `offsetY`, `spacingX`, `spacingY`) within `[offsetX, imgW - marginRight) × [offsetY, imgH - marginBottom)` and adds touched `{ x, y, w, h }` regions (deduplicated).
  - **Erase Brush (`-`)**: click-and-drag removes any selected region whose bounding box intersects the pointer/brush path, regardless of what tile size created it.
- Convenience actions: **Select All (Grid)** and **Clear Selection**, plus a live count of selected regions.
- Canvas rendering of selected regions (translucent highlight + crisp border + sequential index badge) persisted across grid-size changes.
- Rust slicer & IPC support for explicit `regions: Option<Vec<SliceRegion>>` on `SliceConfig`, exporting selected regions in order (`{prefix}_{index:03}.png`) while respecting `skip_empty`.
- In-memory Rust unit tests for `slice_regions` (mixed sizes, `skip_empty`, out-of-bounds validation).

### Out of Scope
- Freehand per-pixel alpha masking / pixel eraser.
- Resizing or dragging individual already-placed selection boxes with corner handles.

## 3. Functional & Contract Specification

### IPC & Data Contract

```rust
// src-tauri/src/slicer.rs & src-tauri/src/lib.rs
#[derive(Debug, Clone, Copy, PartialEq, Eq, serde::Deserialize, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SliceRegion {
    pub x: u32,
    pub y: u32,
    pub w: u32,
    pub h: u32,
}
```

- `SliceConfig` gains:
  ```rust
  #[serde(default)]
  pub regions: Option<Vec<SliceRegion>>,
  ```
- When `regions` is `None` (or omitted), slicing uses the standard uniform grid (`tile_w`, `tile_h`, `offset`, `margin`, `spacing`).
- When `regions` is `Some(list)`:
  - If `list` is empty, fail fast with `"No regions selected for export."`.
  - Validate every region has `w > 0`, `h > 0`, `x + w <= img_w`, `y + h <= img_h` before creating `output_dir`.
  - Crop each region in list order, applying `skip_empty` (`all(|(_, _, p)| p[3] == 0)`) and gapless sequential naming `{prefix}_{exported_count:03}.png`.

### Frontend Behavior & Invariants

1. **Tool Selection (`Pan` | `Select (+)` | `Erase (-)`):**
   - `Pan` is default on startup; `Space + Drag` or middle-mouse drag always pans regardless of active tool.
   - In `Select (+)` mode, left-click/drag maps pointer `(clientX, clientY)` to image coordinates `(imgX, imgY)`, finds the active grid cell containing `(imgX, imgY)` within active bounds, and appends `{ x, y, w: tileW, h: tileH }` if not already present (exact `(x, y, w, h)` match).
   - In `Erase (-)` mode, left-click/drag removes every selected region where `imgX >= r.x && imgX < r.x + r.w && imgY >= r.y && imgY < r.y + r.h`.
2. **Multi-Size Persistence:**
   - Changing `Tile W`, `Tile H`, `Offset`, `Margin`, or `Spacing` updates the live grid overlay for the *next* brush strokes, **without clearing** previously selected `regions`.
3. **Export Behavior:**
   - If `selectedRegions.length > 0`, `btnExport` sends `regions: selectedRegions` in `SliceConfig`.
   - If `selectedRegions.length === 0`, `btnExport` sends `regions: undefined` (standard full-grid export, preserving backwards compatibility).

## 4. Edge Cases & Error Handling

| Scenario | Expected Behavior | Error / Feedback |
| :--- | :--- | :--- |
| Pointer dragged outside image or margin bounds in `Select (+)` | Ignore out-of-bounds pointer positions | No region added |
| Dragging twice over the same grid cell in `Select (+)` | Deduplicate by `(x, y, w, h)` | No duplicate region |
| `Erase (-)` over overlapping mixed-size regions | Remove all regions containing pointer `(imgX, imgY)` | Regions removed immediately |
| `regions: Some([])` sent to Rust | Fail fast before creating `output_dir` | `"No regions selected for export."` |
| Region `x + w > img_w` or `w == 0` in Rust | Fail fast before creating `output_dir` | `"Selected region exceeds source image bounds."` |

## 5. Acceptance Criteria

- [x] AC1: `slice_rgba_regions` exports mixed-size regions (e.g., `32x32` and `64x32`) in order with gapless `{prefix}_{index:03}.png` numbering and `skip_empty` support.
- [x] AC2: Empty `regions` or out-of-bounds `SliceRegion` fails fast without creating `output_dir`.
- [ ] AC3: In the UI, `Select (+)` paints grid cells on click-and-drag, changing `Tile W/H` preserves existing selections and allows painting a different size, and `Erase (-)` removes selected regions on click-and-drag.
- [x] AC4: `cargo test`, `cargo clippy -- -D warnings`, and `npx tsc --noEmit` pass with zero warnings/errors.

## 6. Implementation Plan

### Phase 1: Rust Region Slicing & IPC
1. Add `SliceRegion` and `slice_rgba_regions` / `slice_spritesheet_regions` in `src-tauri/src/slicer.rs` + unit tests.
2. Extend `SliceConfig` in `src-tauri/src/lib.rs` with `#[serde(default)] pub regions: Option<Vec<SliceRegion>>` and dispatch to region slicing when `Some`.

### Phase 2: Canvas Selection Brush & UI
1. Add `SliceRegion` and `regions?: SliceRegion[]` to `src/ipc.ts`.
2. Extend `CanvasPreview` (`src/canvas-preview.ts`) with `ToolMode` (`"pan" | "select" | "erase"`), pointer brush hit-testing, selected-region rendering, and `onSelectionChange` callback.
3. Add Brush Tool controls (`Pan`, `Select (+)`, `Erase (-)`, `Select All`, `Clear`, and selected count badge) to `index.html`, `src/styles.css`, and `src/main.ts`.

### Phase 3: Verification & Spec Sync
1. Run `cargo clippy -- -D warnings`, `cargo test`, and `npx tsc --noEmit`.
2. Update `SPEC-0006` and `docs/specs/README.md` status to `Implemented`.

## 7. Tasks

- [x] **T1:** Add `SliceRegion` and `slice_rgba_regions` in `src-tauri/src/slicer.rs` + unit tests for mixed sizes, `skip_empty`, and bounds errors.
- [x] **T2:** Extend `SliceConfig` in `src-tauri/src/lib.rs` and `src/ipc.ts` with optional `regions`.
- [x] **T3:** Implement `ToolMode` (`pan`, `select`, `erase`), pointer brush painting/erasing, and selection overlay rendering in `src/canvas-preview.ts`.
- [x] **T4:** Add Brush Tool UI controls (`Pan`, `Select (+)`, `Erase (-)`, `Select All`, `Clear`, counter) in `index.html`, `src/styles.css`, and `src/main.ts`.
- [x] **T5:** Verify `cargo clippy -- -D warnings`, `cargo test`, and `npx tsc --noEmit` pass.
- [x] **T6:** Update `SPEC-0006` and `docs/specs/README.md` status to `Implemented`.
