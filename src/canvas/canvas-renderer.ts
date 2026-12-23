import type { CellRect, GridParams } from "../grid-math";
import { HANDLE_SIZE_PX, type RegionEditor, type ToolMode } from "./region-editor";
import type { CanvasViewport } from "./viewport";

const CHECKER_SIZE_PX = 16;

const RENDER_THEME = {
  font: '400 14px "DotGothic16", ui-monospace, monospace',
  checkerDark: "#191625",
  checkerLight: "#231f33",
  emptyCellFill: "rgba(24, 24, 27, 0.55)",
  emptyCellStroke: "rgba(161, 161, 170, 0.35)",
  activeCellStroke: "rgba(56, 189, 248, 0.85)",
  regionActiveFill: "rgba(251, 191, 36, 0.22)",
  regionInactiveFill: "rgba(34, 197, 94, 0.24)",
  regionActiveStroke: "#fbbf24",
  regionInactiveStroke: "rgba(74, 222, 128, 0.95)",
  regionActiveText: "#fde68a",
  regionInactiveText: "#86efac",
  labelBackdrop: "rgba(9, 9, 11, 0.78)",
  handleOutline: "#09090b",
  handleFill: "#fbbf24",
  draftFill: "rgba(56, 189, 248, 0.2)",
  draftStroke: "#38bdf8",
  draftBackdrop: "rgba(9, 9, 11, 0.85)",
  draftText: "#bae6fd",
  draftDash: [4, 3] as const,
} as const;

const checkerPatternCache = new WeakMap<CanvasRenderingContext2D, CanvasPattern | null>();

function getCheckerPattern(ctx: CanvasRenderingContext2D): CanvasPattern | null {
  if (checkerPatternCache.has(ctx)) {
    return checkerPatternCache.get(ctx) ?? null;
  }

  const tile = document.createElement("canvas");
  tile.width = CHECKER_SIZE_PX * 2;
  tile.height = CHECKER_SIZE_PX * 2;
  const tileCtx = tile.getContext("2d");
  if (!tileCtx) {
    checkerPatternCache.set(ctx, null);
    return null;
  }

  tileCtx.fillStyle = RENDER_THEME.checkerDark;
  tileCtx.fillRect(0, 0, tile.width, tile.height);
  tileCtx.fillStyle = RENDER_THEME.checkerLight;
  tileCtx.fillRect(CHECKER_SIZE_PX, 0, CHECKER_SIZE_PX, CHECKER_SIZE_PX);
  tileCtx.fillRect(0, CHECKER_SIZE_PX, CHECKER_SIZE_PX, CHECKER_SIZE_PX);

  const pattern = ctx.createPattern(tile, "repeat");
  checkerPatternCache.set(ctx, pattern);
  return pattern;
}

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

  drawCheckerboard(ctx, imgScreenX, imgScreenY, imgScreenW, imgScreenH, canvasWidth, canvasHeight);

  ctx.save();
  ctx.translate(viewport.panX, viewport.panY);
  ctx.scale(viewport.zoom, viewport.zoom);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(image, 0, 0);
  ctx.restore();

  drawGridOverlay(ctx, viewport, params.cells, params.grid.skipEmpty, canvasWidth, canvasHeight);
  drawSelectedRegions(ctx, viewport, params.editor, params.toolMode);
}

function drawCheckerboard(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  canvasWidth: number,
  canvasHeight: number
): void {
  const visLeft = Math.max(0, x);
  const visTop = Math.max(0, y);
  const visRight = Math.min(canvasWidth, x + w);
  const visBottom = Math.min(canvasHeight, y + h);
  const visW = visRight - visLeft;
  const visH = visBottom - visTop;

  if (visW <= 0 || visH <= 0) {
    return;
  }

  const pattern = getCheckerPattern(ctx);
  if (!pattern) {
    ctx.fillStyle = RENDER_THEME.checkerDark;
    ctx.fillRect(visLeft, visTop, visW, visH);
    return;
  }

  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = pattern;
  ctx.fillRect(visLeft - x, visTop - y, visW, visH);
  ctx.restore();
}

function drawGridOverlay(
  ctx: CanvasRenderingContext2D,
  viewport: CanvasViewport,
  cells: CellRect[],
  skipEmpty: boolean,
  canvasWidth: number,
  canvasHeight: number
): void {
  if (cells.length === 0) {
    return;
  }

  ctx.save();
  ctx.lineWidth = 1;

  for (const cell of cells) {
    const { x1, y1, rectW, rectH } = viewport.imageRectToScreen(cell.x, cell.y, cell.w, cell.h);
    if (x1 + rectW < 0 || y1 + rectH < 0 || x1 > canvasWidth || y1 > canvasHeight) {
      continue;
    }

    if (skipEmpty && cell.isEmpty) {
      ctx.fillStyle = RENDER_THEME.emptyCellFill;
      ctx.fillRect(x1, y1, rectW, rectH);
      ctx.strokeStyle = RENDER_THEME.emptyCellStroke;
    } else {
      ctx.strokeStyle = RENDER_THEME.activeCellStroke;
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
  ctx.font = RENDER_THEME.font;
  ctx.textBaseline = "top";

  regions.forEach((region, index) => {
    const isActive = index === activeIndex;
    const { x1, y1, rectW, rectH } = viewport.imageRectToScreen(
      region.x,
      region.y,
      region.w,
      region.h
    );

    ctx.fillStyle = isActive ? RENDER_THEME.regionActiveFill : RENDER_THEME.regionInactiveFill;
    ctx.fillRect(x1, y1, rectW, rectH);

    ctx.strokeStyle = isActive
      ? RENDER_THEME.regionActiveStroke
      : RENDER_THEME.regionInactiveStroke;
    ctx.strokeRect(x1, y1, rectW, rectH);

    if (rectW >= 22 && rectH >= 18) {
      const label = isActive ? `${index} (${region.w}×${region.h})` : String(index);
      const textW = ctx.measureText(label).width;
      ctx.fillStyle = RENDER_THEME.labelBackdrop;
      ctx.fillRect(x1 + 1, y1 + 1, textW + 6, 17);
      ctx.fillStyle = isActive ? RENDER_THEME.regionActiveText : RENDER_THEME.regionInactiveText;
      ctx.fillText(label, x1 + 4, y1 + 2);
    }

    if (isActive && toolMode === "select") {
      const handles = editor.getHandleScreenPoints(region, viewport);
      const half = Math.floor(HANDLE_SIZE_PX / 2);
      for (const pt of Object.values(handles)) {
        ctx.fillStyle = RENDER_THEME.handleOutline;
        ctx.fillRect(pt.x - half - 1, pt.y - half - 1, HANDLE_SIZE_PX + 2, HANDLE_SIZE_PX + 2);
        ctx.fillStyle = RENDER_THEME.handleFill;
        ctx.fillRect(pt.x - half, pt.y - half, HANDLE_SIZE_PX, HANDLE_SIZE_PX);
      }
    }
  });

  if (draft) {
    const { x1, y1, rectW, rectH } = viewport.imageRectToScreen(draft.x, draft.y, draft.w, draft.h);

    ctx.fillStyle = RENDER_THEME.draftFill;
    ctx.fillRect(x1, y1, rectW, rectH);

    ctx.setLineDash([...RENDER_THEME.draftDash]);
    ctx.strokeStyle = RENDER_THEME.draftStroke;
    ctx.strokeRect(x1, y1, rectW, rectH);
    ctx.setLineDash([]);

    const sizeLabel = `${draft.w}×${draft.h}`;
    const textW = ctx.measureText(sizeLabel).width;
    ctx.fillStyle = RENDER_THEME.draftBackdrop;
    ctx.fillRect(x1 + 1, y1 + 1, textW + 6, 17);
    ctx.fillStyle = RENDER_THEME.draftText;
    ctx.fillText(sizeLabel, x1 + 4, y1 + 2);
  }

  ctx.restore();
}
