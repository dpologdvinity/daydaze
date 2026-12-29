// The Meshy street props whose spots come from the facade recipes
// (buildings/realFacade.ts), which src/game cannot import. MeshyStreet.tsx draws them
// with the layout's STREET_PROPS (src/game/city/street/meshyStreet.ts), and
// meshyFacadeProps.test.ts prices them on top of the low-tier budget. Split out
// of the component so a Node test can load it without React.
import type { Prop } from "../../../game/city/street/meshyStreet.ts";
import {
  corniceSpots,
  doorSpots,
  roofSpots,
  waterTowerSpots,
} from "../buildings/realFacade.ts";

/** Roof clutter, water tanks, cornices, doors, and the window units and fire
 * escapes hung on the walls as chunks build (those two have no spots here:
 * `live` marks them as placed by RealBuildings as each chunk builds). */
export function facadeStreetProps(): Prop[] {
  const roofs = roofSpots();
  const doors = doorSpots();
  return [
    { file: "water-tank", height: 7.5, spots: waterTowerSpots() },
    // roof clutter: invisible from the street, so the low tier skips it
    {
      file: "rooftop-hvac",
      height: 1.8,
      spots: roofs.hvac,
      highOnly: true,
    },
    {
      file: "satellite-dishes",
      height: 1.6,
      spots: roofs.dishes,
      highOnly: true,
    },
    { file: "window-ac", height: 0.42, spots: [], live: "ac" },
    { file: "fire-escape", height: 3.6, spots: [], live: "escape", lift: -2.6 },
    // art/city/trim_kit.py's cornice module (Blender, not Meshy): its base
    // is the spot, which already sits at the cornice's foot
    {
      file: "cornice",
      height: 1.0,
      spots: corniceSpots(),
      lift: -0.14,
      range: 180,
      highOnly: true,
      tint: { color: "#c9bfae", roughness: 0.85 },
    },
    // its doors, in their own paint and brass
    {
      file: "door-entry",
      height: 2.4,
      spots: doors.entry,
      lift: -0.14,
      range: 180,
      highOnly: true,
    },
    {
      file: "door-stoop",
      height: 2.9,
      spots: doors.stoop,
      lift: -0.14,
      range: 180,
      highOnly: true,
    },
  ];
}
