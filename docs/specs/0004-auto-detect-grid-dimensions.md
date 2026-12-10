# SPEC-0004: Auto-Detect Spritesheet Grid Dimensions (Beta)

- **Status:** `Implemented` (Beta)
- **Author:** `sprite-slicer`
- **Date:** `2026-12-09`
- **Related Requirements:** Post-MVP (`Grid Auto-Detection`, complements `RF02`, `RF03`)
- **Related ADRs:** [ADR-0002](../adr/0002-path-based-tauri-ipc-contract.md), [ADR-0003](../adr/0003-pure-rust-slicer-with-rgba8-alpha-filtering.md)

## 1. Context & Goal

Manually counting pixels to discover `tileW`, `tileH`, `offsetX/Y`, and `spacingX/Y` on an unfamiliar spritesheet slows down workflow. This **Beta** feature introduces a fast, deterministic pure-Rust heuristic (`detect_grid`) that inspects an `RgbaImage` and suggests grid parameters via Tauri IPC, populating the sidebar inputs and updating the live canvas preview in one click so the user can visually verify or fine-tune the result.

## 2. Scope

### In Scope
- Pure Rust grid detection core (`src-tauri/src/detector.rs`), independent of Tauri.
- **Strategy 1 (Alpha Projection Profile):** 1D horizontal/vertical occupancy analysis (`alpha > 0`) to detect `offset`, `tile` size, and `spacing` when sprites are separated by transparent gutters.
- **Strategy 2 (Divisor & Boundary Fallback):** Periodic divisor scoring for packed or opaque sheets without transparent gutters, preferring standard tile sizes (`8, 16, 24, 32, 48, 64, 96, 128`) that divide image dimensions cleanly and align with pixel transitions.
- Async Tauri IPC command `detect_grid(image_path: String) -> Result<DetectedGrid, String>` with `camelCase` JSON serialization.
- Frontend "Auto-detect" action in the control sidebar that populates grid inputs and refreshes the canvas grid overlay.
- In-memory unit tests for synthetic spritesheets (transparent gutters, offset + spacing, packed tileset, fully transparent/invalid cases).

### Out of Scope
- Variable-size sprite atlas detection (irregular bounding boxes / texture packer JSON).
- Solid background color keying (treating non-transparent background colors as empty).

## 3. Functional & Contract Specification

### IPC & Data Contract

```rust
#[derive(Debug, Clone, PartialEq, Eq, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DetectedGrid {
    pub tile_w: u32,
    pub tile_h: u32,
    pub offset_x: u32,
    pub offset_y: u32,
    pub spacing_x: u32,
    pub spacing_y: u32,
    pub method: String, // "alpha-projection" | "divisor-fallback"
}
```

- **Tauri Command:** `detect_grid(image_path: String) -> Result<DetectedGrid, String>`
- **Frontend Wrapper (`src/ipc.ts`):** `detectGrid(imagePath: string): Promise<DetectedGrid>`

### Algorithm & Invariants

1. **1D Axis Projection (`detect_axis`):**
   - For X axis: column `x` is occupied iff `exists y: rgba.get_pixel(x, y)[3] > 0`.
   - For Y axis: row `y` is occupied iff `exists x: rgba.get_pixel(x, y)[3] > 0`.
   - Extract contiguous occupied runs `[start, end)` (`length = end - start`).
2. **Alpha Projection Mode (`>= 2` runs on an axis):**
   - `offset` = `runs[0].start`.
   - Compute `stride` = median (or mode) of `runs[i+1].start - runs[i].start` for consecutive runs.
   - Compute `max_run_len` = maximum run length (or largest run `<= stride`).
   - If `stride > max_run_len`, `tile = max_run_len` and `spacing = stride - max_run_len`; otherwise `tile = stride` and `spacing = 0`.
   - If only 1 run exists on an axis (e.g., single row/column or packed sprites without gaps), fall back to Strategy 2 for that axis.
3. **Divisor & Boundary Fallback (`divisor-fallback`):**
   - Candidate sizes: standard sizes `[64, 48, 32, 24, 16, 128, 96, 8]` plus exact divisors of `axis_len` in `[8, axis_len / 2]`.
   - Score each candidate `s` that divides `axis_len` (or leaves minimal remainder) by measuring pixel color/alpha discontinuity across grid boundaries `k * s` vs interior columns/rows, preferring standard tile sizes on ties.
4. **Invariants:**
   - Returned `tile_w > 0` and `tile_h > 0`.
   - `offset_x + tile_w <= img_w` and `offset_y + tile_h <= img_h`.
   - Deterministic output for identical input images.

## 4. Edge Cases & Error Handling

| Scenario | Expected Behavior | Error / Feedback |
| :--- | :--- | :--- |
| Image file missing or unreadable | Fail fast in `detect_grid_file` | `Err(String)` with path and cause |
| 100% transparent image (`all alpha == 0`) | Cannot infer content runs | `Err("Image is completely transparent; cannot auto-detect grid.")` |
| Very small image (`< 8x8`) | Return full image dimensions (`img_w x img_h`, `0` offset/spacing) | `Ok(DetectedGrid)` |
| Single sprite with transparent padding | `offset` = padding start, `tile` = bounding run length, `spacing = 0` | `Ok(DetectedGrid)` |
| No image loaded in UI | "Auto-detect" button disabled | N/A |

## 5. Acceptance Criteria

- [x] AC1: Synthetic `4x2` spritesheet of `32x32` tiles with `offset=(4, 8)` and `spacing=(2, 4)` detects exact `tile_w=32, tile_h=32, offset_x=4, offset_y=8, spacing_x=2, spacing_y=4`.
- [x] AC2: Packed `128x64` tileset with `32x32` adjacent tiles (no transparent gutters) detects `32x32` via fallback.
- [x] AC3: Fully transparent `64x64` image returns a descriptive `Err` without panicking.
- [ ] AC4: Clicking "Auto-detect" in the UI updates `tileW`, `tileH`, `offsetX`, `offsetY`, `spacingX`, `spacingY`, switches to `Tile Size` mode if needed, and redraws the canvas grid overlay.
- [x] AC5: `cargo test`, `cargo clippy -- -D warnings`, and `npx tsc --noEmit` pass with zero warnings/errors.

## 6. Implementation Plan

### Phase 1: Pure Rust Detector Core
1. Create `src-tauri/src/detector.rs` with `DetectedGrid`, `detect_grid_rgba`, and `detect_grid_file`.
2. Implement 1D alpha-projection run extraction and stride/tile/spacing inference.
3. Implement divisor + boundary-transition fallback for packed/opaque axes.
4. Write comprehensive unit tests in `src-tauri/src/detector.rs`.

### Phase 2: Tauri IPC & Frontend Integration
1. Register `mod detector;` and `#[tauri::command] async fn detect_grid(image_path: String)` in `src-tauri/src/lib.rs` (running on `tauri::async_runtime::spawn_blocking`).
2. Add `DetectedGrid` interface and `detectGrid(imagePath)` wrapper in `src/ipc.ts`.
3. Add an **Auto-detect** button in `index.html` and wire it in `src/main.ts` to call `detectGrid`, populate the grid inputs, sync row/col counts, and re-render the canvas preview.

### Phase 3: Verification & Spec Sync
1. Run `cargo test`, `cargo clippy -- -D warnings`, and `npx tsc --noEmit`.
2. Update `SPEC-0004` status from `Draft` to `Implemented` and sync `docs/specs/README.md`.

## 7. Tasks

- [x] **T1:** Implement `DetectedGrid` and 1D alpha-projection axis detection in `src-tauri/src/detector.rs`.
- [x] **T2:** Implement divisor/boundary fallback for packed/opaque sheets in `src-tauri/src/detector.rs`.
- [x] **T3:** Add unit tests covering transparent gutters, offset+spacing, packed tilesets, single-sprite padding, and all-transparent errors.
- [x] **T4:** Expose `detect_grid` async command in `src-tauri/src/lib.rs` and register in `generate_handler!`.
- [x] **T5:** Add `DetectedGrid` type and `detectGrid` IPC call in `src/ipc.ts`.
- [x] **T6:** Add "Auto-detect" button to `index.html` / `src/styles.css` and connect event handler in `src/main.ts`.
- [x] **T7:** Verify `cargo clippy -- -D warnings`, `cargo test`, and `npx tsc --noEmit` pass.
- [x] **T8:** Update `SPEC-0004` and `docs/specs/README.md` status to `Implemented`.

## 8. Traceability

- **Implementation files:** `src-tauri/src/detector.rs`, `src-tauri/src/lib.rs`, `src/ipc.ts`, `src/main.ts`, `index.html`, `src/styles.css`
- **Test files:** `src-tauri/src/detector.rs` (`#[cfg(test)] mod tests`)
