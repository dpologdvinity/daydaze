// A lit display plinth for a trophy standing on a room's floor: a square
// body with a glowing band, a cap slab, a base trim and (when `pool` is set)
// a ring of light on the floor. Its footprint is the same square the room's
// blockers keep solid (`half` is the half-width), so the two share one
// constant in the room's layout module. The trophy goes in as `children`,
// standing on the cap, inside its own AssetSlot: a failed or slow GLB leaves
// the plinth standing, so the blocker is never invisible.
import type { ReactNode } from "react";
import { AssetSlot } from "./AssetBoundary.tsx";
import { hdr } from "./materials.ts";

/** Height of the plinth body, so callers can stand a model on the cap. */
export const PLINTH_HEIGHT = 0.9;
/** Top of the cap slab: where a trophy's feet go. */
export const PLINTH_TOP = PLINTH_HEIGHT + 0.05;

/**
 * The plinth at `at` ([x, z] in room meters), a square 2 x `half` meters on a
 * side. `body` colors the box and cap, `band` the glowing strip under the cap,
 * `trim` the glowing base trim and (with `pool`) the floor ring. `children` (the
 * trophy) stand on `PLINTH_TOP` at the plinth's center.
 */
export function TrophyPlinth({
  at,
  half,
  body,
  band,
  trim,
  pool,
  children,
}: {
  at: readonly [number, number];
  half: number;
  /** Body and cap color. */
  body: string;
  /** Glowing band just under the cap. */
  band: string;
  /** Glowing base trim (and the floor ring when `pool`). */
  trim: string;
  pool?: boolean;
  children: ReactNode;
}) {
  const w = half * 2;
  return (
    <group position={[at[0], 0, at[1]]}>
      <mesh position-y={PLINTH_HEIGHT / 2}>
        <boxGeometry args={[w, PLINTH_HEIGHT, w]} />
        <meshStandardMaterial color={body} roughness={0.45} />
      </mesh>
      <mesh position-y={PLINTH_HEIGHT - 0.12}>
        <boxGeometry args={[w + 0.02, 0.04, w + 0.02]} />
        <meshBasicMaterial color={hdr(band, 1.8)} toneMapped={false} />
      </mesh>
      <mesh position-y={PLINTH_HEIGHT + 0.025}>
        <boxGeometry args={[w + 0.1, 0.05, w + 0.1]} />
        <meshStandardMaterial color={body} roughness={0.45} />
      </mesh>
      <mesh position-y={0.03}>
        <boxGeometry args={[w + 0.02, 0.06, w + 0.02]} />
        <meshBasicMaterial color={hdr(trim, 1.6)} toneMapped={false} />
      </mesh>
      {pool && (
        <mesh position-y={0.012} rotation-x={-Math.PI / 2}>
          <ringGeometry args={[half * 1.5, half * 1.5 + 0.06, 40]} />
          <meshBasicMaterial color={hdr(trim, 1.6)} toneMapped={false} />
        </mesh>
      )}
      <group position-y={PLINTH_TOP}>
        <AssetSlot>{children}</AssetSlot>
      </group>
    </group>
  );
}
