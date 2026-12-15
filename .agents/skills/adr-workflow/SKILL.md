---
name: adr-workflow
description: Architecture Decision Record (ADR) authoring, status lifecycle, superseding rules, and Points of Change tracking for sprite-slicer.
---

# Skill: adr-workflow

## 1. When to Trigger This Skill
Trigger this skill whenever a task involves:
- Changing the Tauri IPC contract (`SliceConfig`, `SliceResult`, commands, or capabilities).
- Changing module boundaries or responsibilities (`slicer.rs`, `detector.rs`, `lib.rs`, `src/ipc.ts`, `src/canvas/*`, `src/ui/*`).
- Adding, replacing, or removing core dependencies, crates, or rendering/export strategies.
- Adopting or modifying project-wide engineering conventions or methodologies.

---

## 2. ADR Rules

1. **Sequential Naming:**
   - Create files in `docs/adr/` as `NNNN-kebab-case-title.md` using [`docs/adr/0000-template.md`](../../docs/adr/0000-template.md).
2. **Mandatory `Points of Change` Section:**
   - Every ADR must explicitly list affected files, structs, commands, docs, and verification steps under `## Points of Change`.
3. **Never Delete Accepted ADRs:**
   - If a previous decision is reversed or replaced, create a new ADR and update the old ADR's status to `Superseded by [ADR-XXXX](XXXX-title.md)`.
4. **Keep the Log Synchronized:**
   - Add every new ADR (and status changes) to the index table in [`docs/adr/README.md`](../../docs/adr/README.md) in the same commit.

---

## 3. Pre-Commit ADR Checklist
- [ ] Context, decision, alternatives considered, and consequences are clearly documented in English.
- [ ] `## Points of Change` accurately lists all impacted backend, frontend, docs, and verification targets.
- [ ] [`docs/adr/README.md`](../../docs/adr/README.md) index table is updated.
- [ ] Related specs (`docs/SPEC.md` or `docs/specs/`) and `docs/ARCHITECTURE.md` are cross-linked and consistent.
