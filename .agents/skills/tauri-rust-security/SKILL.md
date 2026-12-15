---
name: tauri-rust-security
description: Security hardening rules for Tauri v2 and Rust in sprite-slicer, covering path traversal prevention, least-privilege assetProtocol scoping, IPC path validation, drag-and-drop filtering, and image decoding memory limits.
---

# Skill: tauri-rust-security

## 1. When to Trigger This Skill
Trigger this skill whenever a task involves:
- Validating or sanitizing file paths, directory paths, or filename prefixes received via Tauri IPC (`src-tauri/src/lib.rs`, `src-tauri/src/slicer.rs`).
- Modifying `assetProtocol`, CSP, or capability permissions in `src-tauri/tauri.conf.json` or `src-tauri/capabilities/`.
- Handling file drop events or file dialogs in the frontend (`src/ui/grid-panel.ts`).
- Decoding untrusted or arbitrarily large image files in Rust (`slicer.rs`, `detector.rs`).

---

## 2. Inviolable Security Rules

1. **Strict Filename Prefix Sanitization (Anti-Path Traversal):**
   - User-supplied `prefix` strings must never be joined directly onto `output_dir` without validation.
   - Reject any `prefix` that is empty after `.trim()`, contains `..`, path separators (`/` or `\`), null bytes (`\0`), or reserved filesystem characters (`:`, `*`, `?`, `"`, `<`, `>`, `|`).
   - Treat `prefix` strictly as a single filename stem, never a relative path.

2. **Least-Privilege `assetProtocol` Scope:**
   - Avoid wildcard `"scope": ["**"]` in `src-tauri/tauri.conf.json`.
   - Grant `asset:` read access dynamically per-file via Tauri's `AssetProtocolScope::allow_file` only after the user explicitly selects or drops a file, or keep the scope narrowly bounded.

3. **Backend Path & File-Type Validation:**
   - Never trust `image_path` or `output_dir` strings from the WebView blindly.
   - Verify that `image_path` exists and points to a regular file (`path.is_file()`) before decoding.
   - Canonicalize paths where appropriate and return clear `Err(String)` messages on invalid inputs.

4. **Consistent Frontend Input Filtering (Dialog + Drag & Drop):**
   - File extension filtering (`SUPPORTED_EXTENSIONS`: `png`, `webp`, `jpg`, `jpeg`, `bmp`) must be enforced equally on both native file-open dialogs and WebView `onDragDropEvent` (`drop`) handlers.

5. **Bounded Image Decoding (Anti-OOM):**
   - Always inspect image dimensions from headers (`image::ImageReader::open(path)?.with_guessed_format()?.into_dimensions()` or configured `Limits`) before calling `.decode()` / `.to_rgba8()`.
   - Reject images exceeding a safe maximum dimension/pixel budget to prevent memory exhaustion on malformed or gigantic files.

---

## 3. Security Review Checklist
- [ ] `prefix` is validated against path separators, `..`, `\0`, and reserved characters before `output_dir.join(...)`.
- [ ] `image_path` is checked with `.is_file()` before `image::open` / `ImageReader::open`.
- [ ] Image dimensions are checked against a maximum pixel/memory limit before allocating `RgbaImage`.
- [ ] Drag-and-drop paths validate extension against `SUPPORTED_EXTENSIONS` before calling `loadImageFromPath`.
- [ ] `assetProtocol.scope` does not expose arbitrary filesystem reads via `["**"]`.
