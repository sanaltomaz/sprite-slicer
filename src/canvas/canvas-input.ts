import type { RegionEditor, ToolMode } from "./region-editor";
import type { CanvasViewport } from "./viewport";

export interface CanvasInputCallbacks {
  getImageDimensions: () => { width: number; height: number } | null;
  getToolMode: () => ToolMode;
  onZoomChange: () => void;
  onSelectionChange: () => void;
  onRequestRender: () => void;
}

export class CanvasInputController {
  private readonly canvas: HTMLCanvasElement;
  private readonly viewport: CanvasViewport;
  private readonly editor: RegionEditor;
  private readonly callbacks: CanvasInputCallbacks;
  private readonly abortController = new AbortController();

  private isPanning = false;
  private isBrushing = false;
  private isSpacePressed = false;
  private lastPointerX = 0;
  private lastPointerY = 0;

  constructor(
    canvas: HTMLCanvasElement,
    viewport: CanvasViewport,
    editor: RegionEditor,
    callbacks: CanvasInputCallbacks
  ) {
    this.canvas = canvas;
    this.viewport = viewport;
    this.editor = editor;
    this.callbacks = callbacks;

    this.bindEvents();
    this.updateCursor();
  }

  public updateCursor(): void {
    if (this.isPanning) {
      this.canvas.style.cursor = "grabbing";
    } else if (this.isSpacePressed || this.callbacks.getToolMode() === "pan") {
      this.canvas.style.cursor = "grab";
    } else {
      this.canvas.style.cursor = "crosshair";
    }
  }

  public destroy(): void {
    this.abortController.abort();
  }

  private clientToClampedPixel(
    clientX: number,
    clientY: number,
    dims: { width: number; height: number }
  ): { x: number; y: number } {
    return this.viewport.clientToClampedImagePixel(
      clientX,
      clientY,
      this.canvas.getBoundingClientRect(),
      dims.width,
      dims.height
    );
  }

  private eraseAtClientPoint(clientX: number, clientY: number): void {
    if (!this.callbacks.getImageDimensions()) {
      return;
    }
    const pt = this.viewport.clientToImageFloat(
      clientX,
      clientY,
      this.canvas.getBoundingClientRect()
    );
    if (this.editor.eraseAtPoint(pt.x, pt.y)) {
      this.callbacks.onSelectionChange();
      this.callbacks.onRequestRender();
    }
  }

  private isInputFocused(): boolean {
    const active = document.activeElement;
    return active instanceof HTMLInputElement || active instanceof HTMLTextAreaElement;
  }

  private bindEvents(): void {
    const { signal } = this.abortController;

    this.canvas.addEventListener("wheel", this.handleWheel, { passive: false, signal });
    this.canvas.addEventListener("mousedown", this.handleMouseDown, { signal });
    window.addEventListener("mousemove", this.handleMouseMove, { signal });
    window.addEventListener("mouseup", this.handleMouseUp, { signal });
    window.addEventListener("keydown", this.handleKeyDown, { signal });
    window.addEventListener("keyup", this.handleKeyUp, { signal });
  }

  private readonly handleWheel = (event: WheelEvent): void => {
    if (!this.callbacks.getImageDimensions()) {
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
    this.callbacks.onZoomChange();
    this.callbacks.onRequestRender();
  };

  private readonly handleMouseDown = (event: MouseEvent): void => {
    const isMiddleClick = event.button === 1;
    const isLeftClick = event.button === 0;
    const toolMode = this.callbacks.getToolMode();
    const shouldPan =
      isMiddleClick || (isLeftClick && (this.isSpacePressed || toolMode === "pan"));

    if (shouldPan) {
      event.preventDefault();
      this.isPanning = true;
      this.lastPointerX = event.clientX;
      this.lastPointerY = event.clientY;
      this.updateCursor();
      return;
    }

    const dims = this.callbacks.getImageDimensions();
    if (isLeftClick && toolMode === "select" && dims) {
      event.preventDefault();
      const rect = this.canvas.getBoundingClientRect();
      const pt = this.clientToClampedPixel(event.clientX, event.clientY, dims);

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
        this.callbacks.onSelectionChange();
        this.callbacks.onRequestRender();
        return;
      }

      this.editor.startMarquee(pt);
      this.callbacks.onSelectionChange();
      this.callbacks.onRequestRender();
      return;
    }

    if (isLeftClick && toolMode === "erase") {
      event.preventDefault();
      this.isBrushing = true;
      this.eraseAtClientPoint(event.clientX, event.clientY);
    }
  };

  private readonly handleMouseMove = (event: MouseEvent): void => {
    if (this.isPanning) {
      this.viewport.panBy(event.clientX - this.lastPointerX, event.clientY - this.lastPointerY);
      this.lastPointerX = event.clientX;
      this.lastPointerY = event.clientY;
      this.callbacks.onRequestRender();
      return;
    }

    const dims = this.callbacks.getImageDimensions();
    if (this.editor.isDraggingActiveRegion() && dims) {
      const pt = this.clientToClampedPixel(event.clientX, event.clientY, dims);
      if (this.editor.applyRegionDrag(pt.x, pt.y, dims.width, dims.height)) {
        this.callbacks.onSelectionChange();
        this.callbacks.onRequestRender();
      }
      return;
    }

    if (this.editor.isDrawingMarquee() && dims) {
      this.editor.updateMarquee(this.clientToClampedPixel(event.clientX, event.clientY, dims));
      this.callbacks.onRequestRender();
      return;
    }

    if (this.isBrushing) {
      this.eraseAtClientPoint(event.clientX, event.clientY);
      return;
    }

    if (this.callbacks.getToolMode() === "select" && !this.isSpacePressed && dims) {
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
  };

  private readonly handleMouseUp = (): void => {
    if (this.editor.isDraggingActiveRegion()) {
      this.editor.finishRegionDrag();
      this.updateCursor();
      return;
    }

    if (this.editor.isDrawingMarquee()) {
      if (this.editor.commitMarquee()) {
        this.callbacks.onSelectionChange();
      }
      this.callbacks.onRequestRender();
      return;
    }

    if (this.isPanning || this.isBrushing) {
      this.isPanning = false;
      this.isBrushing = false;
      this.updateCursor();
    }
  };

  private readonly handleKeyDown = (event: KeyboardEvent): void => {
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
      this.callbacks.onSelectionChange();
      this.callbacks.onRequestRender();
    }
  };

  private readonly handleKeyUp = (event: KeyboardEvent): void => {
    if (event.code === "Space") {
      this.isSpacePressed = false;
      this.updateCursor();
    }
  };
}
