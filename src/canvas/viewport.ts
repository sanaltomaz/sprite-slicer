export const MIN_ZOOM = 0.1;
export const MAX_ZOOM = 32;
const FIT_MARGIN_PX = 32;

export class CanvasViewport {
  public zoom = 1;
  public panX = 0;
  public panY = 0;

  public clampZoom(targetZoom: number): number {
    return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, targetZoom));
  }

  public fitToScreen(vpW: number, vpH: number, imgW: number, imgH: number): void {
    const availW = Math.max(1, vpW - FIT_MARGIN_PX * 2);
    const availH = Math.max(1, vpH - FIT_MARGIN_PX * 2);

    const rawZoom = Math.min(availW / imgW, availH / imgH);
    this.zoom = this.clampZoom(rawZoom);
    this.panX = Math.floor((vpW - imgW * this.zoom) / 2);
    this.panY = Math.floor((vpH - imgH * this.zoom) / 2);
  }

  public zoomAroundPoint(targetZoom: number, cursorX: number, cursorY: number): void {
    const nextZoom = this.clampZoom(targetZoom);
    const ratio = nextZoom / this.zoom;
    this.panX = cursorX - (cursorX - this.panX) * ratio;
    this.panY = cursorY - (cursorY - this.panY) * ratio;
    this.zoom = nextZoom;
  }

  public panBy(dx: number, dy: number): void {
    this.panX += dx;
    this.panY += dy;
  }

  public clientToImageFloat(
    clientX: number,
    clientY: number,
    rect: DOMRect
  ): { x: number; y: number } {
    return {
      x: (clientX - rect.left - this.panX) / this.zoom,
      y: (clientY - rect.top - this.panY) / this.zoom,
    };
  }

  public clientToClampedImagePixel(
    clientX: number,
    clientY: number,
    rect: DOMRect,
    imgW: number,
    imgH: number
  ): { x: number; y: number } {
    const rawX = Math.round((clientX - rect.left - this.panX) / this.zoom);
    const rawY = Math.round((clientY - rect.top - this.panY) / this.zoom);
    return {
      x: Math.max(0, Math.min(imgW, rawX)),
      y: Math.max(0, Math.min(imgH, rawY)),
    };
  }

  public imageRectToScreen(
    x: number,
    y: number,
    w: number,
    h: number
  ): { x1: number; y1: number; x2: number; y2: number; rectW: number; rectH: number } {
    const x1 = Math.floor(this.panX + x * this.zoom) + 0.5;
    const y1 = Math.floor(this.panY + y * this.zoom) + 0.5;
    const x2 = Math.floor(this.panX + (x + w) * this.zoom) + 0.5;
    const y2 = Math.floor(this.panY + (y + h) * this.zoom) + 0.5;
    return {
      x1,
      y1,
      x2,
      y2,
      rectW: x2 - x1,
      rectH: y2 - y1,
    };
  }
}
