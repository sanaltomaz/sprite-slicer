import { computeGridCells, type CellRect, type GridParams } from "../grid-math";
import type { SliceRegion } from "../ipc";
import { CanvasInputController } from "./canvas-input";
import { renderScene } from "./canvas-renderer";
import { RegionEditor, type ToolMode } from "./region-editor";
import { CanvasViewport } from "./viewport";

export type { GridParams } from "../grid-math";
export type { ToolMode } from "./region-editor";

interface AlphaSummedAreaTable {
  width: number;
  height: number;
  stride: number;
  sums: Uint32Array;
}

function buildAlphaSummedAreaTable(image: HTMLImageElement): AlphaSummedAreaTable | null {
  const width = image.naturalWidth;
  const height = image.naturalHeight;
  if (width <= 0 || height <= 0) {
    return null;
  }

  const offscreen = document.createElement("canvas");
  offscreen.width = width;
  offscreen.height = height;
  const offCtx = offscreen.getContext("2d");
  if (!offCtx) {
    return null;
  }

  offCtx.drawImage(image, 0, 0);
  const { data } = offCtx.getImageData(0, 0, width, height);
  const stride = width + 1;
  const sums = new Uint32Array(stride * (height + 1));

  for (let y = 0; y < height; y += 1) {
    const dataRow = y * width;
    const satRow = (y + 1) * stride;
    const satPrevRow = y * stride;
    let rowSum = 0;

    for (let x = 0; x < width; x += 1) {
      if (data[(dataRow + x) * 4 + 3] !== 0) {
        rowSum += 1;
      }
      sums[satRow + x + 1] = rowSum + sums[satPrevRow + x + 1];
    }
  }

  return { width, height, stride, sums };
}

function isRectTransparent(
  sat: AlphaSummedAreaTable,
  startX: number,
  startY: number,
  w: number,
  h: number
): boolean {
  const x0 = Math.max(0, Math.min(sat.width, startX));
  const y0 = Math.max(0, Math.min(sat.height, startY));
  const x1 = Math.max(0, Math.min(sat.width, startX + w));
  const y1 = Math.max(0, Math.min(sat.height, startY + h));
  if (x1 <= x0 || y1 <= y0) {
    return true;
  }

  const { sums, stride } = sat;
  const opaqueCount =
    sums[y1 * stride + x1] -
    sums[y0 * stride + x1] -
    sums[y1 * stride + x0] +
    sums[y0 * stride + x0];
  return opaqueCount === 0;
}

export class CanvasPreview {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly container: HTMLElement;
  private readonly viewport = new CanvasViewport();
  private readonly editor = new RegionEditor();
  private readonly inputController: CanvasInputController;
  private readonly onZoomChange?: (zoom: number) => void;
  private readonly onSelectionChange?: (
    regions: SliceRegion[],
    activeIndex: number | null
  ) => void;

  private image: HTMLImageElement | null = null;
  private alphaSat: AlphaSummedAreaTable | null = null;
  private cachedCells: CellRect[] = [];
  private toolMode: ToolMode = "pan";

  private grid: GridParams = {
    tileW: 64,
    tileH: 64,
    offsetX: 0,
    offsetY: 0,
    marginRight: 0,
    marginBottom: 0,
    spacingX: 0,
    spacingY: 0,
    skipEmpty: true,
  };

  private rafId: number | null = null;
  private readonly resizeObserver: ResizeObserver;

  constructor(
    canvas: HTMLCanvasElement,
    container: HTMLElement,
    onZoomChange?: (zoom: number) => void,
    onSelectionChange?: (regions: SliceRegion[], activeIndex: number | null) => void
  ) {
    const context = canvas.getContext("2d");
    if (!context) {
      throw new Error("Failed to acquire 2D canvas rendering context.");
    }

    this.canvas = canvas;
    this.ctx = context;
    this.container = container;
    this.onZoomChange = onZoomChange;
    this.onSelectionChange = onSelectionChange;

    this.resizeObserver = new ResizeObserver(() => {
      this.syncCanvasSize();
      this.scheduleRender();
    });
    this.resizeObserver.observe(this.container);
    this.syncCanvasSize();

    this.inputController = new CanvasInputController(canvas, this.viewport, this.editor, {
      getImageDimensions: () =>
        this.image
          ? { width: this.image.naturalWidth, height: this.image.naturalHeight }
          : null,
      getToolMode: () => this.toolMode,
      onZoomChange: () => this.onZoomChange?.(this.viewport.zoom),
      onSelectionChange: () => this.emitSelectionChange(),
      onRequestRender: () => this.scheduleRender(),
    });
  }

  public setImage(image: HTMLImageElement | null): void {
    this.image = image;
    this.alphaSat = image ? buildAlphaSummedAreaTable(image) : null;
    this.editor.clearSelection();
    this.emitSelectionChange();
    this.recomputeCachedCells();

    if (image) {
      this.fitToScreen();
    } else {
      this.scheduleRender();
    }
  }

  public setGrid(params: GridParams): void {
    this.grid = { ...params };
    this.recomputeCachedCells();
    this.scheduleRender();
  }

  public setToolMode(mode: ToolMode): void {
    this.toolMode = mode;
    this.inputController.updateCursor();
    this.scheduleRender();
  }

  public getSelectedRegions(): SliceRegion[] {
    return this.editor.getSelectedRegions();
  }

  public updateActiveRegion(next: SliceRegion): void {
    if (!this.image) {
      return;
    }
    if (this.editor.updateActiveRegion(next, this.image.naturalWidth, this.image.naturalHeight)) {
      this.emitSelectionChange();
      this.scheduleRender();
    }
  }

  public clearSelection(): void {
    if (this.editor.clearSelection()) {
      this.emitSelectionChange();
      this.scheduleRender();
    }
  }

  public setZoom(targetZoom: number): void {
    this.viewport.zoomAroundPoint(targetZoom, this.canvas.width / 2, this.canvas.height / 2);
    this.onZoomChange?.(this.viewport.zoom);
    this.scheduleRender();
  }

  public fitToScreen(): void {
    if (!this.image) {
      return;
    }
    this.viewport.fitToScreen(
      this.canvas.width,
      this.canvas.height,
      this.image.naturalWidth,
      this.image.naturalHeight
    );
    this.onZoomChange?.(this.viewport.zoom);
    this.scheduleRender();
  }

  public destroy(): void {
    this.inputController.destroy();
    this.resizeObserver.disconnect();
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  private syncCanvasSize(): void {
    const width = Math.max(1, Math.floor(this.container.clientWidth));
    const height = Math.max(1, Math.floor(this.container.clientHeight));
    if (this.canvas.width !== width || this.canvas.height !== height) {
      this.canvas.width = width;
      this.canvas.height = height;
    }
  }

  private recomputeCachedCells(): void {
    if (!this.image) {
      this.cachedCells = [];
      return;
    }
    this.cachedCells = computeGridCells(
      this.image.naturalWidth,
      this.image.naturalHeight,
      this.grid,
      (x, y, w, h) =>
        this.alphaSat ? isRectTransparent(this.alphaSat, x, y, w, h) : false
    );
  }

  private scheduleRender(): void {
    if (this.rafId !== null) {
      return;
    }
    this.rafId = requestAnimationFrame(() => {
      this.rafId = null;
      renderScene({
        ctx: this.ctx,
        canvasWidth: this.canvas.width,
        canvasHeight: this.canvas.height,
        image: this.image,
        viewport: this.viewport,
        cells: this.cachedCells,
        grid: this.grid,
        editor: this.editor,
        toolMode: this.toolMode,
      });
    });
  }

  private emitSelectionChange(): void {
    this.onSelectionChange?.(this.editor.getSelectedRegions(), this.editor.getActiveIndex());
  }
}
