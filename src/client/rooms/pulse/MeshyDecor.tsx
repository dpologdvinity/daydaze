// Pulse's Meshy decor: the Ion Ribbon DJ booth, the Citrus Voltage portal over
// the street door and the Cherry Circuit light crown above the dance floor.
// Each model is optional: AssetBoundary lets the room carry on without it, and
// the booth falls back to a plain desk so the decks never float.
import { PULSE_DECOR } from "../../../game/pulseDecor.ts";
import { meshyDir } from "../../../game/meshyModels.ts";
import { AssetSlot } from "../shared/AssetBoundary.tsx";
import { Prop } from "../shared/Prop.tsx";

/** The crown model's height, from the top of its hanging rods to the jewels. */
const CROWN_HEIGHT = 1.62;

/** A plain desk in the booth's place while its model loads or if it fails. */
function Desk() {
  const [x, z] = PULSE_DECOR.booth.at;
  return (
    <group position={[x, 0, z]}>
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
      <AssetSlot>
        <Prop
          model="pulse-faceted-portal"
          dir={meshyDir("pulse-faceted-portal")}
          width={4}
          depth={1.3}
          height={3.6}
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
