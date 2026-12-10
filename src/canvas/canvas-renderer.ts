import type { CellRect, GridParams } from "../grid-math";
import { HANDLE_SIZE_PX, type RegionEditor, type ToolMode } from "./region-editor";
import type { CanvasViewport } from "./viewport";

const CHECKER_SIZE_PX = 16;

export interface RenderSceneParams {
  ctx: CanvasRenderingContext2D;
  canvasWidth: number;
  canvasHeight: number;
  image: HTMLImageElement | null;
  viewport: CanvasViewport;
  cells: CellRect[];
  grid: GridParams;
  editor: RegionEditor;
  toolMode: ToolMode;
}

export function renderScene(params: RenderSceneParams): void {
  const { ctx, canvasWidth, canvasHeight, image, viewport } = params;
  ctx.clearRect(0, 0, canvasWidth, canvasHeight);

  if (!image) {
    return;
  }

  const imgScreenX = Math.floor(viewport.panX);
  const imgScreenY = Math.floor(viewport.panY);
  const imgScreenW = Math.ceil(image.naturalWidth * viewport.zoom);
  const imgScreenH = Math.ceil(image.naturalHeight * viewport.zoom);

  drawCheckerboard(ctx, imgScreenX, imgScreenY, imgScreenW, imgScreenH);

  ctx.save();
  ctx.translate(viewport.panX, viewport.panY);
  ctx.scale(viewport.zoom, viewport.zoom);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(image, 0, 0);
  ctx.restore();

  drawGridOverlay(ctx, viewport, params.cells, params.grid.skipEmpty);
  drawSelectedRegions(ctx, viewport, params.editor, params.toolMode);
}

function drawCheckerboard(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number
): void {
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();

  ctx.fillStyle = "#18181b";
  ctx.fillRect(x, y, w, h);

  ctx.fillStyle = "#222226";
  const cols = Math.ceil(w / CHECKER_SIZE_PX);
  const rows = Math.ceil(h / CHECKER_SIZE_PX);
  for (let row = 0; row < rows; row += 1) {
    for (let col = 0; col < cols; col += 1) {
      if ((row + col) % 2 === 1) {
        ctx.fillRect(
          x + col * CHECKER_SIZE_PX,
          y + row * CHECKER_SIZE_PX,
          CHECKER_SIZE_PX,
          CHECKER_SIZE_PX
        );
      }
    }
  }
  ctx.restore();
}

function drawGridOverlay(
  ctx: CanvasRenderingContext2D,
  viewport: CanvasViewport,
  cells: CellRect[],
  skipEmpty: boolean
): void {
  if (cells.length === 0) {
    return;
  }

  ctx.save();
  ctx.lineWidth = 1;

  for (const cell of cells) {
    const { x1, y1, rectW, rectH } = viewport.imageRectToScreen(cell.x, cell.y, cell.w, cell.h);

    if (skipEmpty && cell.isEmpty) {
      ctx.fillStyle = "rgba(24, 24, 27, 0.55)";
      ctx.fillRect(x1, y1, rectW, rectH);
      ctx.strokeStyle = "rgba(161, 161, 170, 0.35)";
    } else {
      ctx.strokeStyle = "rgba(56, 189, 248, 0.85)";
    }

    ctx.strokeRect(x1, y1, rectW, rectH);
  }

  ctx.restore();
}

function drawSelectedRegions(
  ctx: CanvasRenderingContext2D,
  viewport: CanvasViewport,
  editor: RegionEditor,
  toolMode: ToolMode
): void {
  const regions = editor.getSelectedRegions();
  const activeIndex = editor.getActiveIndex();
  const draft = editor.computeDraftRegion();

  if (regions.length === 0 && !draft) {
    return;
  }

  ctx.save();
  ctx.lineWidth = 1;
  ctx.font = "600 10px ui-monospace, SFMono-Regular, Menlo, monospace";
  ctx.textBaseline = "top";

  regions.forEach((region, index) => {
    const isActive = index === activeIndex;
    const { x1, y1, rectW, rectH } = viewport.imageRectToScreen(
      region.x,
      region.y,
      region.w,
      region.h
    );

    ctx.fillStyle = isActive ? "rgba(251, 191, 36, 0.22)" : "rgba(34, 197, 94, 0.24)";
    ctx.fillRect(x1, y1, rectW, rectH);

    ctx.strokeStyle = isActive ? "#fbbf24" : "rgba(74, 222, 128, 0.95)";
    ctx.strokeRect(x1, y1, rectW, rectH);

    if (rectW >= 20 && rectH >= 14) {
      const label = isActive ? `${index} (${region.w}×${region.h})` : String(index);
      const textW = ctx.measureText(label).width;
      ctx.fillStyle = "rgba(9, 9, 11, 0.78)";
      ctx.fillRect(x1 + 1, y1 + 1, textW + 6, 13);
      ctx.fillStyle = isActive ? "#fde68a" : "#86efac";
      ctx.fillText(label, x1 + 4, y1 + 2);
    }

    if (isActive && toolMode === "select") {
      const handles = editor.getHandleScreenPoints(region, viewport);
      const half = Math.floor(HANDLE_SIZE_PX / 2);
      for (const pt of Object.values(handles)) {
        ctx.fillStyle = "#09090b";
        ctx.fillRect(pt.x - half - 1, pt.y - half - 1, HANDLE_SIZE_PX + 2, HANDLE_SIZE_PX + 2);
        ctx.fillStyle = "#fbbf24";
        ctx.fillRect(pt.x - half, pt.y - half, HANDLE_SIZE_PX, HANDLE_SIZE_PX);
      }
    }
  });

  if (draft) {
    const { x1, y1, rectW, rectH } = viewport.imageRectToScreen(draft.x, draft.y, draft.w, draft.h);

    ctx.fillStyle = "rgba(56, 189, 248, 0.2)";
    ctx.fillRect(x1, y1, rectW, rectH);

    ctx.setLineDash([4, 3]);
    ctx.strokeStyle = "#38bdf8";
    ctx.strokeRect(x1, y1, rectW, rectH);
    ctx.setLineDash([]);

    const sizeLabel = `${draft.w}×${draft.h}`;
    const textW = ctx.measureText(sizeLabel).width;
    ctx.fillStyle = "rgba(9, 9, 11, 0.85)";
    ctx.fillRect(x1 + 1, y1 + 1, textW + 6, 13);
    ctx.fillStyle = "#bae6fd";
    ctx.fillText(sizeLabel, x1 + 4, y1 + 2);
  }

  ctx.restore();
}
