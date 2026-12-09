# SPEC-0002: Path-Based IPC Contract & Native File Dialogs

- **Status:** `Approved`
- **Author:** `sprite-slicer`
- **Date:** `2026-12-08`
- **Related Requirements:** `RF01`, `RF05`, `RNF01` (in `docs/SPEC.md`)
- **Related ADRs:** [ADR-0002](../adr/0002-path-based-tauri-ipc-contract.md)

## 1. Context & Goal

Define the typed Tauri v2 IPC boundary (`SliceConfig` / `SliceResult`), async command execution in Rust, capability permissions, and frontend service wrapper (`src/ipc.ts`) so image buffers never cross the WebView-to-Rust bridge.

## 2. Scope

### In Scope
- `SliceConfig` and `SliceResult` serialization contract (`camelCase` <-> `snake_case`).
- `#[tauri::command] async fn slice_spritesheet` offloaded via `tauri::async_runtime::spawn_blocking`.
- `src/ipc.ts` typed wrapper for `invoke("slice_spritesheet", { config })` and `convertFileSrc`.
- Tauri v2 capability permissions (`core:default`, `dialog:default`) and `assetProtocol` configuration.

### Out of Scope
- Internal pixel slicing math (covered by `SPEC-0001`).
- Canvas rendering and grid overlay math (covered by `SPEC-0003`).

## 3. Functional & Contract Specification

### Inputs / Configuration
`SliceConfig`:
- `imagePath` (`image_path: String`)
- `outputDir` (`output_dir: String`)
- `prefix` (`prefix: String`)
- `tileW` (`tile_w: u32`)
- `tileH` (`tile_h: u32`)
- `offsetX` (`offset_x: u32`)
- `offsetY` (`offset_y: u32`)
- `spacingX` (`spacing_x: u32`)
- `spacingY` (`spacing_y: u32`)
- `skipEmpty` (`skip_empty: bool`)

### Behavior & Invariants
1. **Zero Buffer Serialization:** Only filesystem paths and primitive parameters cross `invoke()`.
2. **Non-Blocking Command:** `slice_spritesheet` runs `slicer::slice_spritesheet_file` inside `tauri::async_runtime::spawn_blocking`.
3. **Frontend Isolation:** Only `src/ipc.ts` imports `@tauri-apps/api/core`; UI and canvas modules consume `src/ipc.ts`.

### IPC Interface
- Rust: `pub async fn slice_spritesheet(config: SliceConfig) -> Result<SliceResult, String>`
- TypeScript: `export async function sliceSpritesheet(config: SliceConfig): Promise<SliceResult>`
- `SliceResult`: `exportedCount` (`exported_count: u32`), `skippedCount` (`skipped_count: u32`), `outputDir` (`output_dir: String`).

## 4. Edge Cases & Error Handling

| Scenario | Expected Behavior | Error / Feedback |
| :--- | :--- | :--- |
| Blocking task join error | Map `JoinError` to `Err(String)` without panicking | `"Slicing task failed: ..."` |
| Slicer validation or I/O failure | Propagate `Err(String)` to frontend | Display error banner/status in UI |
| User cancels native file/folder dialog | Return `null` cleanly without changing current state | No error shown |

## 5. Acceptance Criteria

- [ ] AC1: `SliceConfig` and `SliceResult` field names match `docs/ARCHITECTURE.md` with `#[serde(rename_all = "camelCase")]`.
- [ ] AC2: `src/ipc.ts` is the sole importer of `@tauri-apps/api/core`.
- [ ] AC3: `src-tauri/capabilities/default.json` enables `core:default` and `dialog:default`.
- [ ] AC4: `npx tsc --noEmit` and `cargo clippy -- -D warnings` pass with zero warnings.

## 6. Traceability

- **Implementation files:** `src-tauri/src/lib.rs`, `src-tauri/src/main.rs`, `src-tauri/capabilities/default.json`, `src-tauri/tauri.conf.json`, `src/ipc.ts`
- **Test files:** `npx tsc --noEmit`, `cargo clippy -- -D warnings`
