import "@fontsource/silkscreen/latin-400.css";
import "@fontsource/silkscreen/latin-700.css";
import "@fontsource/dotgothic16/latin-400.css";
import { CanvasPreview } from "./canvas/canvas-preview";
import { getAppElements } from "./dom";
import { initGridPanel } from "./ui/grid-panel";
import { initRegionInspector, type RegionInspectorController } from "./ui/region-inspector";

const elements = getAppElements();
let regionInspectorController: RegionInspectorController | null = null;

const preview = new CanvasPreview(
  elements.previewCanvas,
  elements.viewportContainer,
  (zoom) => {
    elements.zoomIndicator.textContent = `${Math.round(zoom * 100)}%`;
  },
  (regions, activeIndex) => {
    regionInspectorController?.handleSelectionChange(regions, activeIndex);
  }
);

regionInspectorController = initRegionInspector(elements, preview);
initGridPanel(elements, preview);
