import { convertFileSrc, invoke } from "@tauri-apps/api/core";

export interface SliceConfig {
  imagePath: string;
  outputDir: string;
  prefix: string;
  tileW: number;
  tileH: number;
  offsetX: number;
  offsetY: number;
  spacingX: number;
  spacingY: number;
  skipEmpty: boolean;
}

export interface SliceResult {
  exportedCount: number;
  skippedCount: number;
  outputDir: string;
}

export async function sliceSpritesheet(config: SliceConfig): Promise<SliceResult> {
  return invoke<SliceResult>("slice_spritesheet", { config });
}

export function toAssetUrl(filePath: string): string {
  return convertFileSrc(filePath);
}
