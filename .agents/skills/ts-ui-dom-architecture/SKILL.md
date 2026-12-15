---
name: ts-ui-dom-architecture
description: TypeScript UI and DOM architecture standards for sprite-slicer, enforcing centralized DOM queries in src/dom.ts, modular panel controllers, async image load race guards, safe grid math, and clean CSS.
---

# Skill: ts-ui-dom-architecture

## 1. When to Trigger This Skill
Trigger this skill whenever a task involves:
- Refactoring `src/dom.ts`, `src/grid-math.ts`, `src/ui/grid-panel.ts`, `src/ui/region-inspector.ts`, or `src/styles.css`.
- Adding or reorganizing DOM element references, event bindings, or sidebar/toolbar controllers.
- Fixing async image loading race conditions or edge-case math guards.

---

## 2. DOM & UI Modularity Rules

1. **Centralized DOM Queries (`src/dom.ts` Only):**
   - UI modules (`src/ui/*.ts`) must never call `document.getElementById`, `document.querySelector`, or `document.querySelectorAll` directly.
   - All required elements, radio groups (`gridModeRadios`, `toolModeRadios`), and button collections (`zoomPresetButtons`) must be resolved and typed in `AppElements` inside `src/dom.ts`.

2. **Cohesive, Decomposed Panel Initializers:**
   - Avoid monolithic 200+ line `init*` functions.
   - Split `initGridPanel` into focused, single-purpose binders/helpers (e.g., `bindGridInputs`, `bindAutoDetect`, `bindExport`, `bindDragAndDrop`, `createGridSync`).

3. **Async Image Loading Race-Condition Guard:**
   - `loadImageFromPath` must track a monotonic `loadToken` counter.
   - Inside `img.onload` and `img.onerror`, bail out immediately if the captured token no longer matches the latest `loadToken`, preventing stale loads from overwriting newer state.

4. **Defensive Grid Math:**
   - In `computeColsAndRows()` (`src/grid-math.ts`), guard denominators with `Math.max(1, tileW + bounds.spacingX)` and `Math.max(1, tileH + bounds.spacingY)` so invalid/zero inputs never produce `Infinity` or `NaN`.

5. **Dead CSS Removal:**
   - Remove unused CSS classes (such as `.selection-actions` in `src/styles.css`) whenever UI controls are refactored or relocated.

---

## 3. Verification Checklist
- [ ] Zero `document.querySelector*` calls exist outside `src/dom.ts`.
- [ ] `loadImageFromPath` ignores stale `onload`/`onerror` callbacks via `loadToken`.
- [ ] `computeColsAndRows` cannot divide by zero.
- [ ] Unused CSS rules are removed and `npm run typecheck` + `npm run build` pass.
