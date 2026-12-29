// The Amusement Park's Meshy decor (src/game/venues/water/amusementParkDecor.ts holds where
// each piece stands and its footprint): the Starlight's station roof with its
// crest and the queue portal, the Mango Ube Comet cart on the midway, the
// Sherbet Signal at the toy train's lane and the Starship's sculpture on its
// plinth. Every model sits in its own AssetBoundary, with a plain stand-in the
// size of its footprint, so a failed load never hides the rest of the park or
// leaves an invisible blocker. Used by `../AmusementPark.tsx`. Meters, room
// space.

import { Suspense, type ReactNode } from "react";
import * as THREE from "three";
import {
  KIDDIE_SIGNAL,
  MIDWAY_CART,
  STARLIGHT_CREST,
  STARLIGHT_PORTAL,
  STARLIGHT_STATION,
  STARSHIP_SCULPTURE,
  type DecorSize,
} from "../../../../game/venues/water/amusementParkDecor.ts";
import {
  meshyDir,
  type MeshyProp,
} from "../../../../game/city/street/meshyModels.ts";
import { AssetBoundary } from "../../shared/AssetBoundary.tsx";
import { hdr } from "../../shared/materials.ts";
import { Prop } from "../../shared/Prop.tsx";
import { Boxes, type Box } from "./Instanced.tsx";

/** A Meshy model fitted to `size`, standing at `position` (its base on y), turned
 * by `yaw`, with `fallback` shown while it loads and if it fails. */
function DecorProp({
  model,
  position,
  yaw,
  size,
  fallback,
}: {
  model: MeshyProp;
  position: readonly [number, number, number];
  yaw: number;
  size: DecorSize;
  fallback: ReactNode;
}) {
  return (
    <AssetBoundary fallback={fallback}>
      <Suspense fallback={fallback}>
        <Prop
          dir={meshyDir(model)}
          model={model}
          position={[...position]}
          yaw={yaw}
          {...size}
        />
      </Suspense>
    </AssetBoundary>
  );
}

// Dark steel for the station roof and posts, and the pink glow of its trim.
const STEEL = "#2a1d3a";
const GLOW_PINK = new THREE.MeshBasicMaterial({
  color: hdr("#ff2f9a", 2),
  toneMapped: false,
});

// The station roof: a deck and four posts, one instanced draw.
const { roof, posts, postSide } = STARLIGHT_STATION;
const ROOF_PARTS: readonly Box[] = [
  {
    position: [
      (roof.x0 + roof.x1) / 2,
      roof.under + roof.thick / 2,
      (roof.z0 + roof.z1) / 2,
    ],
    size: [roof.x1 - roof.x0, roof.thick, roof.z1 - roof.z0],
    yaw: 0,
    color: STEEL,
  },
  ...posts.map(([x, z]): Box => ({
    position: [x, roof.under / 2, z],
    size: [postSide, roof.under, postSide],
    yaw: 0,
    color: STEEL,
  })),
];
/** Glowing trim along the deck's front and rear edges, so the crest stands on a lit roof. */
const ROOF_TRIM: readonly number[] = [roof.z1 + 0.03, roof.z0 - 0.03];

/** The Starlight's station roof over the boarding straight, the crest on its
 * front edge, and the queue portal the line walks under to the boarding ring.
 * (Roof is a deck on four posts, one instanced draw.) */
function StarlightDecor() {
  const { at, y, yaw, size, model } = STARLIGHT_CREST;
  const portal = STARLIGHT_PORTAL;
  const legWidth = portal.outer - portal.opening;
  return (
    <>
      <Boxes items={ROOF_PARTS} />
      {ROOF_TRIM.map((z) => (
        <mesh
          key={z}
          position={[(roof.x0 + roof.x1) / 2, roof.under + 0.05, z]}
          material={GLOW_PINK}
        >
          <boxGeometry args={[roof.x1 - roof.x0, 0.06, 0.06]} />
        </mesh>
      ))}
      <DecorProp
        model={model}
        position={[at[0], y, at[1]]}
        yaw={yaw}
        size={size}
        fallback={
          <group position={[at[0], y, at[1]]}>
            {/* a stepped plate and a taller center, in the roof's steel */}
            <mesh position-y={size.height * 0.15}>
              <boxGeometry args={[size.width, size.height * 0.3, size.depth]} />
              <meshStandardMaterial color={STEEL} />
            </mesh>
            <mesh position-y={size.height * 0.55}>
              <boxGeometry
                args={[size.width * 0.35, size.height * 0.5, size.depth]}
              />
              <meshStandardMaterial color={STEEL} />
            </mesh>
          </group>
        }
      />
      <DecorProp
        model={portal.model}
        position={[portal.at[0], 0, portal.at[1]]}
        yaw={portal.yaw}
        size={portal.size}
        fallback={
          <group position={[portal.at[0], 0, portal.at[1]]}>
            {[-1, 1].map((side) => (
              <mesh
                key={side}
                position={[
                  side * (portal.opening + legWidth / 2),
                  portal.size.height / 2,
                  0,
                ]}
              >
                <boxGeometry
                  args={[legWidth, portal.size.height, portal.size.depth]}
                />
                <meshStandardMaterial color={STEEL} />
              </mesh>
            ))}
          </group>
        }
      />
    </>
  );
}

/** The Mango Ube Comet cart in the west line of booths: a plain cabinet stands in
 * for it while it loads or if it fails, so its blocker is never an invisible wall. */
function MidwayDecor() {
  const { at, yaw, size, model } = MIDWAY_CART;
  const position = [at[0], 0, at[1]] as const;
  return (
    <DecorProp
      model={model}
      position={position}
      yaw={yaw}
      size={size}
      fallback={
        <mesh position={[at[0], size.height / 4, at[1]]} rotation-y={yaw}>
          <boxGeometry args={[size.width, size.height / 2, size.depth]} />
          <meshStandardMaterial color="#8a4fd0" />
        </mesh>
      }
    />
  );
}

/** The Sherbet Signal by the lane to the toy train's station: a plain post and
 * disc stand in for it while it loads or if it fails, on the same footing. */
function KiddieDecor() {
  const { at, yaw, size, model, footing } = KIDDIE_SIGNAL;
  return (
    <DecorProp
      model={model}
      position={[at[0], 0, at[1]]}
      yaw={yaw}
      size={size}
      fallback={
        <group position={[at[0], 0, at[1]]}>
          <mesh position-y={0.12}>
            <boxGeometry
              args={[footing.half * 2, 0.24, footing.halfDepth * 2]}
            />
            <meshStandardMaterial color="#cfc6dc" />
          </mesh>
          <mesh position-y={size.height / 2}>
            <cylinderGeometry args={[0.05, 0.05, size.height, 8]} />
            <meshStandardMaterial color="#9fe3c4" />
          </mesh>
        </group>
      }
    />
  );
}

// The apricot glow of the Starship plinth's top edge.
const GLOW_APRICOT = new THREE.MeshBasicMaterial({
  color: hdr("#ff9a4d", 2),
  toneMapped: false,
});

/** The Starship's marquee sculpture on its lit plinth, on the fixed side of the
 * ride. The plinth is solid and drawn whether or not the model loads. */
function StarshipDecor() {
  const { at, yaw, size, model, plinth } = STARSHIP_SCULPTURE;
  return (
    <>
      <mesh position={[at[0], plinth.height / 2, at[1]]}>
        <boxGeometry args={[plinth.width, plinth.height, plinth.depth]} />
        <meshStandardMaterial color="#20103a" roughness={0.6} />
      </mesh>
      {/* a glowing band round the plinth's top edge */}
      <mesh
        position={[
          at[0],
          plinth.height - 0.02,
          at[1] + plinth.depth / 2 + 0.01,
        ]}
        material={GLOW_APRICOT}
      >
        <boxGeometry args={[plinth.width, 0.05, 0.03]} />
      </mesh>
      <DecorProp
        model={model}
        position={[at[0], plinth.height, at[1]]}
        yaw={yaw}
        size={size}
        fallback={
          <group position={[at[0], plinth.height, at[1]]}>
            {/* a planet with its ring, on the plinth */}
            <mesh position-y={size.height * 0.45}>
              <sphereGeometry args={[size.height * 0.28, 16, 12]} />
              <meshStandardMaterial color="#6a3fa0" />
            </mesh>
            <mesh position-y={size.height * 0.45} rotation-x={Math.PI / 2.4}>
              <torusGeometry args={[size.height * 0.45, 0.04, 6, 32]} />
              <meshStandardMaterial color="#ff9a4d" />
            </mesh>
          </group>
        }
      />
    </>
  );
}

/** The park's Meshy decor, venue by venue. */
export function MeshyDecor() {
  return (
    <>
      <StarlightDecor />
      <MidwayDecor />
      <KiddieDecor />
      <StarshipDecor />
    </>
  );
}
