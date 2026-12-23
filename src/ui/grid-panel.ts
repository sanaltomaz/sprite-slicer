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
import { allowAssetFile, detectGrid, sliceSpritesheet, toAssetUrl } from "../ipc";

const SUPPORTED_EXTENSIONS = ["png", "webp", "jpg", "jpeg", "bmp"];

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

export function initGridPanel(elements: AppElements, preview: CanvasPreview): void {
  let currentImagePath = "";
  let currentOutputDir = "";
  let loadedImage: HTMLImageElement | null = null;
  let gridMode: GridMode = "size";
  let isSyncing = false;
  let loadToken = 0;

  const setStatus = (message: string, isError = false): void => {
    elements.statusMessage.textContent = message;
    elements.statusMessage.classList.toggle("error", isError);
  };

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
      loadedImage !== null &&
      currentImagePath.length > 0 &&
      currentOutputDir.length > 0 &&
      tileW > 0 &&
      tileH > 0 &&
      hasPrefix
    );
  };

  const syncFromSizeInputs = (): void => {
    if (isSyncing || !loadedImage) {
      return;
    }
    isSyncing = true;
    try {
      const { cols, rows } = computeColsAndRows(
        loadedImage.naturalWidth,
        loadedImage.naturalHeight,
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
    if (isSyncing || !loadedImage) {
      return;
    }
    isSyncing = true;
    try {
      const { tileW, tileH } = computeTileSizeFromCounts(
        loadedImage.naturalWidth,
        loadedImage.naturalHeight,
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

  const pushGridToPreview = (): void => {
    preview.setGrid({
      tileW: parsePositiveInt(elements.inputTileW, 0),
      tileH: parsePositiveInt(elements.inputTileH, 0),
      ...readMarginsAndSpacing(),
      skipEmpty: elements.inputSkipEmpty.checked,
    });
    updateExportButtonState();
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

  const loadImageFromPath = async (filePath: string): Promise<void> => {
    const token = ++loadToken;
    let allowedPath: string;
    try {
      allowedPath = await allowAssetFile(filePath);
    } catch (err) {
      if (token !== loadToken) {
        return;
      }
      setStatus(String(err), true);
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
      loadedImage = img;
      currentImagePath = allowedPath;

      const filename = extractBasename(allowedPath);
      elements.imageMeta.textContent = `${filename} — ${img.naturalWidth}x${img.naturalHeight} px`;
      if (elements.inputPrefix.value.trim() === "" || elements.inputPrefix.value === "sprite") {
        elements.inputPrefix.value = stripExtension(filename);
      }

      elements.emptyState.classList.add("hidden");
      elements.btnAutoDetect.disabled = false;
      preview.setImage(img);
      syncCurrentGridMode();
      pushGridToPreview();
      setStatus("");
    };
    img.onerror = () => {
      if (token !== loadToken) {
        return;
      }
      setStatus(`Failed to load image preview for "${allowedPath}".`, true);
    };
    img.src = toAssetUrl(allowedPath);
  };

  elements.btnOpenImage.addEventListener("click", async () => {
    const selected = await open({
      multiple: false,
      filters: [{ name: "Spritesheets", extensions: SUPPORTED_EXTENSIONS }],
    });
    if (typeof selected === "string") {
      await loadImageFromPath(selected);
    }
  });

  elements.btnAutoDetect.addEventListener("click", async () => {
    if (!currentImagePath) {
      return;
    }

    elements.btnAutoDetect.disabled = true;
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

      elements.inputTileW.value = String(detected.tileW);
      elements.inputTileH.value = String(detected.tileH);
      elements.inputOffsetX.value = String(detected.offsetX);
      elements.inputOffsetY.value = String(detected.offsetY);
      elements.inputMarginRight.value = String(detected.marginRight);
      elements.inputMarginBottom.value = String(detected.marginBottom);
      elements.inputSpacingX.value = String(detected.spacingX);
      elements.inputSpacingY.value = String(detected.spacingY);

      syncFromSizeInputs();
      pushGridToPreview();
      setStatus(
        `Auto-detected (Beta): ${detected.tileW}x${detected.tileH} px (${detected.method}). Verify grid before export.`
      );
    } catch (err) {
      setStatus(String(err), true);
    } finally {
      elements.btnAutoDetect.disabled = !currentImagePath;
    }
  });

  elements.btnChooseOutput.addEventListener("click", async () => {
    const selected = await open({
      directory: true,
      multiple: false,
    });
    if (typeof selected === "string") {
      currentOutputDir = selected;
      elements.inputOutputDir.value = selected;
      updateExportButtonState();
      setStatus("");
    }
  });

  elements.btnZoomFit.addEventListener("click", () => {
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

  [elements.inputTileW, elements.inputTileH].forEach((el) => {
    el.addEventListener("input", () => {
      syncFromSizeInputs();
      pushGridToPreview();
    });
  });

  [elements.inputCols, elements.inputRows].forEach((el) => {
    el.addEventListener("input", () => {
      syncFromCountInputs();
      pushGridToPreview();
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
      syncCurrentGridMode();
      pushGridToPreview();
    });
  });

  elements.inputSkipEmpty.addEventListener("change", pushGridToPreview);
  elements.inputPrefix.addEventListener("input", updateExportButtonState);

  elements.btnExport.addEventListener("click", async () => {
    if (!currentImagePath || !currentOutputDir) {
      return;
    }

    elements.btnExport.disabled = true;
    setStatus("Slicing spritesheet...");

    try {
      const selectedRegions = preview.getSelectedRegions();
      const result = await sliceSpritesheet({
        imagePath: currentImagePath,
        outputDir: currentOutputDir,
        prefix: elements.inputPrefix.value.trim(),
        tileW: parsePositiveInt(elements.inputTileW, 0),
        tileH: parsePositiveInt(elements.inputTileH, 0),
        ...readMarginsAndSpacing(),
        skipEmpty: elements.inputSkipEmpty.checked,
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
      elements.dropOverlay.classList.remove("hidden");
    } else if (event.payload.type === "leave") {
      elements.dropOverlay.classList.add("hidden");
    } else if (event.payload.type === "drop") {
      elements.dropOverlay.classList.add("hidden");
      const firstPath = event.payload.paths[0];
      if (firstPath) {
        if (!hasSupportedExtension(firstPath)) {
          setStatus(
            "Unsupported file format. Please drop a PNG, WebP, JPG, or BMP image.",
            true
          );
          return;
        }
        void loadImageFromPath(firstPath);
      }
    }
  });
}
