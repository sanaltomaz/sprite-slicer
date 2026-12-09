# SPEC-0001: Pure Rust Spritesheet Slicer Engine

- **Status:** `Approved`
- **Author:** `sprite-slicer`
- **Date:** `2026-12-08`
- **Related Requirements:** `RF02`, `RF04`, `RF05` (in `docs/SPEC.md`)
- **Related ADRs:** [ADR-0003](../adr/0003-pure-rust-slicer-with-rgba8-alpha-filtering.md)

## 1. Context & Goal

Provide a deterministic, testable, and Tauri-independent Rust slicing engine (`src-tauri/src/slicer.rs`) that decodes spritesheets from disk, slices them according to grid parameters, optionally filters fully transparent tiles, and writes sequential PNG frames to disk.

## 2. Scope

### In Scope
- Decoding local images (`PNG`, `WebP`, `JPG/JPEG`, `BMP`) and normalizing to `RGBA8`.
- Grid slicing with `tile_w`, `tile_h`, `offset_x`, `offset_y`, `spacing_x`, and `spacing_y`.
- Optional filtering of tiles where all pixels have `alpha == 0` (`skip_empty`).
- Sequential PNG export (`{prefix}_{index:03}.png`) with gapless indexing.
- In-memory unit tests using synthetic `RgbaImage` buffers.

### Out of Scope
- Tauri IPC transport structs (`SliceConfig`, `SliceResult`) and async command wrappers.
- Canvas preview rendering and UI grid synchronization.

## 3. Functional & Contract Specification

### Inputs / Configuration
- `image_path: &Path` — Source image path on disk.
- `output_dir: &Path` — Destination directory for exported PNG frames.
- `prefix: &str` — Filename prefix (trimmed; must be non-empty).
- `tile_w: u32`, `tile_h: u32` — Tile dimensions in pixels (`> 0`).
- `offset_x: u32`, `offset_y: u32` — Initial top-left margin in pixels (`>= 0`).
- `spacing_x: u32`, `spacing_y: u32` — Gap between adjacent tiles in pixels (`>= 0`).
- `skip_empty: bool` — Whether to discard tiles whose pixels all have `alpha == 0`.

### Behavior & Invariants
1. **Fail-Fast Validation:** Reject `tile_w == 0 || tile_h == 0`, empty/whitespace `prefix`, and grids where no initial tile fits (`offset_x + tile_w > img_w` or `offset_y + tile_h > img_h`) before creating `output_dir`.
2. **RGBA8 Normalization:** Decode via `image::open(image_path)` and convert via `.to_rgba8()`.
3. **Overflow-Safe Stepping:** Use `checked_add` for all coordinate bounds and step increments (`tile_w + spacing_x`, `tile_h + spacing_y`).
4. **Western Reading Order:** Iterate rows (`y`) outer loop, columns (`x`) inner loop.
5. **Partial Edge Remainders:** Ignore trailing strips smaller than `tile_w` or `tile_h`.
6. **Alpha Filter & Gapless Naming:** When `skip_empty` is `true` and `sub.pixels().all(|p| p[3] == 0)`, increment `skipped_count` and do not write a file or increment `exported_count`. Otherwise write `{output_dir}/{prefix}_{exported_count:03}.png` and increment `exported_count`.

### Module Interface
- `slice_rgba_image(rgba: &RgbaImage, output_dir: &Path, prefix: &str, tile_w: u32, tile_h: u32, offset_x: u32, offset_y: u32, spacing_x: u32, spacing_y: u32, skip_empty: bool) -> Result<(u32, u32), String>`
- `slice_spritesheet_file(image_path: &Path, output_dir: &Path, prefix: &str, tile_w: u32, tile_h: u32, offset_x: u32, offset_y: u32, spacing_x: u32, spacing_y: u32, skip_empty: bool) -> Result<(u32, u32), String>`

## 4. Edge Cases & Error Handling

| Scenario | Expected Behavior | Error / Feedback |
| :--- | :--- | :--- |
| `tile_w == 0` or `tile_h == 0` | Fail fast before any disk I/O | `"Tile width and height must be greater than zero."` |
| Empty or whitespace `prefix` | Fail fast before any disk I/O | `"Export prefix must not be empty."` |
| `offset + tile > image_dim` or `u32` overflow | Fail fast without creating `output_dir` | `"Offset and tile dimensions exceed source image bounds."` |
| Right/bottom remainder `< tile` | Ignore partial remainder silently | N/A |
| `skip_empty == true` on all-transparent tile | Increment `skipped_count`; keep `_000`, `_001` gapless | N/A |
| Unreadable/corrupted image or I/O failure | Propagate descriptive context | `Err(String)` with path/cause |

## 5. Acceptance Criteria

- [ ] AC1: Basic `128x128` -> `64x64` slicing exports 4 sequential PNGs with 0 skipped.
- [ ] AC2: `skip_empty = true` discards fully transparent tiles while preserving gapless `_000.png`, `_001.png` numbering.
- [ ] AC3: `offset` and `spacing` extract exact expected pixel coordinates, and partial edge remainders are ignored.
- [ ] AC4: Invalid dimensions/bounds fail fast without creating `output_dir`.
- [ ] AC5: `cargo test` and `cargo clippy -- -D warnings` pass with zero warnings.

## 6. Traceability

- **Implementation files:** `src-tauri/src/slicer.rs`
- **Test files:** `src-tauri/src/slicer.rs` (`#[cfg(test)] mod tests`)
