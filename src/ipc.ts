import { convertFileSrc, invoke } from "@tauri-apps/api/core";

export interface SliceRegion {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface BaseSliceConfig {
  imagePath: string;
  outputDir: string;
  prefix: string;
  skipEmpty: boolean;
}

export interface GridSliceConfig extends BaseSliceConfig {
  mode: "grid";
  tileW: number;
  tileH: number;
  offsetX: number;
  offsetY: number;
  marginRight: number;
  marginBottom: number;
  spacingX: number;
  spacingY: number;
}

export interface RegionsSliceConfig extends BaseSliceConfig {
  mode: "regions";
  regions: SliceRegion[];
}

export type SliceConfig = GridSliceConfig | RegionsSliceConfig;

export interface SliceResult {
  exportedCount: number;
  skippedCount: number;
  outputDir: string;
}

export interface DetectedGrid {
  tileW: number;
  tileH: number;
  offsetX: number;
  offsetY: number;
  marginRight: number;
  marginBottom: number;
  spacingX: number;
  spacingY: number;
  method: "alpha-projection" | "divisor-fallback" | string;
}

export async function sliceSpritesheet(config: SliceConfig): Promise<SliceResult> {
  return invoke<SliceResult>("slice_spritesheet", { config });
}

export async function detectGrid(imagePath: string): Promise<DetectedGrid> {
  return invoke<DetectedGrid>("detect_grid", { imagePath });
}

export async function allowAssetFile(imagePath: string): Promise<string> {
  return invoke<string>("allow_asset_file", { imagePath });
}

export function toAssetUrl(filePath: string): string {
  return convertFileSrc(filePath);
}
