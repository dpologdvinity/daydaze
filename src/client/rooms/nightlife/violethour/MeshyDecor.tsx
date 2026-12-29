// The Violet Hour's Meshy decor: the Dark Iris vitrine against the east wall
// by the entry. It is optional: AssetSlot (shared/AssetBoundary.tsx) lets the
// room carry on if the model fails to load. Placement comes from VITRINE in
// src/game/venues/nightlife/violetHourDecor.ts; mounted by ../VioletHour.tsx.
import { Color } from "three";
import { meshyDir } from "../../../../game/city/street/meshyModels.ts";
import { VITRINE } from "../../../../game/venues/nightlife/violetHourDecor.ts";
import { AssetSlot } from "../../shared/AssetBoundary.tsx";
import { Prop } from "../../shared/Prop.tsx";

// The east wall is far from the room's three lights, so the plum lacquer and
// gold read black: lift both (color multipliers above 1 are fine in linear
// space), and lower the metal, which reflects nothing without an environment.
const LIFT = new Color(4.2, 3.6, 4.2);

/** The glass-fronted vitrine (fit to VITRINE's width and depth, 2.4 m tall), turned to face the room by VITRINE.yaw. */
export function VioletVitrine() {
  const [x, z] = VITRINE.at;
  return (
    <AssetSlot>
      <Prop
        model="violet-hour-vitrine"
        dir={meshyDir("violet-hour-vitrine")}
        width={VITRINE.width}
        depth={VITRINE.depth}
        height={2.4}
        yaw={VITRINE.yaw}
        shade={LIFT}
        metalness={0.15}
        position={[x, 0, z]}
      />
    </AssetSlot>
  );
}
