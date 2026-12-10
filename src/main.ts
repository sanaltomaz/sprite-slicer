import { open } from "@tauri-apps/plugin-dialog";
import { getCurrentWebview } from "@tauri-apps/api/webview";
import { CanvasPreview, type ToolMode } from "./canvas-preview";
import { detectGrid, sliceSpritesheet, toAssetUrl } from "./ipc";

type GridMode = "size" | "count";

const SUPPORTED_EXTENSIONS = ["png", "webp", "jpg", "jpeg", "bmp"];

function requireElement<T extends HTMLElement>(id: string): T {
  const el = document.getElementById(id);
  if (!el) {
    throw new Error(`Required DOM element #${id} was not found.`);
  }
  return el as T;
}

const btnOpenImage = requireElement<HTMLButtonElement>("btn-open-image");
const btnAutoDetect = requireElement<HTMLButtonElement>("btn-auto-detect");
const btnZoomFit = requireElement<HTMLButtonElement>("btn-zoom-fit");
const btnClearSelection = requireElement<HTMLButtonElement>("btn-clear-selection");
const btnChooseOutput = requireElement<HTMLButtonElement>("btn-choose-output");
const btnExport = requireElement<HTMLButtonElement>("btn-export");

const imageMeta = requireElement<HTMLSpanElement>("image-meta");
const zoomIndicator = requireElement<HTMLSpanElement>("zoom-indicator");
const selectionCount = requireElement<HTMLSpanElement>("selection-count");
const regionInspector = requireElement<HTMLDivElement>("region-inspector");
const inputRegionX = requireElement<HTMLInputElement>("input-region-x");
const inputRegionY = requireElement<HTMLInputElement>("input-region-y");
const inputRegionW = requireElement<HTMLInputElement>("input-region-w");
const inputRegionH = requireElement<HTMLInputElement>("input-region-h");
const statusMessage = requireElement<HTMLParagraphElement>("status-message");
const emptyState = requireElement<HTMLDivElement>("empty-state");
const dropOverlay = requireElement<HTMLDivElement>("drop-overlay");

const inputTileW = requireElement<HTMLInputElement>("input-tile-w");
const inputTileH = requireElement<HTMLInputElement>("input-tile-h");
const inputCols = requireElement<HTMLInputElement>("input-cols");
const inputRows = requireElement<HTMLInputElement>("input-rows");
const inputOffsetX = requireElement<HTMLInputElement>("input-offset-x");
const inputOffsetY = requireElement<HTMLInputElement>("input-offset-y");
const inputMarginRight = requireElement<HTMLInputElement>("input-margin-right");
const inputMarginBottom = requireElement<HTMLInputElement>("input-margin-bottom");
const inputSpacingX = requireElement<HTMLInputElement>("input-spacing-x");
const inputSpacingY = requireElement<HTMLInputElement>("input-spacing-y");
const inputSkipEmpty = requireElement<HTMLInputElement>("input-skip-empty");
const inputPrefix = requireElement<HTMLInputElement>("input-prefix");
const inputOutputDir = requireElement<HTMLInputElement>("input-output-dir");

const previewCanvas = requireElement<HTMLCanvasElement>("preview-canvas");
const viewportContainer = requireElement<HTMLElement>("viewport-container");

let currentImagePath = "";
let currentOutputDir = "";
let loadedImage: HTMLImageElement | null = null;
let gridMode: GridMode = "size";
let isSyncing = false;
let isSyncingRegion = false;

const preview = new CanvasPreview(
  previewCanvas,
  viewportContainer,
  (zoom) => {
    zoomIndicator.textContent = `${Math.round(zoom * 100)}%`;
  },
  (regions, activeIndex) => {
    selectionCount.textContent =
      regions.length > 0 ? `${regions.length} selected` : "Full grid";
    btnClearSelection.disabled = regions.length === 0;

    const activeRegion = activeIndex !== null ? regions[activeIndex] : undefined;
    if (activeRegion) {
      regionInspector.classList.remove("hidden");
      isSyncingRegion = true;
      try {
        inputRegionX.value = String(activeRegion.x);
        inputRegionY.value = String(activeRegion.y);
        inputRegionW.value = String(activeRegion.w);
        inputRegionH.value = String(activeRegion.h);
      } finally {
        isSyncingRegion = false;
      }
    } else {
      regionInspector.classList.add("hidden");
    }
  }
);

function parsePositiveInt(input: HTMLInputElement, fallback: number): number {
  const parsed = Number.parseInt(input.value, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

function parseNonNegativeInt(input: HTMLInputElement): number {
  const parsed = Number.parseInt(input.value, 10);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
}

function setStatus(message: string, isError = false): void {
  statusMessage.textContent = message;
  statusMessage.classList.toggle("error", isError);
}

function updateExportButtonState(): void {
  const tileW = parsePositiveInt(inputTileW, 0);
  const tileH = parsePositiveInt(inputTileH, 0);
  const hasPrefix = inputPrefix.value.trim().length > 0;
  btnExport.disabled = !(
    loadedImage !== null &&
    currentImagePath.length > 0 &&
    currentOutputDir.length > 0 &&
    tileW > 0 &&
    tileH > 0 &&
    hasPrefix
  );
}

function syncFromSizeInputs(): void {
  if (isSyncing || !loadedImage) {
    return;
  }
  isSyncing = true;
  try {
    const tileW = parsePositiveInt(inputTileW, 1);
    const tileH = parsePositiveInt(inputTileH, 1);
    const offsetX = parseNonNegativeInt(inputOffsetX);
    const offsetY = parseNonNegativeInt(inputOffsetY);
    const marginRight = parseNonNegativeInt(inputMarginRight);
    const marginBottom = parseNonNegativeInt(inputMarginBottom);
    const spacingX = parseNonNegativeInt(inputSpacingX);
    const spacingY = parseNonNegativeInt(inputSpacingY);

    const availW = Math.max(0, loadedImage.naturalWidth - offsetX - marginRight);
    const availH = Math.max(0, loadedImage.naturalHeight - offsetY - marginBottom);

    const cols = Math.max(1, Math.floor((availW + spacingX) / (tileW + spacingX)));
    const rows = Math.max(1, Math.floor((availH + spacingY) / (tileH + spacingY)));

    inputCols.value = String(cols);
    inputRows.value = String(rows);
  } finally {
    isSyncing = false;
  }
}

function syncFromCountInputs(): void {
  if (isSyncing || !loadedImage) {
    return;
  }
  isSyncing = true;
  try {
    const cols = parsePositiveInt(inputCols, 1);
    const rows = parsePositiveInt(inputRows, 1);
    const offsetX = parseNonNegativeInt(inputOffsetX);
    const offsetY = parseNonNegativeInt(inputOffsetY);
    const marginRight = parseNonNegativeInt(inputMarginRight);
    const marginBottom = parseNonNegativeInt(inputMarginBottom);
    const spacingX = parseNonNegativeInt(inputSpacingX);
    const spacingY = parseNonNegativeInt(inputSpacingY);

    const availW = Math.max(0, loadedImage.naturalWidth - offsetX - marginRight);
    const availH = Math.max(0, loadedImage.naturalHeight - offsetY - marginBottom);

    const tileW = Math.max(1, Math.floor((availW - (cols - 1) * spacingX) / cols));
    const tileH = Math.max(1, Math.floor((availH - (rows - 1) * spacingY) / rows));

    inputTileW.value = String(tileW);
    inputTileH.value = String(tileH);
  } finally {
    isSyncing = false;
  }
}

function pushGridToPreview(): void {
  preview.setGrid({
    tileW: parsePositiveInt(inputTileW, 0),
    tileH: parsePositiveInt(inputTileH, 0),
    offsetX: parseNonNegativeInt(inputOffsetX),
    offsetY: parseNonNegativeInt(inputOffsetY),
    marginRight: parseNonNegativeInt(inputMarginRight),
    marginBottom: parseNonNegativeInt(inputMarginBottom),
    spacingX: parseNonNegativeInt(inputSpacingX),
    spacingY: parseNonNegativeInt(inputSpacingY),
    skipEmpty: inputSkipEmpty.checked,
  });
  updateExportButtonState();
}

function extractBasename(path: string): string {
  const parts = path.split(/[\\/]/);
  return parts[parts.length - 1] || path;
}

function stripExtension(filename: string): string {
  const dotIdx = filename.lastIndexOf(".");
  return dotIdx > 0 ? filename.slice(0, dotIdx) : filename;
}

function loadImageFromPath(filePath: string): void {
  const img = new Image();
  img.onload = () => {
    loadedImage = img;
    currentImagePath = filePath;

    const filename = extractBasename(filePath);
    imageMeta.textContent = `${filename} — ${img.naturalWidth}x${img.naturalHeight} px`;
    if (inputPrefix.value.trim() === "" || inputPrefix.value === "sprite") {
      inputPrefix.value = stripExtension(filename);
    }

    emptyState.classList.add("hidden");
    btnAutoDetect.disabled = false;
    preview.setImage(img);
    if (gridMode === "size") {
      syncFromSizeInputs();
    } else {
      syncFromCountInputs();
    }
    pushGridToPreview();
    setStatus("");
  };
  img.onerror = () => {
    setStatus(`Failed to load image preview for "${filePath}".`, true);
  };
  img.src = toAssetUrl(filePath);
}

function updateGridModeUI(nextMode: GridMode): void {
  gridMode = nextMode;
  const isSizeMode = gridMode === "size";
  inputTileW.disabled = !isSizeMode;
  inputTileH.disabled = !isSizeMode;
  inputCols.disabled = isSizeMode;
  inputRows.disabled = isSizeMode;
}

btnOpenImage.addEventListener("click", async () => {
  const selected = await open({
    multiple: false,
    filters: [{ name: "Spritesheets", extensions: SUPPORTED_EXTENSIONS }],
  });
  if (typeof selected === "string") {
    loadImageFromPath(selected);
  }
});

btnAutoDetect.addEventListener("click", async () => {
  if (!currentImagePath) {
    return;
  }

  btnAutoDetect.disabled = true;
  setStatus("Detecting grid dimensions...");

  try {
    const detected = await detectGrid(currentImagePath);

    if (gridMode !== "size") {
      const sizeRadio = document.querySelector<HTMLInputElement>(
        'input[name="grid-mode"][value="size"]'
      );
      if (sizeRadio) {
        sizeRadio.checked = true;
      }
      updateGridModeUI("size");
    }

    inputTileW.value = String(detected.tileW);
    inputTileH.value = String(detected.tileH);
    inputOffsetX.value = String(detected.offsetX);
    inputOffsetY.value = String(detected.offsetY);
    inputMarginRight.value = String(detected.marginRight);
    inputMarginBottom.value = String(detected.marginBottom);
    inputSpacingX.value = String(detected.spacingX);
    inputSpacingY.value = String(detected.spacingY);

    syncFromSizeInputs();
    pushGridToPreview();
    setStatus(
      `Auto-detected (Beta): ${detected.tileW}x${detected.tileH} px (${detected.method}). Verify grid before export.`
    );
  } catch (err) {
    setStatus(String(err), true);
  } finally {
    btnAutoDetect.disabled = !currentImagePath;
  }
});

btnChooseOutput.addEventListener("click", async () => {
  const selected = await open({
    directory: true,
    multiple: false,
  });
  if (typeof selected === "string") {
    currentOutputDir = selected;
    inputOutputDir.value = selected;
    updateExportButtonState();
    setStatus("");
  }
});

btnZoomFit.addEventListener("click", () => {
  preview.fitToScreen();
});

document.querySelectorAll<HTMLButtonElement>("[data-zoom]").forEach((btn) => {
  btn.addEventListener("click", () => {
    const zoomValue = Number.parseFloat(btn.dataset.zoom ?? "1");
    preview.setZoom(zoomValue);
  });
});

document.querySelectorAll<HTMLInputElement>('input[name="grid-mode"]').forEach((radio) => {
  radio.addEventListener("change", () => {
    if (radio.checked) {
      updateGridModeUI(radio.value as GridMode);
    }
  });
});

[inputTileW, inputTileH].forEach((el) => {
  el.addEventListener("input", () => {
    syncFromSizeInputs();
    pushGridToPreview();
  });
});

[inputCols, inputRows].forEach((el) => {
  el.addEventListener("input", () => {
    syncFromCountInputs();
    pushGridToPreview();
  });
});

document.querySelectorAll<HTMLInputElement>('input[name="tool-mode"]').forEach((radio) => {
  radio.addEventListener("change", () => {
    if (radio.checked) {
      preview.setToolMode(radio.value as ToolMode);
    }
  });
});

btnClearSelection.addEventListener("click", () => {
  preview.clearSelection();
});

[inputRegionX, inputRegionY, inputRegionW, inputRegionH].forEach((el) => {
  el.addEventListener("input", () => {
    if (isSyncingRegion) {
      return;
    }
    preview.updateActiveRegion({
      x: parseNonNegativeInt(inputRegionX),
      y: parseNonNegativeInt(inputRegionY),
      w: parsePositiveInt(inputRegionW, 1),
      h: parsePositiveInt(inputRegionH, 1),
    });
  });
});

[
  inputOffsetX,
  inputOffsetY,
  inputMarginRight,
  inputMarginBottom,
  inputSpacingX,
  inputSpacingY,
].forEach((el) => {
  el.addEventListener("input", () => {
    if (gridMode === "size") {
      syncFromSizeInputs();
    } else {
      syncFromCountInputs();
    }
    pushGridToPreview();
  });
});

inputSkipEmpty.addEventListener("change", pushGridToPreview);
inputPrefix.addEventListener("input", updateExportButtonState);

btnExport.addEventListener("click", async () => {
  if (!currentImagePath || !currentOutputDir) {
    return;
  }

  btnExport.disabled = true;
  setStatus("Slicing spritesheet...");

  try {
    const selectedRegions = preview.getSelectedRegions();
    const result = await sliceSpritesheet({
      imagePath: currentImagePath,
      outputDir: currentOutputDir,
      prefix: inputPrefix.value.trim(),
      tileW: parsePositiveInt(inputTileW, 0),
      tileH: parsePositiveInt(inputTileH, 0),
      offsetX: parseNonNegativeInt(inputOffsetX),
      offsetY: parseNonNegativeInt(inputOffsetY),
      marginRight: parseNonNegativeInt(inputMarginRight),
      marginBottom: parseNonNegativeInt(inputMarginBottom),
      spacingX: parseNonNegativeInt(inputSpacingX),
      spacingY: parseNonNegativeInt(inputSpacingY),
      skipEmpty: inputSkipEmpty.checked,
      regions: selectedRegions.length > 0 ? selectedRegions : undefined,
    });

    setStatus(
      `Exported ${result.exportedCount} frame(s) (${result.skippedCount} empty skipped) to ${result.outputDir}.`
    );
  } catch (err) {
    setStatus(String(err), true);
  } finally {
    updateExportButtonState();
  }
});

void getCurrentWebview().onDragDropEvent((event) => {
  if (event.payload.type === "over") {
    dropOverlay.classList.remove("hidden");
  } else if (event.payload.type === "leave") {
    dropOverlay.classList.add("hidden");
  } else if (event.payload.type === "drop") {
    dropOverlay.classList.add("hidden");
    const firstPath = event.payload.paths[0];
    if (firstPath) {
      loadImageFromPath(firstPath);
    }
  }
});
