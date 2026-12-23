import { computeGridCells, type CellRect, type GridParams } from "../grid-math";
import type { SliceRegion } from "../ipc";
import { renderScene } from "./canvas-renderer";
import { RegionEditor, type ToolMode } from "./region-editor";
import { CanvasViewport } from "./viewport";

export type { GridParams } from "../grid-math";
export type { ToolMode } from "./region-editor";

export class CanvasPreview {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly container: HTMLElement;
  private readonly viewport = new CanvasViewport();
  private readonly editor = new RegionEditor();
  private readonly onZoomChange?: (zoom: number) => void;
  private readonly onSelectionChange?: (
    regions: SliceRegion[],
    activeIndex: number | null
  ) => void;

  private image: HTMLImageElement | null = null;
  private imageData: ImageData | null = null;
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
  private isPanning = false;
  private isBrushing = false;
  private isSpacePressed = false;
  private lastPointerX = 0;
  private lastPointerY = 0;
  private readonly abortController = new AbortController();
  private resizeObserver: ResizeObserver;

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
    this.bindEvents();
    this.updateCursor();
  }

  public setImage(image: HTMLImageElement | null): void {
    this.image = image;
    this.imageData = image ? this.extractImageData(image) : null;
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
    this.updateCursor();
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
    this.abortController.abort();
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

  private extractImageData(image: HTMLImageElement): ImageData | null {
    const offscreen = document.createElement("canvas");
    offscreen.width = image.naturalWidth;
    offscreen.height = image.naturalHeight;
    const offCtx = offscreen.getContext("2d");
    if (!offCtx) {
      return null;
    }
    offCtx.drawImage(image, 0, 0);
    return offCtx.getImageData(0, 0, image.naturalWidth, image.naturalHeight);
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
      (x, y, w, h) => this.isCellTransparent(x, y, w, h)
    );
  }

  private isCellTransparent(startX: number, startY: number, w: number, h: number): boolean {
    if (!this.imageData) {
      return false;
    }
    const { data, width } = this.imageData;
    for (let py = startY; py < startY + h; py += 1) {
      const rowOffset = py * width;
      for (let px = startX; px < startX + w; px += 1) {
        if (data[(rowOffset + px) * 4 + 3] !== 0) {
          return false;
        }
      }
    }
    return true;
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

  private updateCursor(): void {
    if (this.isPanning) {
      this.canvas.style.cursor = "grabbing";
    } else if (this.isSpacePressed || this.toolMode === "pan") {
      this.canvas.style.cursor = "grab";
    } else {
      this.canvas.style.cursor = "crosshair";
    }
  }

  private clientToClampedPixel(clientX: number, clientY: number): { x: number; y: number } {
    if (!this.image) {
      return { x: 0, y: 0 };
    }
    return this.viewport.clientToClampedImagePixel(
      clientX,
      clientY,
      this.canvas.getBoundingClientRect(),
      this.image.naturalWidth,
      this.image.naturalHeight
    );
  }

  private eraseAtClientPoint(clientX: number, clientY: number): void {
    if (!this.image) {
      return;
    }
    const pt = this.viewport.clientToImageFloat(
      clientX,
      clientY,
      this.canvas.getBoundingClientRect()
    );
    if (this.editor.eraseAtPoint(pt.x, pt.y)) {
      this.emitSelectionChange();
      this.scheduleRender();
    }
  }

  private bindEvents(): void {
    const { signal } = this.abortController;

    this.canvas.addEventListener(
      "wheel",
      (event) => {
        if (!this.image) {
          return;
        }
        event.preventDefault();
        const rect = this.canvas.getBoundingClientRect();
        const factor = event.deltaY < 0 ? 1.15 : 1 / 1.15;
        this.viewport.zoomAroundPoint(
          this.viewport.zoom * factor,
          event.clientX - rect.left,
          event.clientY - rect.top
        );
        this.onZoomChange?.(this.viewport.zoom);
        this.scheduleRender();
      },
      { passive: false, signal }
    );

    this.canvas.addEventListener("mousedown", (event) => {
      const isMiddleClick = event.button === 1;
      const isLeftClick = event.button === 0;
      const shouldPan =
        isMiddleClick || (isLeftClick && (this.isSpacePressed || this.toolMode === "pan"));

      if (shouldPan) {
        event.preventDefault();
        this.isPanning = true;
        this.lastPointerX = event.clientX;
        this.lastPointerY = event.clientY;
        this.updateCursor();
        return;
      }

      if (isLeftClick && this.toolMode === "select" && this.image) {
        event.preventDefault();
        const rect = this.canvas.getBoundingClientRect();
        const pt = this.clientToClampedPixel(event.clientX, event.clientY);

        const handleHit = this.editor.hitTestActiveHandle(
          event.clientX - rect.left,
          event.clientY - rect.top,
          this.viewport
        );
        const activeIndex = this.editor.getActiveIndex();
        if (handleHit && activeIndex !== null) {
          this.editor.startRegionDrag(handleHit, activeIndex, pt.x, pt.y);
          return;
        }

        const imgPt = this.viewport.clientToImageFloat(event.clientX, event.clientY, rect);
        const regionHit = this.editor.hitTestRegionIndex(imgPt.x, imgPt.y);
        if (regionHit !== null) {
          this.editor.startRegionDrag("move", regionHit, pt.x, pt.y);
          this.emitSelectionChange();
          this.scheduleRender();
          return;
        }

        this.editor.startMarquee(pt);
        this.emitSelectionChange();
        this.scheduleRender();
        return;
      }

      if (isLeftClick && this.toolMode === "erase") {
        event.preventDefault();
        this.isBrushing = true;
        this.eraseAtClientPoint(event.clientX, event.clientY);
      }
    }, { signal });

    window.addEventListener("mousemove", (event) => {
      if (this.isPanning) {
        this.viewport.panBy(event.clientX - this.lastPointerX, event.clientY - this.lastPointerY);
        this.lastPointerX = event.clientX;
        this.lastPointerY = event.clientY;
        this.scheduleRender();
        return;
      }

      if (this.editor.isDraggingActiveRegion() && this.image) {
        const pt = this.clientToClampedPixel(event.clientX, event.clientY);
        if (
          this.editor.applyRegionDrag(
            pt.x,
            pt.y,
            this.image.naturalWidth,
            this.image.naturalHeight
          )
        ) {
          this.emitSelectionChange();
          this.scheduleRender();
        }
        return;
      }

      if (this.editor.isDrawingMarquee()) {
        this.editor.updateMarquee(this.clientToClampedPixel(event.clientX, event.clientY));
        this.scheduleRender();
        return;
      }

      if (this.isBrushing) {
        this.eraseAtClientPoint(event.clientX, event.clientY);
        return;
      }

      if (this.toolMode === "select" && !this.isSpacePressed && this.image) {
        const rect = this.canvas.getBoundingClientRect();
        const handleHit = this.editor.hitTestActiveHandle(
          event.clientX - rect.left,
          event.clientY - rect.top,
          this.viewport
        );
        if (handleHit) {
          this.canvas.style.cursor = this.editor.cursorForHandle(handleHit);
          return;
        }
        const imgPt = this.viewport.clientToImageFloat(event.clientX, event.clientY, rect);
        this.canvas.style.cursor =
          this.editor.hitTestRegionIndex(imgPt.x, imgPt.y) !== null ? "move" : "crosshair";
      }
    }, { signal });

    window.addEventListener("mouseup", () => {
      if (this.editor.isDraggingActiveRegion()) {
        this.editor.finishRegionDrag();
        this.updateCursor();
        return;
      }

      if (this.editor.isDrawingMarquee()) {
        if (this.editor.commitMarquee()) {
          this.emitSelectionChange();
        }
        this.scheduleRender();
        return;
      }

      if (this.isPanning || this.isBrushing) {
        this.isPanning = false;
        this.isBrushing = false;
        this.updateCursor();
      }
    }, { signal });

    window.addEventListener("keydown", (event) => {
      if (this.isInputFocused()) {
        return;
      }

      if (event.code === "Space") {
        event.preventDefault();
        this.isSpacePressed = true;
        this.updateCursor();
      } else if (
        (event.code === "Delete" || event.code === "Backspace") &&
        this.editor.deleteActiveRegion()
      ) {
        event.preventDefault();
        this.emitSelectionChange();
        this.scheduleRender();
      }
    }, { signal });

    window.addEventListener("keyup", (event) => {
      if (event.code === "Space") {
        this.isSpacePressed = false;
        this.updateCursor();
      }
    }, { signal });
  }

  private isInputFocused(): boolean {
    const active = document.activeElement;
    return active instanceof HTMLInputElement || active instanceof HTMLTextAreaElement;
  }
}
