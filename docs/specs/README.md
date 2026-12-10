# Feature Specifications (`docs/specs/`)

Detailed feature and contract specifications for `sprite-slicer` live in this directory, complementing the master specification in [`docs/SPEC.md`](../SPEC.md).

## Naming Convention

Use zero-padded sequential IDs in kebab-case:

`NNNN-short-feature-name.md` (e.g., `0001-grid-mode-bidirectional-sync.md`)

## Index

| ID | Title | Status | Related RF/RNF | Related ADRs |
| :--- | :--- | :--- | :--- | :--- |
| — | Master MVP Specification | `Draft` | `RF01`–`RF05`, `RNF01`–`RNF03` | [ADR-0001](../adr/0001-adopt-spec-driven-design-and-adr-routine.md), [ADR-0002](../adr/0002-path-based-tauri-ipc-contract.md), [ADR-0003](../adr/0003-pure-rust-slicer-with-rgba8-alpha-filtering.md) |
| [0001](0001-rust-slicer-engine.md) | Pure Rust Spritesheet Slicer Engine | `Approved` | `RF02`, `RF04`, `RF05` | [ADR-0003](../adr/0003-pure-rust-slicer-with-rgba8-alpha-filtering.md) |
| [0002](0002-ipc-and-file-dialogs.md) | Path-Based IPC Contract & Native File Dialogs | `Approved` | `RF01`, `RF05`, `RNF01` | [ADR-0002](../adr/0002-path-based-tauri-ipc-contract.md) |
| [0003](0003-canvas-grid-preview.md) | Interactive Canvas Grid Preview & UI Sync | `Approved` | `RF02`, `RF03`, `RF04`, `RNF02` | [ADR-0001](../adr/0001-adopt-spec-driven-design-and-adr-routine.md) |
| [0004](0004-auto-detect-grid-dimensions.md) | Auto-Detect Spritesheet Grid Dimensions (Beta) | `Implemented` | Post-MVP (`RF02`, `RF03`) | [ADR-0002](../adr/0002-path-based-tauri-ipc-contract.md), [ADR-0003](../adr/0003-pure-rust-slicer-with-rgba8-alpha-filtering.md) |
| [0005](0005-right-bottom-margins.md) | Right & Bottom Margin Bounds (4-Sided Grid Padding) | `Implemented` | Post-MVP (`RF02`–`RF05`) | [ADR-0002](../adr/0002-path-based-tauri-ipc-contract.md), [ADR-0003](../adr/0003-pure-rust-slicer-with-rgba8-alpha-filtering.md) |
| [0006](0006-selection-brush-multi-grid.md) | Multi-Size Cell Selection Brush & Region Export | `Implemented` | Post-MVP (`RF02`–`RF05`) | [ADR-0002](../adr/0002-path-based-tauri-ipc-contract.md), [ADR-0003](../adr/0003-pure-rust-slicer-with-rgba8-alpha-filtering.md) |

## Creating a New Spec

1. Copy [`_template.md`](_template.md) to `docs/specs/NNNN-short-feature-name.md`.
2. Fill in all sections before writing implementation code.
3. Add a row to the index table above and keep its status updated as work progresses.
