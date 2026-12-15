---
name: rust-clean-performance
description: Clean Code and performance standards for the Rust backend in sprite-slicer, covering parameter structs, helper deduplication, discriminated IPC payloads, zero-bounds-check pixel access, and buffered PNG encoding.
---

# Skill: rust-clean-performance

## 1. When to Trigger This Skill
Trigger this skill whenever a task involves:
- Refactoring `src-tauri/src/slicer.rs`, `src-tauri/src/detector.rs`, or `src-tauri/src/lib.rs`.
- Reducing argument counts, eliminating duplicated validation/I/O logic, or decomposing long functions.
- Optimizing image analysis loops or PNG frame export throughput.
- Refining the `SliceConfig` IPC payload structure.

---

## 2. Clean Code & Architecture Rules

1. **Parameter Structs Over Long Argument Lists:**
   - Do not use `#[allow(clippy::too_many_arguments)]`.
   - Group related grid slicing parameters (`tile_w`, `tile_h`, `offset_x`, `offset_y`, `margin_right`, `margin_bottom`, `spacing_x`, `spacing_y`, `skip_empty`) into a cohesive struct (e.g., `GridSliceParams`).

2. **Single Source of Truth for Validation & Image Loading:**
   - Extract shared helpers for loading and normalizing images (`load_rgba_image(path: &Path) -> Result<RgbaImage, String>`), validating export prefixes, and creating `output_dir`.
   - Avoid duplicating parameter checks in `slice_spritesheet_*` wrapper functions when the underlying `slice_rgba_*` function already enforces them.

3. **Explicit Discriminated IPC Payloads:**
   - Avoid flat structs with mutually exclusive or silently ignored fields (e.g., sending `tile_w`/`tile_h` when `regions` is `Some(...)`).
   - Prefer tagged enums (`#[serde(tag = "mode", rename_all = "camelCase")]`) to represent `Grid` vs. `Regions` slicing modes cleanly across Rust and TypeScript.

4. **Small, Single-Purpose Functions:**
   - Keep functions like `detect_axis` and `detect_divisor_fallback` focused by extracting sub-strategies (`detect_multi_run_axis`, `detect_single_run_axis`, `score_divisor_candidate`).
   - Unify symmetric axis helpers (`column_diff` / `row_diff`) instead of duplicating distance-averaging loops.

---

## 3. Performance Guidelines

1. **Direct Slice Access (`as_raw()`) in Hot Loops:**
   - In `O(W * H)` pixel-scanning loops (such as `column_diff`, `row_diff`, and alpha projection), prefer indexing `&[u8]` from `rgba.as_raw()` over repeated `rgba.get_pixel(x, y)` calls to eliminate per-pixel bounds checks and improve cache locality.

2. **Minimize Per-Frame Heap Allocations During Export:**
   - Avoid allocating a fresh `RgbaImage` via `sub.to_image()` for every exported frame when a reusable scratch buffer or direct `PngEncoder` + `BufWriter` write can be used.

---

## 4. Verification Checklist
- [ ] Zero `#[allow(clippy::too_many_arguments)]` attributes remain.
- [ ] Image loading, prefix validation, and directory creation are not duplicated across `slicer.rs` and `detector.rs`.
- [ ] `cargo test` passes with all existing and new unit tests.
- [ ] `cargo clippy -- -D warnings` passes cleanly.
