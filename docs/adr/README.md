# Architecture Decision Records (ADRs)

This directory stores Architecture Decision Records (ADRs) for `sprite-slicer`. Each ADR documents an important architectural or design decision, its context, trade-offs, and the exact **Points of Change** in the codebase and documentation.

## When to Write an ADR

Create a new ADR whenever a change introduces or modifies:
- The Tauri IPC contract (`SliceConfig`, `SliceResult`, command names, or capability permissions).
- Module boundaries or separation of concerns (e.g., `slicer.rs`, `src/ipc.ts`, `src/canvas-preview.ts`).
- Core dependencies or runtime frameworks (Rust crates, Tauri plugins, frontend libraries).
- Rendering, performance, or file-export strategies (e.g., pixel-art canvas rendering, filename patterns, error handling).
- Development methodologies or repository workflows.

## ADR Routine & Rules

1. **Sequential Naming:** Use `NNNN-kebab-case-title.md` (e.g., `0004-add-batch-zip-export.md`).
2. **Immutability of History:** Never delete an `Accepted` ADR. If a decision changes later, create a new ADR and update the previous one's status to `Superseded by [ADR-XXXX](XXXX-title.md)`.
3. **Highlight Points of Change:** Every ADR must explicitly list affected modules, contracts, specs, and docs in its `## Points of Change` section.
4. **Update the Index:** Add every new ADR to the table below in the same commit.

## Status Lifecycle

- `Proposed` — Under discussion / not yet implemented.
- `Accepted` — Active architectural decision governing the project.
- `Deprecated` — No longer recommended, without a direct replacement.
- `Superseded` — Replaced by a newer ADR (link to the replacement).

## ADR Log

| ID | Title | Status | Date | Related Specs |
| :--- | :--- | :--- | :--- | :--- |
| [0001](0001-adopt-spec-driven-design-and-adr-routine.md) | Adopt Spec-Driven Design and ADR Routine | `Accepted` | 2026-12-08 | `docs/SDD_WORKFLOW.md` |
| [0002](0002-path-based-tauri-ipc-contract.md) | Path-Based Tauri IPC Contract and Frontend IPC Isolation | `Accepted` | 2026-12-08 | `RF01`, `RF05`, `RNF01`, `RNF03` |
| [0003](0003-pure-rust-slicer-with-rgba8-alpha-filtering.md) | Pure Rust Image Slicer with RGBA8 Alpha Filtering | `Accepted` | 2026-12-08 | `RF02`, `RF04`, `RF05`, `RNF01` |
