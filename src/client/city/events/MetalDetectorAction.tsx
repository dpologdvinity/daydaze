// Accessible dock action to open or close the Metal Detector panel.
import { DockAction } from "../../ui/hud/ActionDock.tsx";
import { metalDetectingDesk } from "./metalDetectingDesk.ts";

export function MetalDetectorAction() {
  const { open, state } = metalDetectingDesk.use();
  return (
    <DockAction
      id="metal-detector"
      priority={5}
      label={
        open
          ? "Close detector"
          : state.detectorOwned
            ? "Metal detector"
            : "Get detector"
      }
      onClick={() => {
        const position = open
          ? null
          : (metalDetectingDesk.get().readPosition?.() ?? null);
        metalDetectingDesk.set({
          open: !open,
          position: position ? [position[0], position[1]] : null,
        });
      }}
    />
  );
}
