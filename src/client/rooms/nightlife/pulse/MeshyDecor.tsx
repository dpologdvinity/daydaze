// Pulse's Meshy decor: the Ion Ribbon DJ booth, the Citrus Voltage portal over
// the street door and the Cherry Circuit light crown above the dance floor.
// Each model is optional: AssetSlot (shared/AssetBoundary.tsx) lets the room
// carry on without it. The booth falls back to a plain desk so the decks never
// float, and the portal to plain footings so its blockers are never invisible.
// Placements come from PULSE_DECOR in src/game/venues/nightlife/pulseDecor.ts;
// mounted by ../Pulse.tsx.
import {
  BLOCKERS,
  PULSE_DECOR,
} from "../../../../game/venues/nightlife/pulseDecor.ts";
import { Color } from "three";
import { meshyDir } from "../../../../game/city/street/meshyModels.ts";
import { AssetSlot } from "../../shared/AssetBoundary.tsx";
import { Footings } from "../../shared/Footings.tsx";
import { Prop } from "../../shared/Prop.tsx";

// The portal's bottle-green panels and nickel read black in Pulse's dark room
// (no environment map): lift the color (multipliers above 1 are fine in linear
// space) and lower the metal.
const PORTAL_LIFT = new Color(3.2, 3.2, 3.2);

/** The crown model's height in meters, from the top of its hanging rods to the jewels (the prop hangs so its top meets `crown.y`). */
const CROWN_HEIGHT = 1.62;

/** A plain desk in the booth's place while its model loads or if it fails (3.2 m wide, 1.04 m tall). */
function Desk() {
  // the old counter's place (front at z = -5.3), where the decks and the
  // taped setlist in build.ts still sit
  const [x] = PULSE_DECOR.booth.at;
  return (
    <group position={[x, 0, -5.65]}>
      <mesh position-y={0.52}>
        <boxGeometry args={[3.2, 1.04, 0.7]} />
        <meshStandardMaterial color="#0c0c10" roughness={0.8} />
      </mesh>
      <mesh position-y={1.06}>
        <boxGeometry args={[3.3, 0.04, 0.8]} />
        <meshStandardMaterial color="#17171c" roughness={0.8} />
      </mesh>
    </group>
  );
}

/** The booth, the portal and the crown. */
export function PulseMeshyDecor() {
  const { booth, portal, crown } = PULSE_DECOR;
  return (
    <>
      <AssetSlot fallback={<Desk />}>
        <Prop
          model="pulse-ribbon-dj-booth"
          dir={meshyDir("pulse-ribbon-dj-booth")}
          width={3}
          depth={1}
          height={1.1}
          position={[booth.at[0], booth.y, booth.at[1]]}
        />
      </AssetSlot>
      <AssetSlot fallback={<Footings polygons={BLOCKERS} />}>
        <Prop
          model="pulse-faceted-portal"
          dir={meshyDir("pulse-faceted-portal")}
          width={4}
          depth={1.3}
          height={3.6}
          shade={PORTAL_LIFT}
          metalness={0.1}
          scale={portal.scale}
          position={[portal.at[0], portal.y, portal.at[1]]}
        />
      </AssetSlot>
      <AssetSlot>
        <Prop
          model="pulse-suspended-light-crown"
          dir={meshyDir("pulse-suspended-light-crown")}
          width={3}
          depth={3}
          height={CROWN_HEIGHT}
          position={[crown.at[0], crown.y - CROWN_HEIGHT, crown.at[1]]}
        />
      </AssetSlot>
    </>
  );
}
