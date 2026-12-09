---
name: tauri-ipc-contract
description: Enforces path-based IPC, strict camelCase/snake_case serialization, async execution rules, and Tauri v2 capability permissions between the WebView frontend and Rust backend in sprite-slicer.
---

# Skill: tauri-ipc-contract

## 1. When to Trigger This Skill
Trigger this skill whenever a task involves:
- Creating or modifying `#[tauri::command]` handlers in the Rust backend.
- Changing input or output payloads (`SliceConfig`, `SliceResult`, or future DTOs).
- Using native Tauri plugins in the frontend (e.g., `@tauri-apps/plugin-dialog`, `@tauri-apps/plugin-fs`).
- Configuring permissions and windows in `src-tauri/capabilities/` or `src-tauri/tauri.conf.json`.

---

## 2. Inviolable Architectural Rules

1. **Zero Buffer Serialization (Path-Based IPC):**
   - **Forbidden:** Sending Base64 strings, `Uint8Array`, `ArrayBuffer`, or pixel matrices across the `invoke()` bridge.
   - **Required:** Transfer only absolute filesystem paths (`String`) and primitive numeric/boolean parameters (`u32`, `bool`). The Rust backend must read and write files directly on disk.

2. **Strict Naming Mapping (`camelCase` ↔ `snake_case`):**
   - Every Rust struct serialized or deserialized across the IPC boundary must carry `#[serde(rename_all = "camelCase")]`.
   - Corresponding TypeScript interfaces must mirror the exact field names and types defined in Rust.

3. **Non-Blocking Backend Execution:**
   - Commands that perform image reading or batch disk writing must be `async` and offload heavy work to `tauri::async_runtime::spawn_blocking`, preventing the UI main thread from freezing.

4. **Explicit Error Handling:**
   - Every IPC command must return `Result<T, String>`.
   - Using `.unwrap()`, `.expect()`, or `panic!()` inside commands exposed to the frontend is forbidden. I/O, validation, or decoding failures must be mapped into descriptive `String` error messages.

5. **Frontend Dependency Isolation:**
   - UI components and the `<canvas>` module must not import `@tauri-apps/api/core` directly; all native calls must go through a single typed IPC service layer (`src/ipc.ts`).

---

## 3. Current Contract Specification

### Input: `SliceConfig`
| Field (TS / JSON) | Field (Rust) | Type | Constraint |
| :--- | :--- | :--- | :--- |
| `imagePath` | `image_path` | `string` / `String` | Valid absolute path on disk |
| `outputDir` | `output_dir` | `string` / `String` | Destination directory |
| `prefix` | `prefix` | `string` / `String` | Non-empty (fallback: filename) |
| `tileW` | `tile_w` | `number` / `u32` | `> 0` |
| `tileH` | `tile_h` | `number` / `u32` | `> 0` |
| `offsetX` | `offset_x` | `number` / `u32` | `>= 0` |
| `offsetY` | `offset_y` | `number` / `u32` | `>= 0` |
| `spacingX` | `spacing_x` | `number` / `u32` | `>= 0` |
| `spacingY` | `spacing_y` | `number` / `u32` | `>= 0` |
| `skipEmpty` | `skip_empty` | `boolean` / `bool` | Filters tiles with `alpha == 0` |

### Output: `SliceResult`
| Field (TS / JSON) | Field (Rust) | Type | Description |
| :--- | :--- | :--- | :--- |
| `exportedCount` | `exported_count` | `number` / `u32` | Total PNGs written successfully |
| `skippedCount` | `skipped_count` | `number` / `u32` | Total empty frames discarded |
| `outputDir` | `output_dir` | `string` / `String` | Confirmed path where files were saved |

---

## 4. Validation Checklist (Capabilities & Sync)
- [ ] The plugin permission used is registered in `src-tauri/capabilities/default.json` (e.g., `dialog:default`, `dialog:allow-open`).
- [ ] The command is registered in the `tauri::generate_handler![...]` macro in `src-tauri/src/lib.rs`.
- [ ] Any change to the fields above has been simultaneously reflected in `docs/ARCHITECTURE.md`.