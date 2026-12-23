import { getCurrentWebview } from "@tauri-apps/api/webview";
import { open } from "@tauri-apps/plugin-dialog";
import type { CanvasPreview } from "../canvas/canvas-preview";
import { parseNonNegativeInt, parsePositiveInt, type AppElements } from "../dom";
import {
  computeColsAndRows,
  computeTileSizeFromCounts,
  type GridMarginsAndSpacing,
  type GridMode,
} from "../grid-math";
import {
  allowAssetFile,
  detectGrid,
  sliceSpritesheet,
  toAssetUrl,
  type SliceConfig,
} from "../ipc";

const SUPPORTED_EXTENSIONS = ["png", "webp", "jpg", "jpeg", "bmp"];

interface GridPanelState {
  currentImagePath: string;
  currentOutputDir: string;
  loadedImage: HTMLImageElement | null;
}

interface GridSyncController {
  getMode: () => GridMode;
  readMarginsAndSpacing: () => GridMarginsAndSpacing;
  updateExportButtonState: () => void;
  syncFromSizeInputs: () => void;
  syncFromCountInputs: () => void;
  syncCurrentGridMode: () => void;
  updateGridModeUI: (nextMode: GridMode) => void;
  pushGridToPreview: () => void;
}

function hasSupportedExtension(filePath: string): boolean {
  const dotIdx = filePath.lastIndexOf(".");
  if (dotIdx <= 0) {
    return false;
  }
  const ext = filePath.slice(dotIdx + 1).toLowerCase();
  return SUPPORTED_EXTENSIONS.includes(ext);
}

function extractBasename(path: string): string {
  const parts = path.split(/[\\/]/);
  return parts[parts.length - 1] || path;
}

function stripExtension(filename: string): string {
  const dotIdx = filename.lastIndexOf(".");
  return dotIdx > 0 ? filename.slice(0, dotIdx) : filename;
}

function setStatusMessage(elements: AppElements, message: string, isError = false): void {
  elements.statusMessage.textContent = message;
  elements.statusMessage.classList.toggle("error", isError);
}

function createGridSync(
  elements: AppElements,
  preview: CanvasPreview,
  state: GridPanelState
): GridSyncController {
  let gridMode: GridMode = "size";
  let isSyncing = false;

  const readMarginsAndSpacing = (): GridMarginsAndSpacing => ({
    offsetX: parseNonNegativeInt(elements.inputOffsetX),
    offsetY: parseNonNegativeInt(elements.inputOffsetY),
    marginRight: parseNonNegativeInt(elements.inputMarginRight),
    marginBottom: parseNonNegativeInt(elements.inputMarginBottom),
    spacingX: parseNonNegativeInt(elements.inputSpacingX),
    spacingY: parseNonNegativeInt(elements.inputSpacingY),
  });

  const updateExportButtonState = (): void => {
    const tileW = parsePositiveInt(elements.inputTileW, 0);
    const tileH = parsePositiveInt(elements.inputTileH, 0);
    const hasPrefix = elements.inputPrefix.value.trim().length > 0;
    elements.btnExport.disabled = !(
      state.loadedImage !== null &&
      state.currentImagePath.length > 0 &&
      state.currentOutputDir.length > 0 &&
      tileW > 0 &&
      tileH > 0 &&
      hasPrefix
    );
  };

  const syncFromSizeInputs = (): void => {
    if (isSyncing || !state.loadedImage) {
      return;
    }
    isSyncing = true;
    try {
      const { cols, rows } = computeColsAndRows(
        state.loadedImage.naturalWidth,
        state.loadedImage.naturalHeight,
        parsePositiveInt(elements.inputTileW, 1),
        parsePositiveInt(elements.inputTileH, 1),
        readMarginsAndSpacing()
      );
      elements.inputCols.value = String(cols);
      elements.inputRows.value = String(rows);
    } finally {
      isSyncing = false;
    }
  };

  const syncFromCountInputs = (): void => {
    if (isSyncing || !state.loadedImage) {
      return;
    }
    isSyncing = true;
    try {
      const { tileW, tileH } = computeTileSizeFromCounts(
        state.loadedImage.naturalWidth,
        state.loadedImage.naturalHeight,
        parsePositiveInt(elements.inputCols, 1),
        parsePositiveInt(elements.inputRows, 1),
        readMarginsAndSpacing()
      );
      elements.inputTileW.value = String(tileW);
      elements.inputTileH.value = String(tileH);
    } finally {
      isSyncing = false;
    }
  };

  const syncCurrentGridMode = (): void => {
    if (gridMode === "size") {
      syncFromSizeInputs();
    } else {
      syncFromCountInputs();
    }
  };

  const updateGridModeUI = (nextMode: GridMode): void => {
    gridMode = nextMode;
    const isSizeMode = gridMode === "size";
    elements.inputTileW.disabled = !isSizeMode;
    elements.inputTileH.disabled = !isSizeMode;
    elements.inputCols.disabled = isSizeMode;
    elements.inputRows.disabled = isSizeMode;
  };

  const pushGridToPreview = (): void => {
    preview.setGrid({
      tileW: parsePositiveInt(elements.inputTileW, 0),
      tileH: parsePositiveInt(elements.inputTileH, 0),
      ...readMarginsAndSpacing(),
      skipEmpty: elements.inputSkipEmpty.checked,
    });
    updateExportButtonState();
  };

  return {
    getMode: () => gridMode,
    readMarginsAndSpacing,
    updateExportButtonState,
    syncFromSizeInputs,
    syncFromCountInputs,
    syncCurrentGridMode,
    updateGridModeUI,
    pushGridToPreview,
  };
}

function createImageLoader(
  elements: AppElements,
  preview: CanvasPreview,
  state: GridPanelState,
  gridSync: GridSyncController
): (filePath: string) => Promise<void> {
  let loadToken = 0;

  return async (filePath: string): Promise<void> => {
    const token = ++loadToken;
    let allowedPath: string;
    try {
      allowedPath = await allowAssetFile(filePath);
    } catch (err) {
      if (token !== loadToken) {
        return;
      }
      setStatusMessage(elements, String(err), true);
      return;
    }

    if (token !== loadToken) {
      return;
    }

    const img = new Image();
    img.onload = () => {
      if (token !== loadToken) {
        return;
      }
      state.loadedImage = img;
      state.currentImagePath = allowedPath;

      const filename = extractBasename(allowedPath);
      elements.imageMeta.textContent = `${filename} — ${img.naturalWidth}x${img.naturalHeight} px`;
      if (elements.inputPrefix.value.trim() === "" || elements.inputPrefix.value === "sprite") {
        elements.inputPrefix.value = stripExtension(filename);
      }

      elements.emptyState.classList.add("hidden");
      elements.btnAutoDetect.disabled = false;
      preview.setImage(img);
      gridSync.syncCurrentGridMode();
      gridSync.pushGridToPreview();
      setStatusMessage(elements, "");
    };
    img.onerror = () => {
      if (token !== loadToken) {
        return;
      }
      setStatusMessage(elements, `Failed to load image preview for "${allowedPath}".`, true);
    };
    img.src = toAssetUrl(allowedPath);
  };
}

function bindZoomControls(elements: AppElements, preview: CanvasPreview): void {
  elements.btnZoomFit.addEventListener("click", () => {
    preview.fitToScreen();
  });

  elements.zoomPresetButtons.forEach((btn) => {
    btn.addEventListener("click", () => {
      const zoomValue = Number.parseFloat(btn.dataset.zoom ?? "1");
      preview.setZoom(zoomValue);
    });
  });
}

function bindGridInputs(elements: AppElements, gridSync: GridSyncController): void {
  elements.gridModeRadios.forEach((radio) => {
    radio.addEventListener("change", () => {
      if (radio.checked) {
        gridSync.updateGridModeUI(radio.value as GridMode);
      }
    });
  });

  [elements.inputTileW, elements.inputTileH].forEach((el) => {
    el.addEventListener("input", () => {
      gridSync.syncFromSizeInputs();
      gridSync.pushGridToPreview();
    });
  });

  [elements.inputCols, elements.inputRows].forEach((el) => {
    el.addEventListener("input", () => {
      gridSync.syncFromCountInputs();
      gridSync.pushGridToPreview();
    });
  });

  [
    elements.inputOffsetX,
    elements.inputOffsetY,
    elements.inputMarginRight,
    elements.inputMarginBottom,
    elements.inputSpacingX,
    elements.inputSpacingY,
  ].forEach((el) => {
    el.addEventListener("input", () => {
      gridSync.syncCurrentGridMode();
      gridSync.pushGridToPreview();
    });
  });

  elements.inputSkipEmpty.addEventListener("change", gridSync.pushGridToPreview);
  elements.inputPrefix.addEventListener("input", gridSync.updateExportButtonState);
}

function bindAutoDetect(
  elements: AppElements,
  state: GridPanelState,
  gridSync: GridSyncController
): void {
  elements.btnAutoDetect.addEventListener("click", async () => {
    if (!state.currentImagePath) {
      return;
    }

    elements.btnAutoDetect.disabled = true;
    setStatusMessage(elements, "Detecting grid dimensions...");

    try {
      const detected = await detectGrid(state.currentImagePath);

      if (gridSync.getMode() !== "size") {
        const sizeRadio = elements.gridModeRadios.find((radio) => radio.value === "size");
        if (sizeRadio) {
          sizeRadio.checked = true;
        }
        gridSync.updateGridModeUI("size");
      }

      elements.inputTileW.value = String(detected.tileW);
      elements.inputTileH.value = String(detected.tileH);
      elements.inputOffsetX.value = String(detected.offsetX);
      elements.inputOffsetY.value = String(detected.offsetY);
      elements.inputMarginRight.value = String(detected.marginRight);
      elements.inputMarginBottom.value = String(detected.marginBottom);
      elements.inputSpacingX.value = String(detected.spacingX);
      elements.inputSpacingY.value = String(detected.spacingY);

      gridSync.syncFromSizeInputs();
      gridSync.pushGridToPreview();
      setStatusMessage(
        elements,
        `Auto-detected (Beta): ${detected.tileW}x${detected.tileH} px (${detected.method}). Verify grid before export.`
      );
    } catch (err) {
      setStatusMessage(elements, String(err), true);
    } finally {
      elements.btnAutoDetect.disabled = !state.currentImagePath;
    }
  });
}

function buildSliceConfig(
  elements: AppElements,
  preview: CanvasPreview,
  state: GridPanelState,
  gridSync: GridSyncController
): SliceConfig {
  const base = {
    imagePath: state.currentImagePath,
    outputDir: state.currentOutputDir,
    prefix: elements.inputPrefix.value.trim(),
    skipEmpty: elements.inputSkipEmpty.checked,
  };
  const selectedRegions = preview.getSelectedRegions();
  if (selectedRegions.length > 0) {
    return {
      mode: "regions",
      ...base,
      regions: selectedRegions,
    };
  }
  return {
    mode: "grid",
    ...base,
    tileW: parsePositiveInt(elements.inputTileW, 0),
    tileH: parsePositiveInt(elements.inputTileH, 0),
    ...gridSync.readMarginsAndSpacing(),
  };
}

function bindExport(
  elements: AppElements,
  preview: CanvasPreview,
  state: GridPanelState,
  gridSync: GridSyncController
): void {
  elements.btnChooseOutput.addEventListener("click", async () => {
    const selected = await open({
      directory: true,
      multiple: false,
    });
    if (typeof selected === "string") {
      state.currentOutputDir = selected;
      elements.inputOutputDir.value = selected;
      gridSync.updateExportButtonState();
      setStatusMessage(elements, "");
    }
  });

  elements.btnExport.addEventListener("click", async () => {
    if (!state.currentImagePath || !state.currentOutputDir) {
      return;
    }

    elements.btnExport.disabled = true;
    setStatusMessage(elements, "Slicing spritesheet...");

    try {
      const result = await sliceSpritesheet(buildSliceConfig(elements, preview, state, gridSync));
      setStatusMessage(
        elements,
        `Exported ${result.exportedCount} frame(s) (${result.skippedCount} empty skipped) to ${result.outputDir}.`
      );
    } catch (err) {
      setStatusMessage(elements, String(err), true);
    } finally {
      gridSync.updateExportButtonState();
    }
  });
}

function bindDragAndDrop(
  elements: AppElements,
  loadImageFromPath: (filePath: string) => Promise<void>
): void {
  void getCurrentWebview().onDragDropEvent((event) => {
    if (event.payload.type === "over") {
      elements.dropOverlay.classList.remove("hidden");
    } else if (event.payload.type === "leave") {
      elements.dropOverlay.classList.add("hidden");
    } else if (event.payload.type === "drop") {
      elements.dropOverlay.classList.add("hidden");
      const firstPath = event.payload.paths[0];
      if (!firstPath) {
        return;
      }
      if (!hasSupportedExtension(firstPath)) {
        setStatusMessage(
          elements,
          "Unsupported file format. Please drop a PNG, WebP, JPG, or BMP image.",
          true
        );
        return;
      }
      void loadImageFromPath(firstPath);
    }
  });
}

export function initGridPanel(elements: AppElements, preview: CanvasPreview): void {
  const state: GridPanelState = {
    currentImagePath: "",
    currentOutputDir: "",
    loadedImage: null,
  };

  const gridSync = createGridSync(elements, preview, state);
  const loadImageFromPath = createImageLoader(elements, preview, state, gridSync);

  elements.btnOpenImage.addEventListener("click", async () => {
    const selected = await open({
      multiple: false,
      filters: [{ name: "Spritesheets", extensions: SUPPORTED_EXTENSIONS }],
    });
    if (typeof selected === "string") {
      await loadImageFromPath(selected);
    }
  });

  bindZoomControls(elements, preview);
  bindGridInputs(elements, gridSync);
  bindAutoDetect(elements, state, gridSync);
  bindExport(elements, preview, state, gridSync);
  bindDragAndDrop(elements, loadImageFromPath);
}
