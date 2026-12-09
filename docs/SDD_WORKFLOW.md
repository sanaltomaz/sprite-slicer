# Spec-Driven Design (SDD) Workflow

`sprite-slicer` follows **Spec-Driven Design (SDD)**: behavior, contracts, and acceptance criteria are specified in Markdown before implementation begins.

## Core Principles

1. **Specification First:** Non-trivial features, IPC contract changes, and behavioral changes start with a spec update or a new feature spec in `docs/specs/`.
2. **Single Source of Truth:** `docs/SPEC.md` defines product-level MVP requirements (`RF01`–`RF05`, `RNF01`–`RNF03`). Detailed feature specs in `docs/specs/` elaborate individual capabilities, edge cases, and acceptance criteria.
3. **Traceable Verification:** Every acceptance criterion in a spec must map to automated tests (`cargo test`, unit/integration checks) or explicit manual verification steps before the spec is marked `Implemented`.
4. **Architecture Sync:** Whenever a spec introduces or alters an architectural boundary, data contract, or key technical trade-off, record it in `docs/ARCHITECTURE.md` and create an ADR in `docs/adr/`.

## Spec Lifecycle

| Status | Meaning |
| :--- | :--- |
| `Draft` | Initial problem statement, scope, and proposed contracts under authoring. |
| `Review` | Ready for design review against `docs/SPEC.md`, `docs/ARCHITECTURE.md`, and existing ADRs. |
| `Approved` | Contract and acceptance criteria agreed; ready for implementation. |
| `Implemented` | Code and tests match all acceptance criteria and pass static checks. |
| `Deprecated` | Superseded by a newer spec or removed from scope. |

## Step-by-Step Process

1. **Check Existing Specs:** Review [SPEC.md](SPEC.md) and [docs/specs/](specs/README.md) to see whether to update an existing requirement or create a new spec `docs/specs/NNNN-feature-name.md` from [`_template.md`](specs/_template.md).
2. **Define Contracts & Edge Cases:** Document inputs, outputs, IPC shapes, invariants, error messages, and boundary conditions.
3. **Check ADR Need:** If the change alters architecture, dependencies, IPC boundaries, or rendering strategy, draft an ADR in `docs/adr/` (see [ADR Index](adr/README.md)).
4. **Implement Against the Spec:** Write backend (`src-tauri/src/`) and frontend (`src/`) code strictly adhering to the approved spec.
5. **Verify & Update Status:** Run tests and static analysis (`cargo test`, `cargo clippy -- -D warnings`, `npx tsc --noEmit`), verify every acceptance criterion, and update the spec status to `Implemented`.
