# Contributing to sprite-slicer

## Development Workflow

1. Create a branch from `main`:
   - `feat/<short-description>` for new features
   - `fix/<short-description>` for bug fixes
   - `docs/<short-description>` for documentation updates
2. Follow [Conventional Commits](https://www.conventionalcommits.org/):
   - `feat(slicer): add empty frame alpha detection`
   - `fix(canvas): prevent subpixel blur on 1px grid lines`
   - `docs: update architecture IPC contract`
3. Run checks before opening a Pull Request:
   ```bash
   cd src-tauri && cargo test && cargo clippy
   ```
   