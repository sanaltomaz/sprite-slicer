import type { SliceRegion } from "./ipc";

export type GridMode = "size" | "count";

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

export interface GridMarginsAndSpacing {
  offsetX: number;
  offsetY: number;
  marginRight: number;
  marginBottom: number;
  spacingX: number;
  spacingY: number;
}

export interface CellRect {
  x: number;
  y: number;
  w: number;
  h: number;
  isEmpty: boolean;
}

export function computeColsAndRows(
  imgW: number,
  imgH: number,
  tileW: number,
  tileH: number,
  bounds: GridMarginsAndSpacing
): { cols: number; rows: number } {
  const availW = Math.max(0, imgW - bounds.offsetX - bounds.marginRight);
  const availH = Math.max(0, imgH - bounds.offsetY - bounds.marginBottom);

  const stepX = Math.max(1, tileW + bounds.spacingX);
  const stepY = Math.max(1, tileH + bounds.spacingY);
  const cols = Math.max(1, Math.floor((availW + bounds.spacingX) / stepX));
  const rows = Math.max(1, Math.floor((availH + bounds.spacingY) / stepY));
  return { cols, rows };
}

export function computeTileSizeFromCounts(
  imgW: number,
  imgH: number,
  cols: number,
  rows: number,
  bounds: GridMarginsAndSpacing
): { tileW: number; tileH: number } {
  const availW = Math.max(0, imgW - bounds.offsetX - bounds.marginRight);
  const availH = Math.max(0, imgH - bounds.offsetY - bounds.marginBottom);

  const tileW = Math.max(1, Math.floor((availW - (cols - 1) * bounds.spacingX) / cols));
  const tileH = Math.max(1, Math.floor((availH - (rows - 1) * bounds.spacingY) / rows));
  return { tileW, tileH };
}

export function computeGridCells(
  imgW: number,
  imgH: number,
  grid: GridParams,
  isCellEmpty: (x: number, y: number, w: number, h: number) => boolean
): CellRect[] {
  if (grid.tileW <= 0 || grid.tileH <= 0) {
    return [];
  }

  const cells: CellRect[] = [];
  const boundX = Math.max(0, imgW - Math.max(0, grid.marginRight));
  const boundY = Math.max(0, imgH - Math.max(0, grid.marginBottom));
  const stepX = grid.tileW + Math.max(0, grid.spacingX);
  const stepY = grid.tileH + Math.max(0, grid.spacingY);

  for (let y = grid.offsetY; y + grid.tileH <= boundY; y += stepY) {
    for (let x = grid.offsetX; x + grid.tileW <= boundX; x += stepX) {
      cells.push({
        x,
        y,
        w: grid.tileW,
        h: grid.tileH,
        isEmpty: isCellEmpty(x, y, grid.tileW, grid.tileH),
      });
    }
  }

  return cells;
}

export function clampRegion(region: SliceRegion, imgW: number, imgH: number): SliceRegion {
  const x = Math.max(0, Math.min(imgW - 1, Math.round(region.x)));
  const y = Math.max(0, Math.min(imgH - 1, Math.round(region.y)));
  const w = Math.max(1, Math.min(imgW - x, Math.round(region.w)));
  const h = Math.max(1, Math.min(imgH - y, Math.round(region.h)));
  return { x, y, w, h };
}
