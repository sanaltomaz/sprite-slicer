---
name: pixel-canvas-ui
description: Standards for rendering pixel-art spritesheets on HTML5 Canvas, crisp 1px grid overlays, transparency checkerboard backdrops, viewport zoom/pan math, and bidirectional grid input synchronization in sprite-slicer.
---

# Skill: pixel-canvas-ui

## 1. When to Trigger This Skill
Trigger this skill whenever a task involves:
- Rendering or updating the spritesheet preview `<canvas>`.
- Calculating zoom, pan, centering (*Fit to Screen*), or coordinate conversions between screen space and image space.
- Drawing slicing grid lines (`tileW`, `tileH`, `offset`, `spacing`) or visually highlighting empty frames.
- Styling the viewport, checkerboard transparency backdrop, or synchronizing sidebar controls (`Cell Size` vs. `Grid Count`).

---

## 2. Pixel-Art Rendering Invariants

1. **Strict Smoothing Disable (Nearest-Neighbor):**
   - `ctx.imageSmoothingEnabled = false` must be explicitly set **before every `drawImage()` call**, because resizing `canvas.width` or `canvas.height` resets the 2D context internal state back to `true`.
   - The `<canvas>` element must include `image-rendering: pixelated;` in CSS as an additional safeguard.

2. **Separation Between Image Space and Screen Space (Screen-Space Grid):**
   - The image is drawn using the viewport transform matrix (`translate(panX, panY)` + `scale(zoom, zoom)`).
   - Slicing grid lines must **not** be drawn inside `ctx.scale(zoom, zoom)` with `lineWidth = 1`, because zooming would thicken borders proportionally (e.g., `8px` wide at `800%` zoom), obscuring edge pixels of the sprite.
   - Grid lines must be stroked in **screen-space coordinates** with a fixed `1px` thickness, aligned by `Math.floor(pos) + 0.5` to prevent blurry subpixel anti-aliasing.

3. **Redraw Performance Budget (60fps):**
   - `<canvas>` redraws must be scheduled via `requestAnimationFrame` when triggered by continuous events (`wheel`, `mousemove` during pan, or numeric `input`), avoiding multiple renders within the same frame.
   - Visual detection of 100% transparent frames in the preview must be cached in memory whenever the image or grid parameters change, never recomputed frame-by-frame during pan/zoom.

---

## 3. Viewport & Coordinate Math

### Image-to-Screen Transformation (Grid Drawing)
To convert an original image coordinate $(x_{img}, y_{img})$ to screen pixels $(x_{scr}, y_{scr})$:
- $x_{scr} = \lfloor panX + x_{img} \times zoom \rfloor + 0.5$
- $y_{scr} = \lfloor panY + y_{img} \times zoom \rfloor + 0.5$

### Cursor-Anchored Zoom (Mouse-Centered Zoom)
When changing the zoom level from $Z_{old}$ to $Z_{new}$ with the cursor at $(m_x, m_y)$ relative to the canvas, recalculate the pan offset to keep the pixel under the cursor fixed on screen:
- $panX_{new} = m_x - (m_x - panX_{old}) \times \left(\frac{Z_{new}}{Z_{old}}\right)$
- $panY_{new} = m_y - (m_y - panY_{old}) \times \left(\frac{Z_{new}}{Z_{old}}\right)$

### Fit-to-Screen (Initial Framing)
When loading a new spritesheet of dimensions $(W_{img}, H_{img})$ into a viewport of $(W_{vp}, H_{vp})$ with visual safety margin $M$ (e.g., `32px`):
- $zoom = \min\left(\frac{W_{vp} - 2M}{W_{img}}, \frac{H_{vp} - 2M}{H_{img}}\right)$
- $panX = \lfloor (W_{vp} - W_{img} \times zoom) / 2 \rfloor$
- $panY = \lfloor (H_{vp} - H_{img} \times zoom) / 2 \rfloor$

---

## 4. UI Ergonomics & State Synchronization

1. **Layout Architecture:**
   - Compact top bar (`48px` height) for primary file open action, image metadata (`name.ext — WxH px`), and quick zoom presets (`Fit`, `100%`, `200%`, `400%`).
   - Fixed sidebar (`280px` width) with controls grouped into: **Grid Mode**, **Dimensions/Count**, **Offset & Spacing**, **Filters**, and **Export**.
   - Main area (`1fr`) dedicated exclusively to the canvas viewport with a neutral dark checkerboard background (`#18181b` / `#222226`) to preserve contrast for both light and dark sprites.

2. **Bidirectional Sync Without Infinite Loops:**
   - **Size Mode (`Cell Size`):** Changing `tileW` or `tileH` updates the `cols` and `rows` indicators/fields using:
     - $cols = \lfloor (W_{img} - offsetX + spacingX) / (tileW + spacingX) \rfloor$
     - $rows = \lfloor (H_{img} - offsetY + spacingY) / (tileH + spacingY) \rfloor$
   - **Count Mode (`Grid Count`):** Changing `cols` or `rows` recalculates `tileW` and `tileH` using:
     - $tileW = \lfloor (W_{img} - offsetX - (cols - 1) \times spacingX) / cols \rfloor$
     - $tileH = \lfloor (H_{img} - offsetY - (rows - 1) \times spacingY) / rows \rfloor$
   - Programmatic updates to secondary inputs must not trigger user input listeners.

3. **Navigation Gestures:**
   - `Wheel` (Scroll): Cursor-centered zoom (recommended range: `0.1x` to `32x`).
   - `Middle Mouse Drag` or `Space + Left Drag`: Free viewport pan, switching cursor to `grab` / `grabbing`.
   - `Drag & Drop` of a file onto the viewport: Displays a visual drop overlay and loads the image immediately.

---

## 5. Visual Validation Checklist
- [ ] Pixel art remains perfectly crisp at `800%` zoom or higher, with no blurred edges.
- [ ] Grid lines maintain a constant `1px` thickness regardless of zoom level.
- [ ] Mouse-wheel zooming keeps the pixel under the cursor locked directly beneath the pointer.
- [ ] Window resizing adjusts the internal `<canvas>` size (`width`/`height` scaled by `devicePixelRatio` or `1:1` CSS) without distorting image aspect ratio.