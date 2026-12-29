// The shell of the third-wave food rooms (Kamayan Hall, Espresso Lab, the
// Skate-Up Diner, Lune): the big-lot cousin of food/real/RealFoodRoom.tsx.
// Where that shell is fixed to the 8.2 m storefront plan, a `HallSpec` carries
// its own floor bounds and ceiling height, so each venue keeps its walkable
// layout from game/ and gets real walls on PBR sets, a wainscot with a cap
// rail, a cove base, a floor on a tile or wood set, a one-sided ceiling
// (culled from above, so the standalone camera still looks down into the
// room), the lights and the floor's foot-traffic wear. The venue passes its
// spec and dresses the rest as children. Unlike RealFoodRoom it always adds
// its own background, environment and lights (it has no embedded mode). Part
// of the shops rooms (see ../../README.md). Axes: +x east, +z south, -z north.

import { useEffect, useMemo, type JSX, type ReactNode } from "react";
import * as THREE from "three";
import { ROOMS, type RoomId } from "../../../../../game/rooms.ts";
import { surface } from "../../../../city/worldTexture.ts";
import { isMesh } from "../../../../world/guards.ts";
import { Floor, type PickHandler } from "../../../shared/Floor.tsx";
import { HdriLight } from "../../../shared/HdriLight.tsx";
import { canvasTex } from "../../../shared/materials.ts";
import { PortalPads } from "../../../shared/PortalPads.tsx";
import { BOX, DOWN, Kit, UP, disposeGroup, wearMaterial } from "../real/kit.ts";

/** A PBR surface from public/textures: `scale` repeats per meter. */
export type SurfaceSpec = { id: string; scale: number; color: string };

/** A walkable rectangle in room meters (x0 < x1 west to east, z0 < z1 north to south). */
export type Bounds = { x0: number; x1: number; z0: number; z1: number };

/**
 * Everything a venue chooses about its hall: room id, floor bounds, height,
 * finishes, ceiling kind, lights and which wall sides to leave out.
 */
export type HallSpec = {
  room: RoomId;
  /** The walkable floor, from game/. Walls stand just outside it. */
  bounds: Bounds;
  /** Floor to ceiling, meters. */
  height: number;
  floor: SurfaceSpec & {
    roughness?: number;
    /** A painted color map (a checkerboard) that keeps the set's relief. */
    map?: THREE.Texture;
  };
  wall: SurfaceSpec;
  /** A paneled or tiled band up the lower wall, with a cap rail. */
  wainscot?: SurfaceSpec & { height: number };
  /** The cove base along the walls. */
  base: string;
  ceiling:
    | { kind: "tile"; color: string }
    | { kind: "plaster"; color: string }
    | { kind: "panel"; color: string };
  /** The warm or cool bounce: sky from above, ground from the floor. */
  fill: { sky: string; ground: string; intensity: number };
  /**
   * At most two real point lights (the render budget; not enforced by the
   * type): the main practical and a spot.
   */
  lights: readonly {
    position: readonly [number, number, number];
    color: string;
    intensity: number;
    distance: number;
  }[];
  /** The dark behind the open front, seen from the standalone camera. */
  background: string;
  /** Strength of the environment light; defaults to 0.22. */
  hdri?: number;
  /** The tint of the portal pads at the door. */
  portal?: string;
  /** Skip the wall on a side (a room that builds its own glazed or opened
   * wall there). */
  open?: { east?: boolean; west?: boolean; north?: boolean };
};

/**
 * A mineral-fiber drop ceiling for a `w` by `d` room: speckled tiles in a
 * white T-bar grid, one 0.6 m tile per repeat. (A near copy of the one in
 * ../real/RealFoodRoom.tsx, with a slightly different T-bar color.)
 */
function dropCeiling(color: string, w: number, d: number) {
  const t = canvasTex(
    128,
    128,
    (ctx) => {
      ctx.fillStyle = color;
      ctx.fillRect(0, 0, 128, 128);
      let s = 11;
      const rnd = () => {
        s = (s * 16807) % 2147483647;
        return s / 2147483647;
      };
      for (let i = 0; i < 900; i++) {
        ctx.fillStyle = `rgba(70,64,52,${0.04 + rnd() * 0.1})`;
        ctx.fillRect(rnd() * 128, rnd() * 128, 1 + rnd() * 2, 1);
      }
      ctx.fillStyle = "rgba(150,120,70,0.07)";
      ctx.beginPath();
      ctx.ellipse(34, 40, 18, 12, 0.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#e4e1d8";
      ctx.lineWidth = 5;
      ctx.strokeRect(0, 0, 128, 128);
      ctx.strokeStyle = "rgba(60,56,48,0.35)";
      ctx.lineWidth = 1;
      ctx.strokeRect(3, 3, 122, 122);
    },
    [w / 0.6, d / 0.6],
  );
  return new THREE.MeshStandardMaterial({ map: t, roughness: 0.95 });
}

/** A stainless-steel ceiling for a `w` by `d` room: brushed panels with a seam every 0.9 m (one panel per texture repeat). */
function panelCeiling(color: string, w: number, d: number) {
  const t = canvasTex(
    128,
    128,
    (ctx) => {
      ctx.fillStyle = color;
      ctx.fillRect(0, 0, 128, 128);
      let s = 5;
      const rnd = () => {
        s = (s * 16807) % 2147483647;
        return s / 2147483647;
      };
      // brushing streaks
      for (let i = 0; i < 260; i++) {
        ctx.fillStyle = `rgba(255,255,255,${0.03 + rnd() * 0.06})`;
        ctx.fillRect(0, rnd() * 128, 128, 1);
      }
      ctx.strokeStyle = "rgba(40,44,50,0.55)";
      ctx.lineWidth = 2;
      ctx.strokeRect(0, 0, 128, 128);
    },
    [w / 0.9, d / 0.9],
  );
  return new THREE.MeshStandardMaterial({
    map: t,
    roughness: 0.5,
    metalness: 0.15,
  });
}

/**
 * A big-lot food room: walls, floor, ceiling and lights built to a
 * `HallSpec`, then the venue's own `children`. Walls are 0.2 m thick boxes
 * whose inner faces sit on the floor bounds; the floor is matte and takes the
 * clicks (`onPick`).
 */
export function Hall({
  spec,
  onPick,
  children,
}: {
  spec: HallSpec;
  onPick: PickHandler;
  children?: ReactNode;
}): JSX.Element {
  const { bounds: b, height: H } = spec;
  const W = b.x1 - b.x0;
  const D = b.z1 - b.z0;
  const CX = (b.x0 + b.x1) / 2;
  const CZ = (b.z0 + b.z1) / 2;

  const built = useMemo(() => {
    const wall = surface(spec.wall.id, {
      scale: spec.wall.scale,
      color: spec.wall.color,
      roughness: 0.92,
    });
    const kit = new Kit();
    const east = !spec.open?.east;
    const west = !spec.open?.west;
    const north = !spec.open?.north;
    // back wall and the side walls, 0.2 m thick with their inner faces on the
    // floor's edge, so they sit just inside the city shell and never fight
    // it (a side in `spec.open` is skipped)
    if (north) kit.mat(wall, BOX, [CX, H / 2, b.z0 - 0.1], [W + 0.4, H, 0.2]);
    if (west) kit.mat(wall, BOX, [b.x0 - 0.1, H / 2, CZ], [0.2, H, D]);
    if (east) kit.mat(wall, BOX, [b.x1 + 0.1, H / 2, CZ], [0.2, H, D]);
    if (spec.wainscot) {
      const w = surface(spec.wainscot.id, {
        scale: spec.wainscot.scale,
        color: spec.wainscot.color,
        roughness: 0.45,
      });
      const h = spec.wainscot.height;
      if (north) kit.mat(w, BOX, [CX, h / 2, b.z0 - 0.02], [W, h, 0.04]);
      if (west) kit.mat(w, BOX, [b.x0 - 0.02, h / 2, CZ], [0.04, h, D]);
      if (east) kit.mat(w, BOX, [b.x1 + 0.02, h / 2, CZ], [0.04, h, D]);
      if (north)
        kit.box(
          "gloss",
          spec.base,
          [CX, h + 0.02, b.z0 - 0.02],
          [W, 0.04, 0.07],
        );
      if (west)
        kit.box(
          "gloss",
          spec.base,
          [b.x0 - 0.02, h + 0.02, CZ],
          [0.07, 0.04, D],
        );
      if (east)
        kit.box(
          "gloss",
          spec.base,
          [b.x1 + 0.02, h + 0.02, CZ],
          [0.07, 0.04, D],
        );
    }
    // cove base, a dark line where wall meets floor
    if (north)
      kit.box("matte", spec.base, [CX, 0.06, b.z0 - 0.015], [W, 0.12, 0.03]);
    if (west)
      kit.box("matte", spec.base, [b.x0 - 0.015, 0.06, CZ], [0.03, 0.12, D]);
    if (east)
      kit.box("matte", spec.base, [b.x1 + 0.015, 0.06, CZ], [0.03, 0.12, D]);
    // foot-traffic wear over the floor
    kit.mat(wearMaterial(), UP, [CX, 0.004, CZ], [W, 1, D]);
    const group = kit.build();
    // none of it takes clicks: only the floor does
    group.traverse((o) => {
      if (isMesh(o)) o.raycast = () => {};
    });

    const c = spec.ceiling;
    const ceilingMat =
      c.kind === "tile"
        ? dropCeiling(c.color, W, D)
        : c.kind === "panel"
          ? panelCeiling(c.color, W, D)
          : new THREE.MeshStandardMaterial({ color: c.color, roughness: 0.95 });
    const ceiling = new THREE.Mesh(DOWN.clone(), ceilingMat);
    ceiling.position.set(CX, H, CZ);
    ceiling.scale.set(W, 1, D);
    ceiling.raycast = () => {};
    group.add(ceiling);
    return { group, ceilingMat };
  }, [spec, H, W, D, CX, CZ, b.x0, b.x1, b.z0]);

  useEffect(
    () => () => {
      disposeGroup(built.group);
      built.ceilingMat.map?.dispose();
      built.ceilingMat.dispose();
    },
    [built],
  );

  return (
    <>
      <color attach="background" args={[spec.background]} />
      <HdriLight file="anniversary_lounge" intensity={spec.hdri ?? 0.22} />
      <hemisphereLight
        args={[spec.fill.sky, spec.fill.ground, spec.fill.intensity]}
      />
      {spec.lights.map((l, i) => (
        <pointLight
          key={i}
          position={[l.position[0], l.position[1], l.position[2]]}
          color={l.color}
          intensity={l.intensity}
          distance={l.distance}
        />
      ))}
      <Floor
        width={W}
        depth={D}
        center={[CX, CZ]}
        color={spec.floor.color}
        // a painted map (a checkerboard) stands alone: the set's grout would
        // not line up with its squares
        texture={
          spec.floor.map
            ? undefined
            : { id: spec.floor.id, scale: spec.floor.scale }
        }
        map={spec.floor.map}
        roughness={spec.floor.roughness ?? 0.6}
        // the mirror read as a flooded floor in the diner and Lune; a real
        // hall floor is matte wood, tile or concrete
        matte
        onPick={onPick}
      />
      <PortalPads room={ROOMS[spec.room]} color={spec.portal ?? "#ffd9a0"} />
      <primitive object={built.group} />
      {children}
    </>
  );
}
