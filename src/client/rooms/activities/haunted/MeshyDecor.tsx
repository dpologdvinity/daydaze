// The Haunted House's Meshy decor in the entry hall (placement in
// src/game/events/hauntedSets.ts): the astronomer's clock against the cross
// wall and the mirror transom over the doorless gap, on a dark lintel that
// closes the gap above head height. Each model sits in its own AssetSlot, so a
// failed load leaves the lintel and the rest of the house standing.

import { meshyDir } from "../../../../game/city/street/meshyModels.ts";
import {
  HALL_CLOCK,
  HALL_GAP,
  MIRROR_TRANSOM,
} from "../../../../game/events/hauntedSets.ts";
import { AssetSlot } from "../../shared/AssetBoundary.tsx";
import { Prop } from "../../shared/Prop.tsx";
import { WALL_H } from "../hauntedhouse/build.ts";

/** The clock, the lintel over the gap, and the transom on the lintel's face (the lintel is a plain dark box, so it stays if a model fails to load). */
export function HauntedDecor() {
  const { x0, x1, z0, z1, under } = HALL_GAP;
  const { scale, size, centerX, centerY } = MIRROR_TRANSOM;
  // the model is rolled a quarter turn about z (+y becomes -x), so its
  // height runs along x: shift it by half so it centers on `centerX`
  const long = size.height * scale;
  return (
    <>
      <AssetSlot>
        <Prop
          dir={meshyDir(HALL_CLOCK.model)}
          model={HALL_CLOCK.model}
          position={[HALL_CLOCK.at[0], 0, HALL_CLOCK.at[1]]}
          {...HALL_CLOCK.size}
          glow={0.3}
        />
      </AssetSlot>
      <mesh position={[(x0 + x1) / 2, (under + WALL_H) / 2, (z0 + z1) / 2]}>
        <boxGeometry args={[x1 - x0, WALL_H - under, z1 - z0]} />
        <meshStandardMaterial color="#17101a" roughness={0.9} />
      </mesh>
      <AssetSlot>
        <Prop
          dir={meshyDir(MIRROR_TRANSOM.model)}
          model={MIRROR_TRANSOM.model}
          position={[
            centerX + long / 2,
            centerY,
            z1 + (size.depth * scale) / 2,
          ]}
          rotation-z={Math.PI / 2}
          width={size.width * scale}
          depth={size.depth * scale}
          height={long}
        />
      </AssetSlot>
    </>
  );
}
