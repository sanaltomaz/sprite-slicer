# Project Specification: sprite-slicer

**Version:** 0.1.0 (MVP)  
**Status:** Draft  

## 1. Objective

Provide a fast, low-footprint native desktop utility to slice spritesheets into individual PNG frames with an interactive real-time grid preview.

## 2. Functional Requirements

- **RF01 — Image Import:** Load local `PNG`, `WebP`, `JPG/JPEG`, and `BMP` files via native dialog (`@tauri-apps/plugin-dialog`) or drag & drop. Display filename and dimensions (`W x H`).
- **RF02 — Grid Configuration:**
  - *Mode A (Cell Size):* User defines `tile_w` and `tile_h` in pixels (default: `64x64`).
  - *Mode B (Grid Count):* User defines `cols` and `rows`; tile dimensions are computed automatically.
  - *Modifiers:* `offset_x`, `offset_y`, `spacing_x`, and `spacing_y` in pixels (default: `0`).
- **RF03 — Interactive Preview:** Render image over a checkerboard background using `Nearest-Neighbor` scaling (`imageSmoothingEnabled = false`), overlaid with real-time slice boundaries, zoom (`10%`–`3200%` + Fit), and pan controls.
- **RF04 — Empty Frame Filtering:** Optional toggle (enabled by default) to discard tiles where every pixel has `alpha == 0`.
- **RF05 — Batch Export:** Export valid frames to a chosen directory using sequential naming: `{prefix}_{index:03d}.png`.

## 3. Non-Functional Requirements

- **RNF01 — Zero Heavy IPC Payloads:** Raw image buffers must never cross the WebView-to-Rust bridge; only file paths and numeric parameters are serialized.
- **RNF02 — UI Responsiveness:** Grid overlay updates on input change must render under 16ms (60fps).
- **RNF03 — Binary Footprint:** Target release installer/binary under 15 MB.