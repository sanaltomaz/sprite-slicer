---
name: spec-driven-design
description: Spec-Driven Design (SDD) workflow, spec authoring standards, acceptance criteria traceability, and spec-before-code rules for sprite-slicer.
---

# Skill: spec-driven-design

## 1. When to Trigger This Skill
Trigger this skill whenever a task involves:
- Implementing a new feature (`RFxx`) or modifying existing functional/non-functional behavior (`docs/SPEC.md`).
- Adding or changing an IPC command, `SliceConfig`/`SliceResult` field, or UI/canvas interaction contract.
- Creating or updating detailed feature specifications in `docs/specs/`.

---

## 2. Core SDD Rules

1. **Spec Before Code:**
   - Do not implement non-trivial features or contract changes without an approved or updated specification in `docs/SPEC.md` or `docs/specs/NNNN-feature-name.md`.
   - Use `docs/specs/_template.md` when authoring a new feature spec.
2. **Explicit Contracts & Edge Cases:**
   - Every spec must define inputs/defaults, deterministic behavior, invariants (e.g., `tile_w > 0`, `alpha == 0`, `+0.5px` grid alignment), and error handling.
3. **Acceptance Criteria Traceability:**
   - Every acceptance criterion (`AC1`, `AC2`, ...) must map to concrete verification (`cargo test`, `cargo clippy -- -D warnings`, `npx tsc --noEmit`, or explicit UI check).
   - Only mark a spec `Implemented` after all acceptance criteria pass.
4. **Architecture & ADR Alignment:**
   - If a spec introduces or modifies an architectural boundary, dependency, or trade-off, update `docs/ARCHITECTURE.md` and create/update an ADR in `docs/adr/` (see `adr-workflow`).

---

## 3. Workflow Checklist

1. Check [`docs/SPEC.md`](../../docs/SPEC.md) and [`docs/specs/README.md`](../../docs/specs/README.md).
2. Create or update the target spec (`Draft` -> `Review` -> `Approved`).
3. Implement backend (`src-tauri/src/`) and frontend (`src/`) changes strictly matching the spec.
4. Run all verification commands and check off every acceptance criterion.
5. Update the spec status to `Implemented` and sync [`docs/specs/README.md`](../../docs/specs/README.md).
