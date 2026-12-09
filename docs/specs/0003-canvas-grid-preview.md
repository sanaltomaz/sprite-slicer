# SPEC-0003: Interactive Canvas Grid Preview & UI Sync

- **Status:** `Approved`
- **Author:** `sprite-slicer`
- **Date:** `2026-12-08`
- **Related Requirements:** `RF02`, `RF03`, `RF04`, `RNF02` (in `docs/SPEC.md`)
- **Related ADRs:** [ADR-0001](../adr/0001-adopt-spec-driven-design-and-adr-routine.md)

## 1. Context & Goal

Provide a 60fps pixel-accurate HTML5 `<canvas>` preview (`src/canvas-preview.ts`) with nearest-neighbor scaling, checkerboard transparency backdrop, screen-space `1px` grid overlay, zoom/pan gestures, and bidirectional sidebar input synchronization (`src/main.ts`).

## 2. Scope

### In Scope
- `CanvasPreview` class with `requestAnimationFrame` scheduling and `imageSmoothingEnabled = false`.
- Checkerboard background (`#18181b` / `#222226`), `1px` screen-space grid lines (`Math.floor(pos) + 0.5`), and optional cached empty-tile dimming.
- Cursor-anchored wheel zoom (`0.1x`–`32x`), `Fit` / `100%` / `200%` / `400%` presets, and middle-mouse / `Space + drag` pan.
- Bidirectional sync between `Cell Size` (`tileW`, `tileH`) and `Grid Count` (`cols`, `rows`) without infinite event loops.

### Out of Scope
- Disk export and PNG encoding (covered by `SPEC-0001` and `SPEC-0002`).

## 3. Functional & Contract Specification

### Inputs / Configuration
- `GridParams`: `tileW`, `tileH`, `offsetX`, `offsetY`, `spacingX`, `spacingY`, `skipEmpty`.
- `GridMode`: `'size' | 'count'`.

### Behavior & Invariants
1. **Pixel-Art Crispness:** Set `ctx.imageSmoothingEnabled = false` before every `drawImage` and apply `image-rendering: pixelated` in CSS.
2. **Screen-Space Grid:** Convert image coordinates with `Math.floor(pan + coord * zoom) + 0.5` and stroke at `lineWidth = 1` outside the image scale transform.
3. **Cached Empty-Cell Inspection:** Inspect offscreen `ImageData` only when the loaded image or grid parameters change, never per pan/zoom frame.
4. **Bidirectional Sync:**
   - Size mode: `cols = Math.floor((imgW - offsetX + spacingX) / (tileW + spacingX))`
   - Count mode: `tileW = Math.floor((imgW - offsetX - (cols - 1) * spacingX) / cols)`
   - Guard against `<= 0` divisors and programmatic feedback loops.

## 4. Edge Cases & Error Handling

| Scenario | Expected Behavior | Error / Feedback |
| :--- | :--- | :--- |
| No image loaded | Render empty viewport placeholder prompt | Export button disabled |
| `tileW <= 0` or `tileH <= 0` | Skip grid overlay drawing without throwing | Highlight invalid state / disable export |
| Window resize (`ResizeObserver`) | Resize backing canvas cleanly and schedule redraw | Maintain aspect ratio |

## 5. Acceptance Criteria

- [ ] AC1: `npx tsc --noEmit` passes with zero errors in strict mode.
- [ ] AC2: Grid lines remain `1px` sharp across zoom levels (`10%`–`3200%`) with `imageSmoothingEnabled = false`.
- [ ] AC3: Switching between `Cell Size` and `Grid Count` updates paired fields without triggering recursive input loops.

## 6. Traceability

- **Implementation files:** `index.html`, `src/styles.css`, `src/canvas-preview.ts`, `src/main.ts`
- **Test files:** `npx tsc --noEmit`
