// Apartment indoor greenhouse stand: a two-tier wood-and-brass shelf on the
// open east wall displaying up to 6 potted houseplants from `houseplantDesk`.
// Pots reflect the player's material choice, foliage scales with growth stage,
// and rare cultivars show distinct variegated coloring plus a subtle gold ring.
// Low-poly and static (zero useFrame allocations), keeping low-tier draw calls
// minimal. Publishes `data-houseplants-count` and `data-houseplants-rare` on
// the WebGL canvas for E2E and screenshot verification.

import { useEffect } from "react";
import { useThree } from "@react-three/fiber";
import {
  HOUSEPLANT_POTS,
  HOUSEPLANT_SPECIES,
  plantGrowth,
  type HouseplantInstance,
} from "../../../../game/hobbies/houseplants.ts";
import { houseplantDesk, useHouseplantClock } from "./session.ts";

/** East-wall stand placement ([x, y, z] meters), clear of windows and doors. */
export const GREENHOUSE_STAND_POS = [3.42, 0, 0.9] as const;

/** Six shelf slots across two tiers (3 per tier, spaced 0.48 m along local x). */
const SLOT_OFFSETS: readonly (readonly [number, number, number])[] = [
  [-0.48, 0.86, 0],
  [0, 0.86, 0],
  [0.48, 0.86, 0],
  [-0.48, 0.36, 0],
  [0, 0.36, 0],
  [0.48, 0.36, 0],
];

/** Renders one potted plant scaled to its growth stage and pot style. */
function PottedPlant({
  plant,
  position,
  now,
}: {
  plant: HouseplantInstance;
  position: readonly [number, number, number];
  now: number;
}) {
  const def = HOUSEPLANT_SPECIES[plant.species];
  const pot = HOUSEPLANT_POTS[plant.pot];
  const growth = plantGrowth(plant, now);
  const foliageScale = 0.45 + growth.stage * 0.16;
  const leafColor = plant.rare ? def.rareColor : def.leafColor;

  return (
    <group position={[position[0], position[1], position[2]]}>
      {/* Pot body and rim */}
      <mesh position={[0, 0.085, 0]}>
        <cylinderGeometry args={[0.085, 0.062, 0.17, 10]} />
        <meshStandardMaterial
          color={pot.color}
          roughness={
            plant.pot === "brass" ? 0.3 : plant.pot === "glass" ? 0.15 : 0.72
          }
          metalness={plant.pot === "brass" ? 0.8 : 0.05}
        />
      </mesh>
      <mesh position={[0, 0.165, 0]}>
        <cylinderGeometry args={[0.095, 0.088, 0.025, 10]} />
        <meshStandardMaterial color={pot.rim} roughness={0.55} />
      </mesh>
      {/* Rare cultivar gold saucer ring */}
      {plant.rare && (
        <mesh position={[0, 0.01, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.072, 0.105, 16]} />
          <meshStandardMaterial
            color="#ffd166"
            emissive="#c9a45c"
            emissiveIntensity={0.45}
            roughness={0.35}
            metalness={0.75}
          />
        </mesh>
      )}
      {/* Soil disc */}
      <mesh position={[0, 0.168, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[0.078, 10]} />
        <meshStandardMaterial
          color={growth.dry ? "#7a5e44" : "#3a291b"}
          roughness={0.95}
        />
      </mesh>
      {/* Foliage shaped by species and scaled by growth stage */}
      <group
        position={[0, 0.175, 0]}
        scale={[foliageScale, foliageScale, foliageScale]}
      >
        <mesh position={[0, 0.14, 0]}>
          <sphereGeometry args={[0.13, 8, 7]} />
          <meshStandardMaterial color={leafColor} roughness={0.65} />
        </mesh>
        <mesh position={[-0.08, 0.18, 0.05]} rotation={[0.2, 0.3, 0.45]}>
          <sphereGeometry args={[0.09, 7, 6]} />
          <meshStandardMaterial color={def.leafColor} roughness={0.68} />
        </mesh>
        <mesh position={[0.08, 0.17, -0.04]} rotation={[-0.2, -0.3, -0.4]}>
          <sphereGeometry args={[0.085, 7, 6]} />
          <meshStandardMaterial color={leafColor} roughness={0.65} />
        </mesh>
        {(def.shape === "trail" || def.shape === "pearls") && (
          <>
            <mesh position={[-0.06, -0.06, 0.08]}>
              <sphereGeometry args={[0.048, 6, 5]} />
              <meshStandardMaterial color={leafColor} roughness={0.7} />
            </mesh>
            <mesh position={[0.05, -0.1, 0.09]}>
              <sphereGeometry args={[0.042, 6, 5]} />
              <meshStandardMaterial color={def.leafColor} roughness={0.7} />
            </mesh>
          </>
        )}
      </group>
    </group>
  );
}

/**
 * The apartment's indoor greenhouse shelf on the east wall. Renders the player's
 * active houseplants and publishes dataset counters for tests.
 */
export function IndoorGreenhouse() {
  const { houseplants } = houseplantDesk.use();
  const { gl } = useThree();
  const now = useHouseplantClock();
  const count = houseplants?.plants.length ?? 0;
  const rareCount = houseplants?.plants.filter((p) => p.rare).length ?? 0;

  useEffect(() => {
    gl.domElement.dataset.houseplantsCount = String(count);
    gl.domElement.dataset.houseplantsRare = String(rareCount);
    return () => {
      delete gl.domElement.dataset.houseplantsCount;
      delete gl.domElement.dataset.houseplantsRare;
    };
  }, [count, rareCount, gl]);

  if (!houseplants) return null;
  return (
    <group
      name="apartment-indoor-greenhouse"
      position={[
        GREENHOUSE_STAND_POS[0],
        GREENHOUSE_STAND_POS[1],
        GREENHOUSE_STAND_POS[2],
      ]}
      rotation={[0, -Math.PI / 2, 0]}
    >
      {/* Two wood shelves */}
      {[0.34, 0.84].map((y) => (
        <mesh key={y} position={[0, y, 0]}>
          <boxGeometry args={[1.48, 0.04, 0.38]} />
          <meshStandardMaterial color="#8c6747" roughness={0.78} />
        </mesh>
      ))}
      {/* Four brushed-brass frame posts */}
      {[-0.69, 0.69].map((x) =>
        [-0.15, 0.15].map((z) => (
          <mesh key={`${x}-${z}`} position={[x, 0.56, z]}>
            <cylinderGeometry args={[0.018, 0.018, 1.12, 8]} />
            <meshStandardMaterial
              color="#c9a45c"
              roughness={0.35}
              metalness={0.8}
            />
          </mesh>
        )),
      )}
      {/* Active potted houseplants */}
      {houseplants.plants.slice(0, SLOT_OFFSETS.length).map((plant, idx) => (
        <PottedPlant
          key={plant.id}
          plant={plant}
          position={SLOT_OFFSETS[idx]}
          now={now}
        />
      ))}
    </group>
  );
}
