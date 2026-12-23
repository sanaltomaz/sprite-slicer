import { clampRegion } from "../grid-math";
import type { SliceRegion } from "../ipc";
import type { CanvasViewport } from "./viewport";

export type ToolMode = "pan" | "select" | "erase";
export type ResizeHandle = "nw" | "n" | "ne" | "e" | "se" | "s" | "sw" | "w";

export const HANDLE_SIZE_PX = 7;
const HANDLE_HIT_RADIUS_PX = 7;

interface ActiveRegionDrag {
  kind: "move" | ResizeHandle;
  originRegion: SliceRegion;
  startImgX: number;
  startImgY: number;
}

function isPointInRegion(imgX: number, imgY: number, region: SliceRegion): boolean {
  return (
    imgX >= region.x &&
    imgX < region.x + region.w &&
    imgY >= region.y &&
    imgY < region.y + region.h
  );
}

export class RegionEditor {
  private selectedRegions: SliceRegion[] = [];
  private activeRegionIndex: number | null = null;
  private dragStart: { x: number; y: number } | null = null;
  private dragEnd: { x: number; y: number } | null = null;
  private activeDrag: ActiveRegionDrag | null = null;

  public getSelectedRegions(): SliceRegion[] {
    return this.selectedRegions.map((region) => ({ ...region }));
  }

  public getActiveIndex(): number | null {
    return this.activeRegionIndex;
  }

  public isDraggingActiveRegion(): boolean {
    return this.activeDrag !== null;
  }

  public isDrawingMarquee(): boolean {
    return this.dragStart !== null;
  }

  public clearSelection(): boolean {
    if (this.selectedRegions.length === 0 && this.activeRegionIndex === null) {
      return false;
    }
    this.selectedRegions = [];
    this.activeRegionIndex = null;
    this.dragStart = null;
    this.dragEnd = null;
    this.activeDrag = null;
    return true;
  }

  public setActiveIndex(index: number | null): void {
    this.activeRegionIndex = index;
  }

  public updateActiveRegion(next: SliceRegion, imgW: number, imgH: number): boolean {
    if (this.activeRegionIndex === null || !this.selectedRegions[this.activeRegionIndex]) {
      return false;
    }
    this.selectedRegions[this.activeRegionIndex] = clampRegion(next, imgW, imgH);
    return true;
  }

  public deleteActiveRegion(): boolean {
    if (this.activeRegionIndex === null) {
      return false;
    }
    this.selectedRegions.splice(this.activeRegionIndex, 1);
    this.activeRegionIndex = null;
    return true;
  }

  public getHandleScreenPoints(
    region: SliceRegion,
    viewport: CanvasViewport
  ): Record<ResizeHandle, { x: number; y: number }> {
    const x1 = Math.round(viewport.panX + region.x * viewport.zoom);
    const y1 = Math.round(viewport.panY + region.y * viewport.zoom);
    const x2 = Math.round(viewport.panX + (region.x + region.w) * viewport.zoom);
    const y2 = Math.round(viewport.panY + (region.y + region.h) * viewport.zoom);
    const xm = Math.round((x1 + x2) / 2);
    const ym = Math.round((y1 + y2) / 2);

    return {
      nw: { x: x1, y: y1 },
      n: { x: xm, y: y1 },
      ne: { x: x2, y: y1 },
      e: { x: x2, y: ym },
      se: { x: x2, y: y2 },
      s: { x: xm, y: y2 },
      sw: { x: x1, y: y2 },
      w: { x: x1, y: ym },
    };
  }

  public hitTestActiveHandle(
    canvasX: number,
    canvasY: number,
    viewport: CanvasViewport
  ): ResizeHandle | null {
    if (this.activeRegionIndex === null || !this.selectedRegions[this.activeRegionIndex]) {
      return null;
    }
    const handles = this.getHandleScreenPoints(
      this.selectedRegions[this.activeRegionIndex],
      viewport
    );

    for (const [name, pt] of Object.entries(handles) as [ResizeHandle, { x: number; y: number }][]) {
      if (
        Math.abs(canvasX - pt.x) <= HANDLE_HIT_RADIUS_PX &&
        Math.abs(canvasY - pt.y) <= HANDLE_HIT_RADIUS_PX
      ) {
        return name;
      }
    }
    return null;
  }

  public hitTestRegionIndex(imgX: number, imgY: number): number | null {
    for (let i = this.selectedRegions.length - 1; i >= 0; i -= 1) {
      if (isPointInRegion(imgX, imgY, this.selectedRegions[i])) {
        return i;
      }
    }
    return null;
  }

  public cursorForHandle(handle: ResizeHandle): string {
    switch (handle) {
      case "nw":
      case "se":
        return "nwse-resize";
      case "ne":
      case "sw":
        return "nesw-resize";
      case "n":
      case "s":
        return "ns-resize";
      case "e":
      case "w":
        return "ew-resize";
    }
  }

  public startRegionDrag(
    kind: "move" | ResizeHandle,
    regionIndex: number,
    startImgX: number,
    startImgY: number
  ): void {
    const region = this.selectedRegions[regionIndex];
    if (!region) {
      return;
    }
    this.activeRegionIndex = regionIndex;
    this.activeDrag = {
      kind,
      originRegion: { ...region },
      startImgX,
      startImgY,
    };
  }

  public applyRegionDrag(imgX: number, imgY: number, imgW: number, imgH: number): boolean {
    if (!this.activeDrag || this.activeRegionIndex === null) {
      return false;
    }

    const dx = imgX - this.activeDrag.startImgX;
    const dy = imgY - this.activeDrag.startImgY;
    const orig = this.activeDrag.originRegion;

    let next: SliceRegion;
    if (this.activeDrag.kind === "move") {
      const x = Math.max(0, Math.min(imgW - orig.w, orig.x + dx));
      const y = Math.max(0, Math.min(imgH - orig.h, orig.y + dy));
      next = { x, y, w: orig.w, h: orig.h };
    } else {
      let left = orig.x;
      let top = orig.y;
      let right = orig.x + orig.w;
      let bottom = orig.y + orig.h;
      const handle = this.activeDrag.kind;

      if (handle.includes("w")) {
        left = Math.max(0, Math.min(right - 1, orig.x + dx));
      }
      if (handle.includes("e")) {
        right = Math.min(imgW, Math.max(left + 1, orig.x + orig.w + dx));
      }
      if (handle.includes("n")) {
        top = Math.max(0, Math.min(bottom - 1, orig.y + dy));
      }
      if (handle.includes("s")) {
        bottom = Math.min(imgH, Math.max(top + 1, orig.y + orig.h + dy));
      }

      next = {
        x: left,
        y: top,
        w: Math.max(1, right - left),
        h: Math.max(1, bottom - top),
      };
    }

    this.selectedRegions[this.activeRegionIndex] = next;
    return true;
  }

  public finishRegionDrag(): void {
    this.activeDrag = null;
  }

  public startMarquee(pt: { x: number; y: number }): void {
    this.activeRegionIndex = null;
    this.dragStart = pt;
    this.dragEnd = pt;
  }

  public updateMarquee(pt: { x: number; y: number }): void {
    this.dragEnd = pt;
  }

  public computeDraftRegion(): SliceRegion | null {
    if (!this.dragStart || !this.dragEnd) {
      return null;
    }
    const x = Math.min(this.dragStart.x, this.dragEnd.x);
    const y = Math.min(this.dragStart.y, this.dragEnd.y);
    const w = Math.abs(this.dragEnd.x - this.dragStart.x);
    const h = Math.abs(this.dragEnd.y - this.dragStart.y);
    if (w <= 0 || h <= 0) {
      return null;
    }
    return { x, y, w, h };
  }

  public commitMarquee(): boolean {
    const draft = this.computeDraftRegion();
    this.dragStart = null;
    this.dragEnd = null;
    if (!draft) {
      return false;
    }
    const exists = this.selectedRegions.some(
      (r) => r.x === draft.x && r.y === draft.y && r.w === draft.w && r.h === draft.h
    );
    if (exists) {
      return false;
    }
    this.selectedRegions.push(draft);
    this.activeRegionIndex = this.selectedRegions.length - 1;
    return true;
  }

  public eraseAtPoint(imgX: number, imgY: number): boolean {
    const prevLen = this.selectedRegions.length;
    const activeRegion =
      this.activeRegionIndex !== null ? this.selectedRegions[this.activeRegionIndex] ?? null : null;

    this.selectedRegions = this.selectedRegions.filter(
      (region) => !isPointInRegion(imgX, imgY, region)
    );
    if (this.selectedRegions.length === prevLen) {
      return false;
    }

    if (activeRegion !== null) {
      const nextIndex = this.selectedRegions.indexOf(activeRegion);
      this.activeRegionIndex = nextIndex === -1 ? null : nextIndex;
    } else {
      this.activeRegionIndex = null;
    }
    return true;
  }
}
