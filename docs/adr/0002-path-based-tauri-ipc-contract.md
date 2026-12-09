# ADR-0002: Path-Based Tauri IPC Contract and Frontend IPC Isolation

- **Status:** `Accepted`
- **Date:** `2026-12-08`
- **Deciders:** Project maintainers
- **Related Specs:** [`docs/SPEC.md`](../SPEC.md) (`RF01`, `RF05`, `RNF01`, `RNF03`), [`docs/ARCHITECTURE.md`](../ARCHITECTURE.md)

## Context

`sprite-slicer` processes local spritesheets (`PNG`, `WebP`, `JPG/JPEG`, `BMP`) that may be large (e.g., `4096x4096` or larger). Passing raw pixel buffers or Base64-encoded images over the Tauri WebView IPC bridge would cause excessive serialization overhead, memory duplication, and UI stalls.

## Decision

1. **Path-Based IPC:** The frontend passes only local filesystem paths (`imagePath`, `outputDir`) and numeric grid parameters in `SliceConfig` (`#[serde(rename_all = "camelCase")]`) to the `slice_spritesheet` Tauri command.
2. **Async Offloading:** `slice_spritesheet` executes as an `async` Tauri command offloading CPU/disk work to `tauri::async_runtime::spawn_blocking`.
3. **Frontend IPC Isolation:** UI and canvas modules (`src/main.ts`, `src/canvas-preview.ts`) must not import `@tauri-apps/api/core` directly; all IPC calls go through `src/ipc.ts`.

## Alternatives Considered

- **Transfer `Uint8Array` / Base64 over IPC:** Rejected due to serialization latency and memory bloat on large spritesheets.
- **Direct `invoke()` calls inside UI event handlers:** Rejected to avoid tight coupling and scattered `camelCase` contract definitions.

## Consequences

### Positive
- Minimal IPC payload size and fast response times (`RNF01`).
- Clear, type-safe boundary between TypeScript (`src/ipc.ts`) and Rust (`src-tauri/src/lib.rs`).
- Simplified testing and mocking of frontend components.

### Negative / Trade-offs
- Requires native filesystem dialog / drag-and-drop path resolution and explicit Tauri v2 capability permissions (`capabilities/default.json`).

## Points of Change

- **Backend (`src-tauri/`):** `src-tauri/src/lib.rs` (`SliceConfig`, `SliceResult`, `#[tauri::command] async fn slice_spritesheet`), `src-tauri/capabilities/default.json`.
- **Frontend (`src/`):** `src/ipc.ts` (typed wrapper), `src/main.ts` (consumes `src/ipc.ts`).
- **Documentation (`docs/`):** [`docs/ARCHITECTURE.md`](../ARCHITECTURE.md) (IPC contract & module responsibilities), `.agents/skills/tauri-ipc-contract/SKILL.md`.
- **Verification:** `npx tsc --noEmit` and Rust serialization/command integration checks.
