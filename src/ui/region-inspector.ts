import type { CanvasPreview, ToolMode } from "../canvas/canvas-preview";
import { parseNonNegativeInt, parsePositiveInt, type AppElements } from "../dom";
import type { SliceRegion } from "../ipc";

export interface RegionInspectorController {
  handleSelectionChange: (regions: SliceRegion[], activeIndex: number | null) => void;
}

export function initRegionInspector(
  elements: AppElements,
  preview: CanvasPreview
): RegionInspectorController {
  let isSyncingRegion = false;

  document.querySelectorAll<HTMLInputElement>('input[name="tool-mode"]').forEach((radio) => {
    radio.addEventListener("change", () => {
      if (radio.checked) {
        preview.setToolMode(radio.value as ToolMode);
      }
    });
  });

  elements.btnClearSelection.addEventListener("click", () => {
    preview.clearSelection();
  });

  [
    elements.inputRegionX,
    elements.inputRegionY,
    elements.inputRegionW,
    elements.inputRegionH,
  ].forEach((el) => {
    el.addEventListener("input", () => {
      if (isSyncingRegion) {
        return;
      }
      preview.updateActiveRegion({
        x: parseNonNegativeInt(elements.inputRegionX),
        y: parseNonNegativeInt(elements.inputRegionY),
        w: parsePositiveInt(elements.inputRegionW, 1),
        h: parsePositiveInt(elements.inputRegionH, 1),
      });
    });
  });

  return {
    handleSelectionChange(regions, activeIndex) {
      elements.selectionCount.textContent =
        regions.length > 0 ? `${regions.length} selected` : "Full grid";
      elements.btnClearSelection.disabled = regions.length === 0;

      const activeRegion = activeIndex !== null ? regions[activeIndex] : undefined;
      if (activeRegion) {
        elements.regionInspector.classList.remove("hidden");
        isSyncingRegion = true;
        try {
          elements.inputRegionX.value = String(activeRegion.x);
          elements.inputRegionY.value = String(activeRegion.y);
          elements.inputRegionW.value = String(activeRegion.w);
          elements.inputRegionH.value = String(activeRegion.h);
        } finally {
          isSyncingRegion = false;
        }
      } else {
        elements.regionInspector.classList.add("hidden");
      }
    },
  };
}
