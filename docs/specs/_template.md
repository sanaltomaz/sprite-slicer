# SPEC-NNNN: Short Feature Title

- **Status:** `Draft` | `Review` | `Approved` | `Implemented` | `Deprecated`
- **Author:** `<name>`
- **Date:** `YYYY-MM-DD`
- **Related Requirements:** `RFxx` / `RNFxx` (in `docs/SPEC.md`)
- **Related ADRs:** [ADR-XXXX](../adr/XXXX-title.md)

## 1. Context & Goal

Describe why this feature or change is needed and what user or system outcome it achieves.

## 2. Scope

### In Scope
- Item 1

### Out of Scope
- Item 1

## 3. Functional & Contract Specification

### Inputs / Configuration
- Field / parameter names, types, defaults, and constraints.

### Behavior & Invariants
1. Exact deterministic behavior.
2. Coordinate math, naming patterns, or state transitions.

### IPC / Module Interface (if applicable)
- Command / function signatures and `camelCase` <-> `snake_case` mappings.

## 4. Edge Cases & Error Handling

| Scenario | Expected Behavior | Error / Feedback |
| :--- | :--- | :--- |
| Invalid input (e.g., `tile_w == 0`) | Fail fast before side effects | Descriptive error string |

## 5. Acceptance Criteria

- [ ] AC1: Observable behavior verified by unit/integration test or manual check.
- [ ] AC2: Zero warnings in `cargo clippy -- -D warnings` and `npx tsc --noEmit`.
- [ ] AC3: `docs/ARCHITECTURE.md` and `docs/adr/` updated if contracts or boundaries changed.

## 6. Traceability

- **Implementation files:** `path/to/file`
- **Test files:** `path/to/test`
