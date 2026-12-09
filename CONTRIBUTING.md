# Contributing to sprite-slicer

## Development Workflow

1. **Specify First (Spec-Driven Design):**
   - Review [docs/SPEC.md](docs/SPEC.md) and [docs/SDD_WORKFLOW.md](docs/SDD_WORKFLOW.md).
   - For new features or contract changes, create or update a spec in `docs/specs/` before writing code.
2. **Record Architectural Decisions (ADRs):**
   - If your change alters IPC contracts, module boundaries, core dependencies, or rendering/export strategies, add an ADR in `docs/adr/` (see [docs/adr/README.md](docs/adr/README.md)) highlighting its **Points of Change**.
3. Create a branch from `main`:
   - `feat/<short-description>` for new features
   - `fix/<short-description>` for bug fixes
   - `docs/<short-description>` for documentation updates
4. Follow [Conventional Commits](https://www.conventionalcommits.org/):
   - `feat(slicer): add empty frame alpha detection`
   - `fix(canvas): prevent subpixel blur on 1px grid lines`
   - `docs(adr): record path-based Tauri IPC decision`
5. Run checks before opening a Pull Request:
   ```bash
   cd src-tauri && cargo test && cargo clippy -- -D warnings
   ```