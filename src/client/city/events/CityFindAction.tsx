// Accessible pickup control for a nearby permanent city find: a dock button
// shown only while the scene reports one in reach (`cityFindDesk`).
import { cityFindDesk } from "./cityFindDesk.ts";
import { DockAction } from "../../ui/hud/ActionDock.tsx";

export function CityFindAction() {
  const { near, take } = cityFindDesk.use();
  if (!near || !take) return null;
  return (
    <DockAction
      id="city-find"
      priority={1}
      label="Pick up collectible"
      onClick={take}
    />
  );
}
