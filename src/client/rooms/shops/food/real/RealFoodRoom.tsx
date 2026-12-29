// The shell of the real food interiors: painted back and side walls on a PBR
// set, a wainscot, a rubber cove base, a floor on its own tile or wood set, a
// one-sided ceiling (drop tiles or plaster; culled from above, so the
// standalone camera still looks down into the room), the lights (standalone
// only: embedded in the city, the city's own sun, sky and rig light it), the
// counter NPC and the seated regulars. Each venue passes its `ShellSpec` and
// dresses the rest as children. Part of the shops rooms (see ../../README.md);
// ../palette.ts has the staff type and ../FoodRoom.tsx the diners.
//
// The plan is the standard food shell of
// src/game/city/buildings/walkInShells.ts: inner faces at x = +-4.1 and
// z = -2.1, a walkable floor from z = -0.6 (the counter's front) to the door
// at z = 5.4, so the room drops into its city storefront unchanged. Axes: +x
// east, +z south (the door), -z north (the counter and back wall).

import { useEffect, useMemo, useRef, type JSX, type ReactNode } from "react";
import * as THREE from "three";
import type { FoodVenue } from "../../../../../game/food/venues.ts";
import { ROOMS, type RoomId } from "../../../../../game/rooms.ts";
import { holdItem } from "../../../../food/store.ts";
import { surface } from "../../../../city/worldTexture.ts";
import { Floor, type PickHandler } from "../../../shared/Floor.tsx";
import { HdriLight } from "../../../shared/HdriLight.tsx";
import { canvasTex } from "../../../shared/materials.ts";
import { MARQUEE, NeonText } from "../../../shared/Neon.tsx";
import { PortalPads } from "../../../shared/PortalPads.tsx";
import { TalkingNpc } from "../../../shared/TalkingNpc.tsx";
import { Diners } from "../FoodRoom.tsx";
import type { CounterStaff } from "../palette.ts";
import { Kit, UP, DOWN, BOX, disposeGroup, wearMaterial } from "./kit.ts";
import { isMesh } from "../../../../world/guards.ts";
import { useEmbedded } from "../../../shared/embedded.ts";

/** A PBR surface from public/textures: `scale` repeats per meter. */
export type SurfaceSpec = { id: string; scale: number; color: string };

/**
 * Everything a venue chooses about its shell: its room id (for the portal
 * pads and diners), finishes, lights and an optional neon sign.
 */
export type ShellSpec = {
  room: RoomId;
  /** Floor to ceiling, meters. */
  height: number;
  floor: SurfaceSpec & { roughness?: number; mirror?: number; mix?: number };
  wall: SurfaceSpec;
  /** A tiled or paneled band up the lower wall. */
  wainscot?: SurfaceSpec & { height: number };
  /** The cove base along the walls. */
  base: string;
  ceiling: { kind: "tile"; color: string } | { kind: "plaster"; color: string };
  /** The warm or cool bounce: sky from above, ground from the floor. */
  fill: { sky: string; ground: string; intensity: number };
  /**
   * At most two real point lights (the render budget; not enforced by the
   * type): the room's main practical and a spot. Standalone only.
   */
  lights: readonly {
    position: readonly [number, number, number];
    color: string;
    intensity: number;
    distance: number;
  }[];
  /** The dark behind the open front, seen from the standalone camera. */
  background: string;
  /** The lit sign on the back wall, when the venue has one. */
  neon?: {
    color: string;
    position: readonly [number, number, number];
    width: number;
  };
};

/**
 * A mineral-fiber drop ceiling for a `w` by `d` room: speckled tiles in a
 * white T-bar grid, one 0.6 m tile per repeat, `color` as the tile paint. The
 * speckle uses its own fixed-seed generator, so every room's tiles match.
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
      // a few water stains and the T-bar on the tile's edges
      ctx.fillStyle = "rgba(150,120,70,0.07)";
      ctx.beginPath();
      ctx.ellipse(34, 40, 18, 12, 0.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#ece9e0";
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

/**
 * A counter-service food room built to its `ShellSpec`: walls, floor,
 * ceiling and lights, the counter NPC and the regulars. `children` is the
 * venue's own fit-out. Tapping the staff hands the doll the next menu item,
 * cycling through `venue.menu` (which must not be empty).
 */
export function RealFoodRoom({
  venue,
  shell,
  staff,
  onPick,
  children,
}: {
  venue: FoodVenue;
  shell: ShellSpec;
  staff: CounterStaff;
  onPick: PickHandler;
  children?: ReactNode;
}): JSX.Element {
  const { height: H } = shell;
  // inside its city storefront the city's sun, sky and light rig light it
  const embedded = useEmbedded();
  const next = useRef(0);
  const order = () => {
    holdItem(venue.menu[next.current % venue.menu.length]);
    next.current += 1;
  };

  const built = useMemo(() => {
    const wall = surface(shell.wall.id, {
      scale: shell.wall.scale,
      color: shell.wall.color,
      roughness: 0.92,
    });
    const kit = new Kit();
    // back wall and the two side walls, their inner faces 1 cm inside the
    // city shell's so the two never fight over the same plane
    kit.mat(wall, BOX, [0, H / 2, -2.2], [8.4, H, 0.2]);
    kit.mat(wall, BOX, [-4.2, H / 2, 1.65], [0.2, H, 7.5]);
    kit.mat(wall, BOX, [4.2, H / 2, 1.65], [0.2, H, 7.5]);
    if (shell.wainscot) {
      const w = surface(shell.wainscot.id, {
        scale: shell.wainscot.scale,
        color: shell.wainscot.color,
        roughness: 0.4,
      });
      const h = shell.wainscot.height;
      kit.mat(w, BOX, [0, h / 2, -2.07], [8.2, h, 0.04]);
      kit.mat(w, BOX, [-4.07, h / 2, 1.65], [0.04, h, 7.5]);
      kit.mat(w, BOX, [4.07, h / 2, 1.65], [0.04, h, 7.5]);
      // a cap rail on top of the wainscot
      kit.box("gloss", shell.base, [0, h + 0.02, -2.06], [8.2, 0.04, 0.06]);
      kit.box("gloss", shell.base, [-4.06, h + 0.02, 1.65], [0.06, 0.04, 7.5]);
      kit.box("gloss", shell.base, [4.06, h + 0.02, 1.65], [0.06, 0.04, 7.5]);
    }
    // cove base, a dark line where the wall meets the floor
    kit.box("matte", shell.base, [0, 0.055, -2.06], [8.2, 0.11, 0.04]);
    kit.box("matte", shell.base, [-4.06, 0.055, 1.65], [0.04, 0.11, 7.5]);
    kit.box("matte", shell.base, [4.06, 0.055, 1.65], [0.04, 0.11, 7.5]);
    // foot-traffic wear over the floor
    kit.mat(wearMaterial(), UP, [0, 0.004, 1.65], [8.2, 1, 7.5]);
    const group = kit.build();
    // none of it takes clicks: only the floor does
    group.traverse((o) => {
      if (isMesh(o)) o.raycast = () => {};
    });

    const ceilingMat =
      shell.ceiling.kind === "tile"
        ? dropCeiling(shell.ceiling.color, 8.2, 7.5)
        : new THREE.MeshStandardMaterial({
            color: shell.ceiling.color,
            roughness: 0.95,
          });
    const ceiling = new THREE.Mesh(DOWN.clone(), ceilingMat);
    ceiling.position.set(0, H, 1.65);
    ceiling.scale.set(8.2, 1, 7.5);
    ceiling.raycast = () => {};
    group.add(ceiling);
    return { group, ceilingMat };
  }, [shell, H]);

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
      {!embedded && (
        <>
          <color attach="background" args={[shell.background]} />
          <HdriLight file="anniversary_lounge" intensity={0.22} />
          <hemisphereLight
            args={[shell.fill.sky, shell.fill.ground, shell.fill.intensity]}
          />
          {shell.lights.map((l, i) => (
            <pointLight
              key={i}
              position={[l.position[0], l.position[1], l.position[2]]}
              color={l.color}
              intensity={l.intensity}
              distance={l.distance}
            />
          ))}
        </>
      )}
      <Floor
        width={8}
        depth={6}
        center={[0, 2.4]}
        color={shell.floor.color}
        texture={{ id: shell.floor.id, scale: shell.floor.scale }}
        roughness={shell.floor.roughness ?? 0.6}
        mirror={shell.floor.mirror ?? 0.12}
        mixStrength={shell.floor.mix ?? 0.35}
        low={{ metalness: 0, roughness: shell.floor.roughness ?? 0.6 }}
        onPick={onPick}
      />
      <PortalPads room={ROOMS[shell.room]} color="#ffd9a0" />
      <primitive object={built.group} />
      {shell.neon && (
        <NeonText
          text={venue.name.toUpperCase()}
          color={shell.neon.color}
          font={MARQUEE}
          width={shell.neon.width}
          position={[...shell.neon.position]}
        />
      )}
      <TalkingNpc
        name={staff.name}
        role={staff.role}
        look={staff.look}
        mood="idle"
        at={[0, 0, -1.7]}
        rot={0}
        seed={staff.seed}
        situation="action-ordering"
        // streamed in from down the street, she would greet nobody
        greet={!embedded}
        context={{ venue: shell.room }}
        onTap={order}
      />
      <Diners room={shell.room} />
      {children}
    </>
  );
}
