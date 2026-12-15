---
name: pixel-canvas-ui
description: Standards for rendering pixel-art spritesheets on HTML5 Canvas, crisp 1px grid overlays, transparency checkerboard backdrops, viewport zoom/pan math, and bidirectional grid input synchronization in sprite-slicer.
---

# Skill: pixel-canvas-ui

## 1. When to Trigger
- Modifying viewport zoom/pan math (`src/canvas/viewport.ts`) or pixel-art/grid rendering (`src/canvas/canvas-renderer.ts`).
- Updating bidirectional synchronization between `Cell Size` and `Grid Count` (`src/grid-math.ts`, `src/ui/grid-panel.ts`).

## 2. Pixel-Art & Coordinate Invariants

1. **Nearest-Neighbor Rendering:**
   - Set `ctx.imageSmoothingEnabled = false` before every `drawImage()` call (resizing `<canvas>` resets 2D context state).
   - Keep `image-rendering: pixelated;` on the `<canvas>` CSS.

2. **Screen-Space 1px Grid:**
   - Draw the image under `translate(panX, panY)` + `scale(zoom, zoom)`, but stroke grid lines and region overlays in **screen-space** with `lineWidth = 1` aligned at `Math.floor(pos) + 0.5` so zoom never thickens or blurs grid lines.

3. **60fps Redraw Scheduling:**
   - Coalesce continuous redraws (`wheel`, `mousemove`, `input`) through `requestAnimationFrame`.

## 3. Viewport & Grid Math

- **Image → Screen:** $x_{scr} = \lfloor panX + x_{img} \times zoom \rfloor + 0.5$ (same for $y$).
- **Cursor-Anchored Zoom:** $panX_{new} = m_x - (m_x - panX_{old}) \times (Z_{new} / Z_{old})$ (same for $panY$).
- **Fit-to-Screen:** $zoom = \min((W_{vp} - 2M) / W_{img}, (H_{vp} - 2M) / H_{img})$, centered with `Math.floor`.
- **Bidirectional Sync (No Loops):** Guard programmatic input updates with a sync flag (`isSyncing`) so updating `cols`/`rows` from `tileW`/`tileH` (or vice versa) never re-triggers input listeners.

## 4. Checklist
- [ ] Sprites remain crisp at `800%+` zoom; grid lines stay `1px` sharp.
- [ ] Wheel zoom keeps the pixel under the cursor anchored.
- [ ] Canvas resize updates backing dimensions without aspect-ratio distortion.