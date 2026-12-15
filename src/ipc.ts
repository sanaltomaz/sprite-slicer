import { convertFileSrc, invoke } from "@tauri-apps/api/core";

export interface SliceRegion {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface SliceConfig {
  imagePath: string;
  outputDir: string;
  prefix: string;
  tileW: number;
  tileH: number;
  offsetX: number;
  offsetY: number;
  marginRight: number;
  marginBottom: number;
  spacingX: number;
  spacingY: number;
  skipEmpty: boolean;
  regions?: SliceRegion[];
}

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
