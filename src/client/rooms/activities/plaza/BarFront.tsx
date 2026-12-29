// The Plaza bar's front dressing: a neon sign and counter glassware. The
// martini neon and cocktails are alcohol imagery, so they draw only at the
// adult tier (ADULT_OK, src/client/adult.ts); 13+ gets a soda neon. Split out
// of Storefronts.tsx; which parts show at each tier is in barFrontParts.ts.

import { useMemo } from "react";
import * as THREE from "three";
import { Cocktail } from "../../shared/Cocktail.tsx";
import { neonMat } from "../../shared/materials.ts";
import { Neon } from "../../shared/Neon.tsx";
import { barFrontParts } from "./barFrontParts.ts";
import { SHOP_Z } from "./layout.ts";

/**
 * The bar's neon sign and counter glassware. The martini and cocktails are
 * alcohol imagery, so they draw only at the adult tier; 13+ sees a soda neon
 * and an empty counter (the tier split lives in ./barFrontParts.ts).
 */
export function BarFront({ adult, x }: { adult: boolean; x: number }) {
  return (
    <group position={[x, 0, SHOP_Z]}>
      {barFrontParts(adult).map((part, i) => {
        const position: [number, number, number] = [...part.position];
        switch (part.kind) {
          case "martini-neon":
            return <MartiniNeon key={i} position={position} />;
          case "soda-neon":
            return <SodaNeon key={i} position={position} />;
          case "cocktail":
            return <Cocktail key={i} position={position} scale={part.scale} />;
        }
      })}
    </group>
  );
}

/** A neon soda cup with a straw: the all-ages stand-in for the martini. */
function SodaNeon(props: { position: [number, number, number] }) {
  const cup = useMemo(
    () =>
      [
        [-0.32, 0.3],
        [-0.22, -0.4],
        [0.22, -0.4],
        [0.32, 0.3],
        [-0.32, 0.3],
      ].map(([x, y]) => new THREE.Vector3(x, y, 0)),
    [],
  );
  const straw = useMemo(
    () =>
      [
        [0.05, 0.3],
        [0.12, 0.62],
        [0.3, 0.7],
      ].map(([x, y]) => new THREE.Vector3(x, y, 0)),
    [],
  );
  return (
    <group {...props}>
      <Neon points={cup} color="#3dff9a" k={3.4} radius={0.022} />
      <Neon points={straw} color="#ff5fc1" k={3.4} radius={0.016} />
      <mesh position={[0, -0.05, 0]} material={neonMat("#ffb02e", 4)}>
        <circleGeometry args={[0.12, 20]} />
      </mesh>
    </group>
  );
}

/** A neon martini glass for the bar (adult tier only). */
function MartiniNeon(props: { position: [number, number, number] }) {
  const glass = useMemo(
    () =>
      [
        [-0.42, 0.42],
        [0, -0.05],
        [0.42, 0.42],
        [-0.42, 0.42],
      ].map(([x, y]) => new THREE.Vector3(x, y, 0)),
    [],
  );
  const stem = useMemo(
    () =>
      [
        [0, -0.05],
        [0, -0.5],
        [-0.22, -0.56],
        [0.22, -0.56],
      ].map(([x, y]) => new THREE.Vector3(x, y, 0)),
    [],
  );
  return (
    <group {...props}>
      <Neon points={glass} color="#3dff9a" k={3.4} radius={0.022} />
      <Neon points={stem} color="#3dff9a" k={3.4} radius={0.02} />
      <mesh position={[0.18, 0.36, 0]} material={neonMat("#ffb02e", 4)}>
        <circleGeometry args={[0.1, 20]} />
      </mesh>
    </group>
  );
}
