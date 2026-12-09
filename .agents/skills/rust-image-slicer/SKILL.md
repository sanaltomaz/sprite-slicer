---
name: rust-image-slicer
description: Pure Rust spritesheet slicing architecture, RGBA8 alpha-channel transparency filtering, safe integer boundary arithmetic, and in-memory unit testing patterns using the image crate in sprite-slicer.
---

# Skill: rust-image-slicer

## 1. When to Trigger This Skill
Trigger this skill whenever a task involves:
- Implementing or maintaining slicing logic in `src-tauri/src/slicer.rs`.
- Manipulating pixel buffers, cropping regions, converting formats, or writing PNGs using the `image` crate.
- Grid calculation rules, `offset`, `spacing`, bounds validation, or transparency detection (`alpha == 0`).
- Creating or running unit tests for the slicing engine with `cargo test`.

---

## 2. Inviolable Architectural Rules

1. **Complete Decoupling from Tauri:**
   - The `slicer.rs` module must **not** import `tauri::*` or know about IPC transport structs (`SliceConfig`, `SliceResult`).
   - It must accept only standard Rust types (`&Path`, `&str`, `u32`, `bool`) and `image` crate buffers (`&RgbaImage`), allowing the slicing engine to be tested and reused without spinning up the desktop runtime.

2. **Normalization to `RGBA8`:**
   - Every `DynamicImage` loaded from disk must be converted via `.to_rgba8()` before processing.
   - This guarantees a uniform 4-byte-per-pixel layout (`[R, G, B, A]`) with the Alpha channel always at index `3`, regardless of whether the source is RGB without transparency, indexed palette (PNG-8), or grayscale.

3. **Overflow-Safe Arithmetic (`checked_*` / `saturating_*`):**
   - User-provided inputs may contain extreme values (e.g., `offset_x = u32::MAX` or `tile_w + spacing_x` overflowing `u32`).
   - All coordinate additions and iteration steps must use `checked_add` or `saturating_add` to prevent integer overflow panics in debug builds and silent wrap-around in release builds.

4. **Clean Handling of Edge Remainders (Partial Tiles):**
   - Only complete tiles that fit entirely within the image dimensions (`x + tile_w <= img_w` and `y + tile_h <= img_h`) must be extracted. Residual strips smaller than `tile_w` or `tile_h` on the right and bottom edges must be ignored without error.

5. **No `unwrap()` / `panic!` in Production Flow:**
   - Any validation, directory creation, or disk write failure must return a descriptive `Err(String)` indicating the failure context (e.g., file path or invalid parameter).

---

## 3. Processing Pipeline (`slicer.rs`)

1. **Upfront Validation (Fail-Fast):**
   - Reject immediately if `tile_w == 0` or `tile_h == 0`.
   - Reject if `prefix.trim().is_empty()` (or apply a safe fallback before writing).
   - Validate that at least one initial tile fits within the image (`offset_x.checked_add(tile_w) <= Some(img_w)` and `offset_y.checked_add(tile_h) <= Some(img_h)`), avoiding creating empty folders on disk when the grid produces zero tiles.

2. **Output Directory Preparation:**
   - Create the destination directory recursively via `std::fs::create_dir_all(output_dir)` only after confirming parameters are valid and the image has been decoded successfully.

3. **Iteration and Immutable Extraction:**
   - Iterate rows (`y` starting at `offset_y`, step `tile_h + spacing_y`) and columns (`x` starting at `offset_x`, step `tile_w + spacing_x`) in Western reading order (left → right, top → bottom).
   - Extract each sub-region without unnecessary intermediate copies using `image::imageops::crop_imm(rgba, x, y, tile_w, tile_h)`.

4. **Empty Frame Detection (Alpha Check):**
   - A tile is considered empty if and only if **all** of its pixels have `pixel[3] == 0` (`sub.pixels().all(|p| p[3] == 0)`).
   - If `skip_empty == true` and the tile is empty, increment `skipped_count` and continue without touching disk or incrementing the exported file index (keeping sequential numbering gapless: `_000.png`, `_001.png`, `_002.png`).

5. **Standardized Persistence:**
   - Write each valid tile to `{output_dir}/{prefix}_{exported_count:03}.png` using `ImageFormat::Png` and increment `exported_count`.

---

## 4. Unit Testing Conventions (`#[cfg(test)]`)

1. **Zero Binary Assets Committed to Git:**
   - Do not commit test `.png` images to the repository. Construct synthetic `RgbaImage` buffers in memory (`RgbaImage::from_pixel(...)` + `put_pixel(...)`).

2. **Isolated Temporary Directories per Test:**
   - Each test must write files into a unique subdirectory inside `std::env::temp_dir()` (e.g., `sprite_slicer_test_<test_name>`) and clean up the folder before and after execution (`let _ = std::fs::remove_dir_all(&dir);`), ensuring safe parallel execution under `cargo test`.

3. **Minimum Required Coverage:**
   - **Basic slicing without filters:** Exact grid (e.g., `128x128` into `64x64` tiles → 4 exported, 0 skipped).
   - **Transparency filter (`skip_empty`):** Compare `skip_empty = true` vs. `skip_empty = false` and verify exported filenames remain sequentially numbered without gaps.
   - **Offset and Spacing:** Validate exact extraction of marked pixels at specific positions when initial offset and cell spacing are present.
   - **Error Edge Cases:** `tile_w == 0`, `offset_x` larger than image width, and partial pixel remainders along right/bottom edges.

---

## 5. Module Review Checklist
- [ ] `slicer.rs` compiles with zero dependencies on `tauri`.
- [ ] `{prefix}_{index:03}.png` numbering does not skip numbers when transparent frames are ignored.
- [ ] No empty directory is created if grid parameters fail bounds validation.
- [ ] `cargo test` and `cargo clippy -- -D warnings` pass with zero warnings.