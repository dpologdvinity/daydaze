// Everything the Speedway puts over the canvas, part of `activities/speedway`:
// the menu, the race HUD and the touch driving controls. Mounted by the room
// panels (`../../../ui/panels/RoomPanels.tsx`) beside the 3D scene in
// `../Speedway.tsx`.
import { DriveControls } from "./DriveControls.tsx";
import { RaceHud, SpeedwayMenu } from "./RaceHud.tsx";

/** The Speedway's menu, race HUD and touch driving controls. */
export function SpeedwayPanels() {
  return (
    <>
      <SpeedwayMenu />
      <RaceHud />
      <DriveControls />
    </>
  );
}
