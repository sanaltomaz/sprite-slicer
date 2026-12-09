---
name: conventional-git-flow
description: Commit message conventions, branch naming, atomic commit boundaries, and documentation synchronization rules for sprite-slicer.
---

# Skill: conventional-git-flow

## 1. When to Trigger This Skill
Trigger this skill whenever a task involves:
- Creating branches, commits, Pull Requests, or release messages.
- Organizing changes across multiple files (Rust, TypeScript, CSS, or documentation).
- Updating IPC contracts, functional requirements, or build configurations that impact documentation in `docs/` or `README.md`.

---

## 2. Branch Convention

Every change must branch off `main` using standardized prefixes in **kebab-case** (lowercase letters and hyphens):

| Prefix | Purpose | Example |
| :--- | :--- | :--- |
| `feat/` | New feature or user-facing improvement | `feat/canvas-zoom-pan` |
| `fix/` | Bug fix or regression fix | `fix/grid-subpixel-blur` |
| `refactor/` | Internal restructuring without behavior change | `refactor/extract-alpha-filter` |
| `docs/` | Documentation-only changes (`README.md`, `docs/`) | `docs/update-ipc-contract` |
| `chore/` | Dependency maintenance, build, CI, or tooling | `chore/bump-tauri-plugins` |

---

## 3. Commit Message Standard (Conventional Commits)

Required format:
`<type>(<scope>): <imperative lowercase summary, no trailing period>`

### Allowed Types (`<type>`)
- `feat` — Implementation of a new requirement (`RF01`–`RF05` or post-MVP).
- `fix` — Fix for a logic, rendering, or serialization bug.
- `refactor` — Readability, modularization, or performance improvement without changing external contracts.
- `test` — Adding or adjusting unit tests (`cargo test`).
- `docs` — Updates to `README.md`, `CONTRIBUTING.md`, `docs/SPEC.md`, `docs/SDD_WORKFLOW.md`, `docs/ARCHITECTURE.md`, `docs/specs/`, or `docs/adr/`.
- `chore` — Adjustments to `Cargo.toml`, `package.json`, `tauri.conf.json`, or `.gitignore`.

### Allowed Scopes (`<scope>`)
- `slicer` — Pure slicing and image manipulation core (`src-tauri/src/slicer.rs`).
- `ipc` — Tauri commands, `SliceConfig`/`SliceResult` structs, and `capabilities/`.
- `canvas` — HTML5 Canvas rendering, 1px grid, zoom, and pan (`src/canvas-preview.ts`).
- `ui` — Control sidebar, inputs, events, and styles (`src/main.ts`, `src/styles.css`).
- `spec` — Feature specifications in `docs/specs/` or `docs/SPEC.md`.
- `adr` — Architecture Decision Records in `docs/adr/`.
- `docs` — General documentation files (may be omitted when the type is already `docs`).

### Valid Examples
- `feat(slicer): skip tiles where all pixels have alpha == 0`
- `feat(canvas): add cursor-anchored zoom and middle-click pan`
- `fix(ipc): align SliceConfig field names with camelCase`
- `test(slicer): cover offset and spacing boundary cases`
- `docs(adr): record path-based Tauri IPC decision`

---

## 4. Atomicity & Documentation Synchronization Rules

1. **Atomic Commits:**
   - Do not mix structural refactors with new features in the same commit.
   - Separate pure backend changes (`slicer` / `ipc`) from frontend changes (`canvas` / `ui`) whenever possible to simplify code review and `git bisect`.

2. **Mandatory Synchronization Rule (`Code + Docs`):**
   - **IPC Boundary Changes:** Any addition, removal, or renaming of a field in `SliceConfig`, `SliceResult`, or a `#[tauri::command]` signature requires updating `docs/ARCHITECTURE.md` and recording an ADR in `docs/adr/` **in the same commit**.
   - **Scope or Behavior Changes:** Any change to supported formats, exported filename patterns, or functional requirements requires updating `docs/SPEC.md` (or the relevant `docs/specs/` file) and `README.md` **in the same commit**.
   - **Spec & ADR Status Sync:** When completing a feature from `docs/specs/` or introducing an ADR in `docs/adr/`, update the respective `README.md` index table in the same commit.

3. **No Binary or Temporary Artifacts:**
   - Never commit `.png`/`.webp` images generated during manual tests, `src-tauri/target/`, `node_modules/`, or local IDE state files.

---

## 5. Pre-Commit Checklist
- [ ] Rust code compiles with zero warnings (`cd src-tauri && cargo clippy -- -D warnings`).
- [ ] All unit tests pass (`cd src-tauri && cargo test`).
- [ ] Frontend compiles with zero TypeScript errors (`npx tsc --noEmit`).
- [ ] Commit message follows `<type>(<scope>): <imperative summary>` and `docs/` is synchronized if the contract or scope changed.