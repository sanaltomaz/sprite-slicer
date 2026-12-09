# ADR-0003: Pure Rust Image Slicer with RGBA8 Alpha Filtering

- **Status:** `Accepted`
- **Date:** `2026-12-08`
- **Deciders:** Project maintainers
- **Related Specs:** [`docs/SPEC.md`](../SPEC.md) (`RF02`, `RF04`, `RF05`, `RNF01`), [`docs/ARCHITECTURE.md`](../ARCHITECTURE.md)

## Context

Spritesheet slicing, transparency detection (`alpha == 0`), and sequential PNG export must be fast, memory-safe, deterministic, and easy to unit test without launching a Tauri runtime or WebView.

## Decision

1. **Pure Rust Core:** Isolate all image decoding, bounds validation, cropping, alpha inspection, and PNG encoding inside `src-tauri/src/slicer.rs` with zero `tauri::*` imports.
2. **RGBA8 Normalization:** Convert decoded images via `.to_rgba8()` so every pixel is uniformly inspected using `pixel[3] == 0`.
3. **Fail-Fast & Safe Arithmetic:** Validate `tile_w > 0`, `tile_h > 0`, non-empty `prefix`, and image bounds before creating output directories; use `checked_add` / `saturating_add` and ignore partial edge tiles.
4. **Sequential Export Naming:** Export non-skipped tiles as `{output_dir}/{prefix}_{exported_count:03}.png`, incrementing `exported_count` only when a frame is written.

## Alternatives Considered

- **Canvas-based slicing in WebView (`toBlob` / JS):** Rejected due to browser memory limits, slower batch encoding, and lack of direct filesystem writes.
- **Coupling `slicer.rs` to `tauri::State` or `AppHandle`:** Rejected because it prevents fast, isolated `cargo test` execution.

## Consequences

### Positive
- Fast in-memory unit tests in `cargo test` using `image::RgbaImage` and `std::env::temp_dir()`.
- Zero `unwrap()` / `panic!()` in production paths; clean `Result<SliceResult, String>` propagation.

### Negative / Trade-offs
- Converting non-RGBA inputs (e.g., RGB JPEG/BMP) to RGBA8 adds minor memory overhead during slicing, which is acceptable for desktop spritesheet sizes.

## Points of Change

- **Backend (`src-tauri/`):** `src-tauri/src/slicer.rs` (pure slicing engine + unit tests), `src-tauri/Cargo.toml` (`image` crate dependency).
- **Documentation (`docs/`):** [`docs/ARCHITECTURE.md`](../ARCHITECTURE.md) (Slicing Pipeline), `.agents/skills/rust-image-slicer/SKILL.md`.
- **Verification:** `cd src-tauri && cargo test` and `cd src-tauri && cargo clippy -- -D warnings`.
