# SPEC-0005: Right & Bottom Margin Bounds (4-Sided Grid Padding)

- **Status:** `Implemented`
- **Author:** `sprite-slicer`
- **Date:** `2026-12-09`
- **Related Requirements:** Post-MVP (extends `RF02`, `RF03`, `RF04`, `RF05`)
- **Related ADRs:** [ADR-0002](../adr/0002-path-based-tauri-ipc-contract.md), [ADR-0003](../adr/0003-pure-rust-slicer-with-rgba8-alpha-filtering.md)

## 1. Context & Goal

Currently, `Offset X` and `Offset Y` only inset the top and left edges of the spritesheet, while the right and bottom bounds remain pinned to `img_w` and `img_h`. Spritesheets with outer padding on all four sides or unused trailing borders on the right/bottom cannot exclude those edges when slicing or computing `Grid Count` (`Rows` / `Columns`).

This specification adds `Margin Right` (`marginRight`) and `Margin Bottom` (`marginBottom`) across the Rust slicer, grid auto-detector, Tauri IPC contract, canvas preview, and sidebar UI.

## 2. Scope

### In Scope
- Add `margin_right: u32` and `margin_bottom: u32` (`#[serde(default)]` for backwards compatibility) to `SliceConfig` (`src-tauri/src/lib.rs`, `src/ipc.ts`).
- Add `margin_right: u32` and `margin_bottom: u32` to `DetectedGrid` (`src-tauri/src/detector.rs`, `src/ipc.ts`).
- Enforce effective active bounds `bound_x = img_w - margin_right` and `bound_y = img_h - margin_bottom` in `slice_rgba_image` (`src-tauri/src/slicer.rs`).
- Update `CanvasPreview` (`src/canvas-preview.ts`) and bidirectional `Cell Size` / `Grid Count` sync (`src/main.ts`) to respect `marginRight` and `marginBottom`.
- Add `Margin R` and `Margin B` numeric inputs (`min="0"`, default `0`) in the `Offset & Spacing` panel (`index.html`).
- Update `docs/ARCHITECTURE.md` and record an ADR (or update ADR-0002) for the `SliceConfig` IPC contract extension when implementing.

### Out of Scope
- Per-tile asymmetric padding or anchor alignment inside individual cells.
- Interactive drag-handles on the canvas for resizing margins directly with the mouse.

## 3. Functional & Contract Specification

### IPC & Data Contract

```rust
// src-tauri/src/lib.rs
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
}
```

- `GridConfig` in `src/canvas-preview.ts` and `SliceConfig` / `DetectedGrid` in `src/ipc.ts` gain `marginRight: number` and `marginBottom: number`.

### Behavior & Invariants

1. **Effective Active Region:**
   - `bound_x = img_w.checked_sub(margin_right)`
   - `bound_y = img_h.checked_sub(margin_bottom)`
   - Active slicing region is `[offset_x, bound_x) x [offset_y, bound_y)`.
2. **Fail-Fast Bounds Validation:**
   - Reject if `margin_right >= img_w` or `margin_bottom >= img_h`, or if `offset_x + tile_w > bound_x` or `offset_y + tile_h > bound_y`, before creating `output_dir`.
3. **Slicing & Canvas Grid Loops:**
   - `while y + tile_h <= bound_y` (outer) and `while x + tile_w <= bound_x` (inner).
   - Trailing pixels after the last complete tile before `bound_x` / `bound_y` are ignored, matching `SPEC-0001`.
4. **Bidirectional UI Sync (`src/main.ts`):**
   - `availW = Math.max(0, naturalWidth - offsetX - marginRight)`
   - `availH = Math.max(0, naturalHeight - offsetY - marginBottom)`
   - `cols = Math.max(1, Math.floor((availW + spacingX) / (tileW + spacingX)))`
   - `rows = Math.max(1, Math.floor((availH + spacingY) / (tileH + spacingY)))`
   - `tileW = Math.max(1, Math.floor((availW - (cols - 1) * spacingX) / cols))`
   - `tileH = Math.max(1, Math.floor((availH - (rows - 1) * spacingY) / rows))`
5. **Auto-Detect Integration (`src-tauri/src/detector.rs`):**
   - When an axis uses `alpha-projection`, infer trailing margin as `axis_len - (last_run.start + last_run.len)` (or `0` when using `divisor-fallback`).

## 4. Edge Cases & Error Handling

| Scenario | Expected Behavior | Error / Feedback |
| :--- | :--- | :--- |
| `margin_right == 0` and `margin_bottom == 0` | Identical to previous behavior (`bound_x = img_w`, `bound_y = img_h`) | N/A |
| `offset_x + margin_right >= img_w` | Fail fast in slicer before disk I/O | `"Offset, margin, and tile dimensions exceed source image bounds."` |
| `offset_x + tile_w > img_w - margin_right` | Fail fast in slicer; canvas renders 0 cells | `"Offset, margin, and tile dimensions exceed source image bounds."` |
| `Grid Count` mode with `marginRight > 0` | `tileW` shrinks so `cols` tiles fit inside `imgW - offsetX - marginRight` | Live canvas grid updates |

## 5. Acceptance Criteria

- [x] AC1: `slice_rgba_image` with `margin_right > 0` and `margin_bottom > 0` excludes trailing tiles/pixels beyond `img_w - margin_right` and `img_h - margin_bottom`.
- [x] AC2: Invalid `offset + margin + tile > img_dim` fails fast without creating `output_dir`.
- [x] AC3: `detect_grid_rgba` detects symmetric or asymmetric right/bottom transparent padding (`margin_right`, `margin_bottom`).
- [ ] AC4: Changing `Margin R` / `Margin B` in the UI updates `Columns`/`Rows` (in `Cell Size` mode) or `Tile W`/`Tile H` (in `Grid Count` mode) and redraws the canvas grid inside the bounded region.
- [x] AC5: `cargo test`, `cargo clippy -- -D warnings`, and `npx tsc --noEmit` pass with zero warnings/errors.

## 6. Implementation Plan

### Phase 1: Rust Core (`slicer.rs` & `detector.rs`)
1. Add `margin_right` and `margin_bottom` parameters to `slice_rgba_image` and `slice_spritesheet_file` in `src-tauri/src/slicer.rs` and add unit tests.
2. Extend `DetectedGrid` and `detect_axis` in `src-tauri/src/detector.rs` to compute trailing margin and add unit tests.

### Phase 2: IPC, UI & Canvas (`lib.rs`, `ipc.ts`, `canvas-preview.ts`, `main.ts`, `index.html`)
1. Extend `SliceConfig` in `src-tauri/src/lib.rs` and `src/ipc.ts` with `marginRight` / `marginBottom`.
2. Add `Margin R` and `Margin B` inputs in `index.html` under `Offset & Spacing`.
3. Update `CanvasPreview` (`src/canvas-preview.ts`) and `src/main.ts` (`syncFromSizeInputs`, `syncFromCountInputs`, `btnAutoDetect`, `btnExport`).

### Phase 3: Verification & Docs Sync
1. Update `docs/ARCHITECTURE.md` (and ADR if needed) for the `SliceConfig` / `DetectedGrid` IPC contract change.
2. Run `cargo clippy -- -D warnings`, `cargo test`, and `npx tsc --noEmit`.
3. Update `SPEC-0005` and `docs/specs/README.md` status to `Implemented`.

## 7. Tasks

- [x] **T1:** Add `margin_right` / `margin_bottom` bounds validation and slicing loop limits in `src-tauri/src/slicer.rs` + unit tests.
- [x] **T2:** Infer `margin_right` / `margin_bottom` in `src-tauri/src/detector.rs` + unit tests.
- [x] **T3:** Extend `SliceConfig` in `src-tauri/src/lib.rs` and `src/ipc.ts`.
- [x] **T4:** Add `Margin R` and `Margin B` inputs to `index.html` and wire them in `src/main.ts`.
- [x] **T5:** Respect `marginRight` and `marginBottom` in `CanvasPreview::recomputeCachedCells` (`src/canvas-preview.ts`).
- [x] **T6:** Update `docs/ARCHITECTURE.md` and run `cargo clippy -- -D warnings`, `cargo test`, `npx tsc --noEmit`.
- [x] **T7:** Mark `SPEC-0005` and `docs/specs/README.md` as `Implemented`.
