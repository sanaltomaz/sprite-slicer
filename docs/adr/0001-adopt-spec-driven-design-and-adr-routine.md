# ADR-0001: Adopt Spec-Driven Design and ADR Routine

- **Status:** `Accepted`
- **Date:** `2026-12-08`
- **Deciders:** Project maintainers
- **Related Specs:** [`docs/SDD_WORKFLOW.md`](../SDD_WORKFLOW.md), [`docs/SPEC.md`](../SPEC.md)

## Context

`sprite-slicer` is transitioning from initial product specification (`docs/SPEC.md`) and architecture design (`docs/ARCHITECTURE.md`) into active implementation across Rust (`src-tauri/`) and TypeScript (`src/`). Without a structured workflow, IPC contracts, slicing invariants, and canvas rendering rules risk drifting from documentation.

## Decision

Adopt two complementary engineering practices:
1. **Spec-Driven Design (SDD):** All non-trivial features and contract changes must be specified in `docs/specs/` (using `docs/specs/_template.md`) before implementation, and verified against explicit acceptance criteria.
2. **Architecture Decision Records (ADRs):** All significant architectural or design changes must be recorded in `docs/adr/` with an explicit **Points of Change** section highlighting affected modules, contracts, and documentation.

## Alternatives Considered

- **Ad-hoc documentation updates in `README.md` only:** Rejected because it lacks acceptance criteria traceability and historical context for why decisions were made.
- **Heavyweight RFC process:** Rejected as disproportionate for a focused desktop utility.

## Consequences

### Positive
- Clear contract-first alignment between frontend TypeScript and backend Rust.
- Auditable history of why architectural boundaries exist and what files they impact.
- Direct integration with repository AI skills (`.agents/skills/`).

### Negative / Trade-offs
- Requires updating a spec or ADR alongside non-trivial changes, adding minor upfront documentation effort.

## Points of Change

- **Documentation (`docs/`):** Added [`docs/SDD_WORKFLOW.md`](../SDD_WORKFLOW.md), [`docs/specs/README.md`](../specs/README.md), [`docs/specs/_template.md`](../specs/_template.md), [`docs/adr/README.md`](README.md), [`docs/adr/0000-template.md`](0000-template.md), and baseline ADRs `0001`–`0003`.
- **Contributor Workflow:** Updated [`CONTRIBUTING.md`](../../CONTRIBUTING.md) and [`README.md`](../../README.md).
- **Agent Skills (`.agents/skills/`):** Added `spec-driven-design` and `adr-workflow` skills, and updated `conventional-git-flow`.
- **Verification:** Pre-commit and PR reviews verify spec/ADR alignment whenever contracts or architecture change.
