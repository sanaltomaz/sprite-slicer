export interface GridParams {
  tileW: number;
  tileH: number;
  offsetX: number;
  offsetY: number;
  marginRight: number;
  marginBottom: number;
  spacingX: number;
  spacingY: number;
  skipEmpty: boolean;
}

interface CellRect {
  x: number;
  y: number;
  w: number;
  h: number;
  isEmpty: boolean;
}

const MIN_ZOOM = 0.1;
const MAX_ZOOM = 32;
const FIT_MARGIN_PX = 32;
const CHECKER_SIZE_PX = 16;

export class CanvasPreview {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly container: HTMLElement;
  private readonly onZoomChange?: (zoom: number) => void;

  private image: HTMLImageElement | null = null;
  private imageData: ImageData | null = null;
  private cachedCells: CellRect[] = [];

  private zoom = 1;
  private panX = 0;
  private panY = 0;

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
  private isSpacePressed = false;
  private lastPointerX = 0;
  private lastPointerY = 0;
  private resizeObserver: ResizeObserver;

  constructor(
    canvas: HTMLCanvasElement,
    container: HTMLElement,
    onZoomChange?: (zoom: number) => void
  ) {
    const context = canvas.getContext("2d");
    if (!context) {
      throw new Error("Failed to acquire 2D canvas rendering context.");
    }

    this.canvas = canvas;
    this.ctx = context;
    this.container = container;
    this.onZoomChange = onZoomChange;

    this.resizeObserver = new ResizeObserver(() => {
      this.syncCanvasSize();
      this.scheduleRender();
    });
    this.resizeObserver.observe(this.container);
    this.syncCanvasSize();
    this.bindEvents();
  }

  public setImage(image: HTMLImageElement | null): void {
    this.image = image;
    this.imageData = image ? this.extractImageData(image) : null;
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

  public setZoom(targetZoom: number): void {
    const clamped = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, targetZoom));
    const centerX = this.canvas.width / 2;
    const centerY = this.canvas.height / 2;
    this.zoomAroundPoint(clamped, centerX, centerY);
  }

  public fitToScreen(): void {
    if (!this.image) {
      return;
    }

    const vpW = this.canvas.width;
    const vpH = this.canvas.height;
    const availW = Math.max(1, vpW - FIT_MARGIN_PX * 2);
    const availH = Math.max(1, vpH - FIT_MARGIN_PX * 2);

    const rawZoom = Math.min(availW / this.image.naturalWidth, availH / this.image.naturalHeight);
    this.zoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, rawZoom));
    this.panX = Math.floor((vpW - this.image.naturalWidth * this.zoom) / 2);
    this.panY = Math.floor((vpH - this.image.naturalHeight * this.zoom) / 2);

    this.onZoomChange?.(this.zoom);
    this.scheduleRender();
  }

  public destroy(): void {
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
    this.cachedCells = [];
    if (!this.image || this.grid.tileW <= 0 || this.grid.tileH <= 0) {
      return;
    }

    const imgW = this.image.naturalWidth;
    const imgH = this.image.naturalHeight;
    const boundX = Math.max(0, imgW - Math.max(0, this.grid.marginRight));
    const boundY = Math.max(0, imgH - Math.max(0, this.grid.marginBottom));
    const stepX = this.grid.tileW + Math.max(0, this.grid.spacingX);
    const stepY = this.grid.tileH + Math.max(0, this.grid.spacingY);

    for (let y = this.grid.offsetY; y + this.grid.tileH <= boundY; y += stepY) {
      for (let x = this.grid.offsetX; x + this.grid.tileW <= boundX; x += stepX) {
        const isEmpty = this.isCellTransparent(x, y, this.grid.tileW, this.grid.tileH);
        this.cachedCells.push({
          x,
          y,
          w: this.grid.tileW,
          h: this.grid.tileH,
          isEmpty,
        });
      }
    }
  }

  private isCellTransparent(startX: number, startY: number, w: number, h: number): boolean {
    if (!this.imageData) {
      return false;
    }
    const { data, width } = this.imageData;
    for (let py = startY; py < startY + h; py += 1) {
      const rowOffset = py * width;
      for (let px = startX; px < startX + w; px += 1) {
        const alphaIndex = (rowOffset + px) * 4 + 3;
        if (data[alphaIndex] !== 0) {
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
      this.render();
    });
  }

  private render(): void {
    const { ctx, canvas } = this;
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    if (!this.image) {
      return;
    }

    const imgScreenX = Math.floor(this.panX);
    const imgScreenY = Math.floor(this.panY);
    const imgScreenW = Math.ceil(this.image.naturalWidth * this.zoom);
    const imgScreenH = Math.ceil(this.image.naturalHeight * this.zoom);

    this.drawCheckerboard(imgScreenX, imgScreenY, imgScreenW, imgScreenH);

    ctx.save();
    ctx.translate(this.panX, this.panY);
    ctx.scale(this.zoom, this.zoom);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(this.image, 0, 0);
    ctx.restore();

    this.drawGridOverlay();
  }

  private drawCheckerboard(x: number, y: number, w: number, h: number): void {
    const { ctx } = this;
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

  private drawGridOverlay(): void {
    if (this.cachedCells.length === 0) {
      return;
    }

    const { ctx } = this;
    ctx.save();
    ctx.lineWidth = 1;

    for (const cell of this.cachedCells) {
      const x1 = Math.floor(this.panX + cell.x * this.zoom) + 0.5;
      const y1 = Math.floor(this.panY + cell.y * this.zoom) + 0.5;
      const x2 = Math.floor(this.panX + (cell.x + cell.w) * this.zoom) + 0.5;
      const y2 = Math.floor(this.panY + (cell.y + cell.h) * this.zoom) + 0.5;
      const rectW = x2 - x1;
      const rectH = y2 - y1;

      if (this.grid.skipEmpty && cell.isEmpty) {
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

  private zoomAroundPoint(nextZoom: number, cursorX: number, cursorY: number): void {
    const ratio = nextZoom / this.zoom;
    this.panX = cursorX - (cursorX - this.panX) * ratio;
    this.panY = cursorY - (cursorY - this.panY) * ratio;
    this.zoom = nextZoom;

    this.onZoomChange?.(this.zoom);
    this.scheduleRender();
  }

  private bindEvents(): void {
    this.canvas.addEventListener(
      "wheel",
      (event) => {
        if (!this.image) {
          return;
        }
        event.preventDefault();
        const rect = this.canvas.getBoundingClientRect();
        const mouseX = event.clientX - rect.left;
        const mouseY = event.clientY - rect.top;
        const factor = event.deltaY < 0 ? 1.15 : 1 / 1.15;
        const nextZoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, this.zoom * factor));
        this.zoomAroundPoint(nextZoom, mouseX, mouseY);
      },
      { passive: false }
    );

    this.canvas.addEventListener("mousedown", (event) => {
      const isMiddleClick = event.button === 1;
      const isSpaceDrag = event.button === 0 && this.isSpacePressed;
      if (!isMiddleClick && !isSpaceDrag) {
        return;
      }
      event.preventDefault();
      this.isPanning = true;
      this.lastPointerX = event.clientX;
      this.lastPointerY = event.clientY;
      this.canvas.style.cursor = "grabbing";
    });

    window.addEventListener("mousemove", (event) => {
      if (!this.isPanning) {
        return;
      }
      const dx = event.clientX - this.lastPointerX;
      const dy = event.clientY - this.lastPointerY;
      this.lastPointerX = event.clientX;
      this.lastPointerY = event.clientY;
      this.panX += dx;
      this.panY += dy;
      this.scheduleRender();
    });

    window.addEventListener("mouseup", () => {
      if (!this.isPanning) {
        return;
      }
      this.isPanning = false;
      this.canvas.style.cursor = this.isSpacePressed ? "grab" : "default";
    });

    window.addEventListener("keydown", (event) => {
      if (event.code === "Space" && !this.isInputFocused()) {
        event.preventDefault();
        this.isSpacePressed = true;
        if (!this.isPanning) {
          this.canvas.style.cursor = "grab";
        }
      }
    });

    window.addEventListener("keyup", (event) => {
      if (event.code === "Space") {
        this.isSpacePressed = false;
        if (!this.isPanning) {
          this.canvas.style.cursor = "default";
        }
      }
    });
  }

  private isInputFocused(): boolean {
    const active = document.activeElement;
    return active instanceof HTMLInputElement || active instanceof HTMLTextAreaElement;
  }
}
