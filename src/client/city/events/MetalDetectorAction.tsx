// Accessible dock action to open or close the Metal Detector panel.
import { DockAction } from "../../ui/hud/ActionDock.tsx";
import { metalDetectingDesk } from "./metalDetectingDesk.ts";

export function MetalDetectorAction() {
  const { open, state, readPosition } = metalDetectingDesk.use();
  // City scene loading or unmounting leaves no live foot-position reader.
  // Wait for the scene before offering the action so opening cannot race it.
  if (!readPosition) return null;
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
