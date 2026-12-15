---
name: canvas-lifecycle-performance
description: Standards for HTML5 Canvas rendering performance, event listener lifecycle cleanup, O(1) transparency queries, and selection state integrity in sprite-slicer.
---

# Skill: canvas-lifecycle-performance

## 1. When to Trigger This Skill
Trigger this skill whenever a task involves:
- Modifying `src/canvas/canvas-preview.ts`, `src/canvas/canvas-renderer.ts`, or `src/canvas/region-editor.ts`.
- Optimizing high-zoom rendering, checkerboard drawing, or grid overlay redraws.
- Managing `window` / `canvas` event listeners and `destroy()` cleanup.
- Updating `RegionEditor` hit-testing, marquee selection, or region deletion/erasing.

---

## 2. Lifecycle & State Integrity Rules

1. **Deterministic Listener Cleanup (`AbortController`):**
   - Every `addEventListener` attached to `window` or `canvas` in `CanvasPreview` (or an extracted `CanvasInputController`) must receive `{ signal: this.abortController.signal }`.
   - Calling `destroy()` must invoke `this.abortController.abort()`, disconnect `ResizeObserver`, and cancel any pending `requestAnimationFrame`.

2. **Separation of Input Handling from Preview Orchestration:**
   - Keep `CanvasPreview` focused on scene state, viewport coordination, and `requestAnimationFrame` scheduling.
   - Delegate pointer, wheel, and keyboard event handling to a dedicated `CanvasInputController` module.

3. **Active Selection Index Consistency:**
   - Whenever `RegionEditor.eraseAtPoint()` removes one or more regions, preserve the reference to the previously active region (if any) and recompute `activeRegionIndex` via `indexOf` (setting it to `null` if the active region itself was erased).
   - Extract shared geometry predicates (e.g., `isPointInRegion(x, y, region)`) instead of duplicating bounding-box checks across `hitTestRegionIndex` and `eraseAtPoint`.

---

## 3. Rendering & Query Performance Rules

1. **Cached `CanvasPattern` for Checkerboard:**
   - Never draw the transparency checkerboard using nested `fillRect` loops over the scaled image dimensions.
   - Generate a 2×2 tile `CanvasPattern` once and fill only the visible intersection rectangle between the image bounds and `[0, 0, canvasWidth, canvasHeight]`.

2. **Viewport Culling for Grid Overlays:**
   - In `drawGridOverlay()`, skip cells whose screen-space bounds fall completely outside `[0, canvasWidth] × [0, canvasHeight]`.
   - Centralize hardcoded canvas colors and font strings in a `RENDER_THEME` constant.

3. **O(1) Cell Transparency Checks (Summed-Area Table):**
   - Avoid scanning every pixel of every cell on every `input` keystroke in `recomputeCachedCells()`.
   - Precompute an integral image (Summed-Area Table) of non-zero alpha pixels once in `setImage()`, allowing `isCellTransparent(x, y, w, h)` to answer in constant `O(1)` time.

---

## 4. Verification Checklist
- [ ] `destroy()` aborts all `window` and `canvas` listeners cleanly.
- [ ] `eraseAtPoint()` keeps `activeRegionIndex` aligned when earlier regions are removed.
- [ ] Checkerboard and grid overlay perform viewport culling and avoid O(N²) `fillRect` loops at high zoom.
- [ ] `npm run typecheck` passes with zero errors.
