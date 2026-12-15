---
name: conventional-git-flow
description: Commit message conventions, branch naming, atomic commit boundaries, and documentation synchronization rules for sprite-slicer.
---

# Skill: conventional-git-flow

## 1. When to Trigger
- Creating branches, commits, or PR descriptions.
- Organizing multi-file changes across Rust, TypeScript, CSS, and `docs/`.

## 2. Branch & Commit Format

- **Branches:** Branch off `main` in kebab-case using `feat/`, `fix/`, `refactor/`, `docs/`, or `chore/`.
- **Commits:** `<type>(<scope>): <imperative lowercase summary, no trailing period>`
  - **Types:** `feat`, `fix`, `refactor`, `test`, `docs`, `chore`.
  - **Scopes:**
    - `slicer` (`src-tauri/src/slicer.rs`)
    - `detector` (`src-tauri/src/detector.rs`)
    - `ipc` (`src-tauri/src/lib.rs`, `src/ipc.ts`, `src-tauri/capabilities/`)
    - `canvas` (`src/canvas/*`, `src/grid-math.ts`)
    - `ui` (`src/ui/*`, `src/dom.ts`, `src/main.ts`, `src/styles.css`)
    - `spec` / `adr` / `docs` (`docs/`, `README.md`)

## 3. Atomicity & Sync Rules

1. **Atomic Commits:** Separate structural refactors from new features, and keep backend (`slicer`/`detector`/`ipc`) isolated from frontend (`canvas`/`ui`) when practical.
2. **Code + Docs Sync:** When changing IPC contracts, functional behavior, or architectural boundaries, update `docs/ARCHITECTURE.md`, `README.md`, specs (`spec-driven-design`), and ADRs (`adr-workflow`) in the same commit.
3. **No Build/Test Artifacts:** Never commit generated `.png`/`.webp` test outputs, `src-tauri/target/`, `node_modules/`, or local audit files.

## 4. Pre-Commit Checklist
- [ ] `cd src-tauri && cargo clippy -- -D warnings` passes.
- [ ] `cd src-tauri && cargo test` passes.
- [ ] `npm run typecheck` passes.
- [ ] Commit format and `docs/` synchronization rules are satisfied.