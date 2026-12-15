---
name: tauri-ipc-contract
description: Enforces path-based IPC, strict camelCase/snake_case serialization, async execution rules, and Tauri v2 capability permissions between the WebView frontend and Rust backend in sprite-slicer.
---

# Skill: tauri-ipc-contract

## 1. When to Trigger
- Adding or modifying `#[tauri::command]` handlers in `src-tauri/src/lib.rs`.
- Changing IPC DTOs in `src-tauri/src/lib.rs` and `src/ipc.ts`.
- Updating Tauri capabilities or plugin permissions in `src-tauri/capabilities/`.

## 2. Inviolable Rules

1. **Path-Based IPC (Zero Buffer Serialization):**
   - Never send Base64 strings, `Uint8Array`, `ArrayBuffer`, or pixel buffers across `invoke()`.
   - Transfer only filesystem paths (`String`) and primitive/structured parameters (`u32`, `bool`, `SliceRegion`). Rust reads and writes files directly on disk.

2. **Strict `camelCase` ↔ `snake_case` Mapping:**
   - Every Rust struct or tagged enum crossing IPC must use `#[serde(rename_all = "camelCase")]`.
   - TypeScript interfaces in `src/ipc.ts` must mirror the exact Rust field names and types.
   - `docs/ARCHITECTURE.md` is the single source of truth for the full DTO schema.

3. **Non-Blocking Commands:**
   - Image I/O and CPU-bound commands must be `async` and offload work to `tauri::async_runtime::spawn_blocking`.

4. **Explicit Error Handling:**
   - Commands must return `Result<T, String>`. Never `.unwrap()`, `.expect()`, or `panic!()` in IPC paths; map all failures to descriptive `String` errors.

5. **Isolated Frontend Bridge:**
   - UI and canvas modules must never import `@tauri-apps/api/core` directly; all `invoke()` and `convertFileSrc()` calls go through `src/ipc.ts`.

## 3. Checklist
- [ ] Plugin permissions are declared in `src-tauri/capabilities/default.json`.
- [ ] Command is registered in `tauri::generate_handler![...]` in `src-tauri/src/lib.rs`.
- [ ] `src/ipc.ts`, `src-tauri/src/lib.rs`, and `docs/ARCHITECTURE.md` are in sync.