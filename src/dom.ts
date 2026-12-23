export function requireElement<T extends HTMLElement>(id: string): T {
  const el = document.getElementById(id);
  if (!el) {
    throw new Error(`Required DOM element #${id} was not found.`);
  }
  return el as T;
}

export function parsePositiveInt(input: HTMLInputElement, fallback: number): number {
  const parsed = Number.parseInt(input.value, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

export function parseNonNegativeInt(input: HTMLInputElement): number {
  const parsed = Number.parseInt(input.value, 10);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
}

export interface AppElements {
  btnOpenImage: HTMLButtonElement;
  btnAutoDetect: HTMLButtonElement;
  btnZoomFit: HTMLButtonElement;
  btnClearSelection: HTMLButtonElement;
  btnChooseOutput: HTMLButtonElement;
  btnExport: HTMLButtonElement;

  imageMeta: HTMLSpanElement;
  zoomIndicator: HTMLSpanElement;
  selectionCount: HTMLSpanElement;
  regionInspector: HTMLDivElement;
  inputRegionX: HTMLInputElement;
  inputRegionY: HTMLInputElement;
  inputRegionW: HTMLInputElement;
  inputRegionH: HTMLInputElement;
  statusMessage: HTMLParagraphElement;
  emptyState: HTMLDivElement;
  dropOverlay: HTMLDivElement;

  inputTileW: HTMLInputElement;
  inputTileH: HTMLInputElement;
  inputCols: HTMLInputElement;
  inputRows: HTMLInputElement;
  inputOffsetX: HTMLInputElement;
  inputOffsetY: HTMLInputElement;
  inputMarginRight: HTMLInputElement;
  inputMarginBottom: HTMLInputElement;
  inputSpacingX: HTMLInputElement;
  inputSpacingY: HTMLInputElement;
  inputSkipEmpty: HTMLInputElement;
  inputPrefix: HTMLInputElement;
  inputOutputDir: HTMLInputElement;

  gridModeRadios: HTMLInputElement[];
  toolModeRadios: HTMLInputElement[];
  zoomPresetButtons: HTMLButtonElement[];

  previewCanvas: HTMLCanvasElement;
  viewportContainer: HTMLElement;
}

export function getAppElements(): AppElements {
  return {
    btnOpenImage: requireElement<HTMLButtonElement>("btn-open-image"),
    btnAutoDetect: requireElement<HTMLButtonElement>("btn-auto-detect"),
    btnZoomFit: requireElement<HTMLButtonElement>("btn-zoom-fit"),
    btnClearSelection: requireElement<HTMLButtonElement>("btn-clear-selection"),
    btnChooseOutput: requireElement<HTMLButtonElement>("btn-choose-output"),
    btnExport: requireElement<HTMLButtonElement>("btn-export"),

    imageMeta: requireElement<HTMLSpanElement>("image-meta"),
    zoomIndicator: requireElement<HTMLSpanElement>("zoom-indicator"),
    selectionCount: requireElement<HTMLSpanElement>("selection-count"),
    regionInspector: requireElement<HTMLDivElement>("region-inspector"),
    inputRegionX: requireElement<HTMLInputElement>("input-region-x"),
    inputRegionY: requireElement<HTMLInputElement>("input-region-y"),
    inputRegionW: requireElement<HTMLInputElement>("input-region-w"),
    inputRegionH: requireElement<HTMLInputElement>("input-region-h"),
    statusMessage: requireElement<HTMLParagraphElement>("status-message"),
    emptyState: requireElement<HTMLDivElement>("empty-state"),
    dropOverlay: requireElement<HTMLDivElement>("drop-overlay"),

    inputTileW: requireElement<HTMLInputElement>("input-tile-w"),
    inputTileH: requireElement<HTMLInputElement>("input-tile-h"),
    inputCols: requireElement<HTMLInputElement>("input-cols"),
    inputRows: requireElement<HTMLInputElement>("input-rows"),
    inputOffsetX: requireElement<HTMLInputElement>("input-offset-x"),
    inputOffsetY: requireElement<HTMLInputElement>("input-offset-y"),
    inputMarginRight: requireElement<HTMLInputElement>("input-margin-right"),
    inputMarginBottom: requireElement<HTMLInputElement>("input-margin-bottom"),
    inputSpacingX: requireElement<HTMLInputElement>("input-spacing-x"),
    inputSpacingY: requireElement<HTMLInputElement>("input-spacing-y"),
    inputSkipEmpty: requireElement<HTMLInputElement>("input-skip-empty"),
    inputPrefix: requireElement<HTMLInputElement>("input-prefix"),
    inputOutputDir: requireElement<HTMLInputElement>("input-output-dir"),

    gridModeRadios: Array.from(
      document.querySelectorAll<HTMLInputElement>('input[name="grid-mode"]')
    ),
    toolModeRadios: Array.from(
      document.querySelectorAll<HTMLInputElement>('input[name="tool-mode"]')
    ),
    zoomPresetButtons: Array.from(document.querySelectorAll<HTMLButtonElement>("[data-zoom]")),

    previewCanvas: requireElement<HTMLCanvasElement>("preview-canvas"),
    viewportContainer: requireElement<HTMLElement>("viewport-container"),
  };
}
