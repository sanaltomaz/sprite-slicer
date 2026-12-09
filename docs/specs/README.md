# Feature Specifications (`docs/specs/`)

Detailed feature and contract specifications for `sprite-slicer` live in this directory, complementing the master specification in [`docs/SPEC.md`](../SPEC.md).

## Naming Convention

Use zero-padded sequential IDs in kebab-case:

`NNNN-short-feature-name.md` (e.g., `0001-grid-mode-bidirectional-sync.md`)

## Index

| ID | Title | Status | Related RF/RNF | Related ADRs |
| :--- | :--- | :--- | :--- | :--- |
| — | Master MVP Specification | `Draft` | `RF01`–`RF05`, `RNF01`–`RNF03` | [ADR-0001](../adr/0001-adopt-spec-driven-design-and-adr-routine.md), [ADR-0002](../adr/0002-path-based-tauri-ipc-contract.md), [ADR-0003](../adr/0003-pure-rust-slicer-with-rgba8-alpha-filtering.md) |

## Creating a New Spec

1. Copy [`_template.md`](_template.md) to `docs/specs/NNNN-short-feature-name.md`.
2. Fill in all sections before writing implementation code.
3. Add a row to the index table above and keep its status updated as work progresses.
