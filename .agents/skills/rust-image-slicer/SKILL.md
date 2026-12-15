---
name: rust-image-slicer
description: Pure Rust spritesheet slicing architecture, RGBA8 alpha-channel transparency filtering, safe integer boundary arithmetic, and in-memory unit testing patterns using the image crate in sprite-slicer.
---

# Skill: rust-image-slicer

## 1. When to Trigger
- Implementing or modifying slicing logic in `src-tauri/src/slicer.rs`.
- Adding or updating unit tests for the slicing engine (`cargo test`).

## 2. Inviolable Rules

1. **Decoupled from Tauri:**
   - `slicer.rs` must not import `tauri::*` or IPC transport structs. Accept only standard Rust types (`&Path`, `&str`, `u32`, `bool`, `&[SliceRegion]`) and `&RgbaImage`.

2. **RGBA8 Normalization:**
   - Convert decoded images via `.to_rgba8()` before processing so alpha is always at `pixel[3]`.

3. **Overflow-Safe Arithmetic:**
   - Use `checked_add`, `checked_sub`, and `saturating_add` for all coordinate, margin, and step calculations to prevent overflow panics or wrap-around.

4. **Fail-Fast Validation Before Disk I/O:**
   - Validate dimensions (`tile_w > 0`, `tile_h > 0`, or non-empty `regions` within image bounds) and `prefix` before calling `std::fs::create_dir_all(output_dir)`. Never leave empty output directories on validation failure.

5. **Partial Edge Remainders & Gapless Numbering:**
   - Ignore incomplete trailing strips smaller than `tile_w`/`tile_h` (after `offset` and `margin_right`/`margin_bottom`).
   - When `skip_empty == true`, skip tiles/regions where all pixels have `pixel[3] == 0` without incrementing `exported_count`, keeping filenames gapless (`{prefix}_{exported_count:03}.png`).

6. **No Panics in Production Paths:**
   - Map all validation and I/O errors to descriptive `Err(String)`.

## 3. Unit Testing Conventions
- Build synthetic `RgbaImage` buffers in memory; never commit binary test images.
- Use unique temp directories in `std::env::temp_dir()` per test with RAII cleanup (`Drop`) for parallel-safe `cargo test`.
- Cover: basic grid slicing, `skip_empty` gapless numbering, `offset`/`spacing`/`margin_right`/`margin_bottom`, mixed `SliceRegion` slicing, and boundary error cases.

## 4. Checklist
- [ ] `slicer.rs` has zero `tauri` imports.
- [ ] No directory is created when validation fails.
- [ ] `cargo test` and `cargo clippy -- -D warnings` pass.