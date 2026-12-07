// City placements are in meters. Both walking and rendering use this shell,
// independent of the optional venue contents or the standalone room registry.
import { INTERIOR_FLOOR } from "../food/interiors.ts";
import type { RoomId } from "../roomTypes.ts";
import type { Vec2 } from "../walk.ts";
import type { Instance, Kind } from "./instanceTypes.ts";

type Placement = {
  building: string;
  venue: RoomId;
  floor: string;
  origin: readonly [number, number, number];
  yaw: number;
  entrance: Vec2;
  facing: number;
  walkable: readonly Vec2[];
  aperture: { center: Vec2; normal: Vec2; width: number; height: number };
};

// The north end of Jade Whisk's row has room to widen its bay toward Asia-4.
// Leave its original portal at z=49 during the standalone-room rollout.
const jade: Placement = {
  building: "food-jade-whisk-matcha",
  venue: "boba-matcha",
  floor: "ground",
  origin: [335.4, 0, 47],
  yaw: -Math.PI / 2,
  entrance: [-2, 5.4],
  facing: 0,
  walkable: INTERIOR_FLOOR,
  aperture: { center: [330, 45], normal: [-1, 0], width: 2.2, height: 2.9 },
};

export function cityPoint(p: Placement, [x, z]: Vec2): Vec2 {
  const c = Math.cos(p.yaw),
    s = Math.sin(p.yaw);
  return [p.origin[0] + c * x + s * z, p.origin[2] - s * x + c * z];
}
export function localPoint(p: Placement, world: Vec2): Vec2 {
  const x = world[0] - p.origin[0],
    z = world[1] - p.origin[2];
  const c = Math.cos(p.yaw),
    s = Math.sin(p.yaw);
  return [c * x - s * z, s * x + c * z];
}

function rectangle(x0: number, z0: number, x1: number, z1: number): Vec2[] {
  return [
    [x0, z0],
    [x1, z0],
    [x1, z1],
    [x0, z1],
  ];
}

// The pilot's street-aligned bay runs from local x=-5 to +5. Keep the
// sill, glass and lintel separate so the interior sees the same street.
function jadeShell(p: Placement) {
  const pieces: {
    kind: Kind;
    instance: Instance;
    walkBlock: boolean;
    cameraBlock: boolean;
  }[] = [];
  function box(
    kind: Kind,
    color: string,
    x0: number,
    y0: number,
    z0: number,
    x1: number,
    y1: number,
    z1: number,
    walkBlock = false,
    cameraBlock = walkBlock,
  ) {
    const [x, z] = cityPoint(p, [(x0 + x1) / 2, (z0 + z1) / 2]);
    pieces.push({
      kind,
      instance: {
        x,
        y: p.origin[1] + (y0 + y1) / 2,
        z,
        sx: x1 - x0,
        sy: y1 - y0,
        sz: z1 - z0,
        rot: [0, p.yaw, 0],
        color,
      },
      walkBlock,
      cameraBlock,
    });
  }
  const wall = "#d9c7a2",
    trim = "#315d52",
    wood = "#995937";
  const front = p.entrance[1],
    back = front - 7,
    h = 4.2,
    t = 0.22;
  const left = p.entrance[0] - p.aperture.width / 2,
    right = left + p.aperture.width;
  box("stucco", wall, -5, 0, back, 5, h, back + t, true);
  for (const x of [-5, 5 - t])
    box("stucco", wall, x, 0, back + t, x + t, h, front, true);
  box("stucco", wall, -5 + t, 0, front - t, left, h, front, true);
  box(
    "band",
    trim,
    left,
    p.aperture.height,
    front - t,
    right,
    h,
    front,
    false,
    true,
  );
  box("band", trim, right, 0, front - t, right + t, h, front, true);
  box("band", trim, right + t, 0, front - t, 5 - t, 0.65, front, true);
  box(
    "glass",
    "#afd9cf",
    right + t,
    0.65,
    front - 0.13,
    5 - t,
    2.9,
    front - 0.09,
    true,
  );
  box("band", trim, right + t, 2.9, front - t, 5 - t, h, front, false, true);
  box("band", trim, 2.2, 0.65, front - 0.15, 2.27, 2.9, front - 0.07);
  box("planks", "#ceab85", -5, 0.02, back, 5, 0.145, front);
  box(
    "concrete",
    "#d8c9b0",
    left,
    0.04,
    front - 0.1,
    right,
    0.155,
    front + 1.3,
  );
  // A closed box provides an underside as well as a roof.
  box("furniture", "#e8d5b3", -5, h, back, 5, h + 0.22, front, false, true);
  box("band", trim, -5, h + 0.22, back, 5, h + 0.47, front);
  // Counter, shelves, canisters and menu board remain visible behind the glass.
  box("siding", wood, -4.6, 0.145, back + 0.3, 4.5, 1.1, back + 1.15, true);
  box("band", "#e2cbaa", -4.7, 1.1, back + 0.28, 4.6, 1.2, back + 1.2);
  box("panel", trim, -2.9, 1.65, back + t, -0.4, 2.85, back + t + 0.06);
  for (const y of [1.75, 2.45]) {
    box("band", wood, 0, y, back + t, 4, y + 0.1, back + 0.62);
    for (const x of [0.35, 1.0, 1.75, 2.45, 3.2])
      box(
        "band",
        y > 2 ? "#b58464" : "#aac394",
        x,
        y + 0.1,
        back + 0.31,
        x + 0.38,
        y + 0.4,
        back + 0.58,
      );
  }
  return pieces;
}
function place(p: Placement) {
  const pieces = jadeShell(p);
  const polygons = (points: readonly Vec2[]) =>
    points.map((pt) => cityPoint(p, pt));
  // Ground-floor city facades are cardinal. Rotate each local part into its
  // world bounds once for the camera's ray and pedestrian footprint.
  const volumes = pieces.map(({ instance: i }) => {
    const c = Math.abs(Math.cos(p.yaw)),
      s = Math.abs(Math.sin(p.yaw));
    const dx = (c * i.sx + s * i.sz) / 2,
      dz = (s * i.sx + c * i.sz) / 2;
    return {
      x0: i.x - dx,
      x1: i.x + dx,
      y0: i.y - i.sy / 2,
      y1: i.y + i.sy / 2,
      z0: i.z - dz,
      z1: i.z + dz,
    };
  });
  const [x, z] = p.entrance,
    half = p.aperture.width / 2;
  return {
    ...p,
    pieces,
    footprint: polygons(rectangle(-5, -1.6, 5, 5.4)),
    surfaces: [
      polygons(p.walkable),
      polygons(rectangle(x - half, z - 0.3, x + half, z + 1.3)),
    ],
    blockers: volumes.flatMap((v, i) =>
      pieces[i].walkBlock ? [rectangle(v.x0, v.z0, v.x1, v.z1)] : [],
    ),
    cameraWalls: volumes.filter((_, i) => pieces[i].cameraBlock),
  };
}
export const WALK_INS = [place(jade)] as const;
export const walkInFor = (building: string) =>
  WALK_INS.find((p) => p.building === building);

// Slab intersection on a finite boom, padded for the camera's near plane.
export function cameraClearance(
  x: number,
  y: number,
  z: number,
  ex: number,
  ey: number,
  ez: number,
): number {
  let nearest = 1;
  for (const p of WALK_INS) {
    if (
      Math.abs(x - p.aperture.center[0]) > 14 ||
      Math.abs(z - p.aperture.center[1]) > 14
    )
      continue;
    for (const b of p.cameraWalls) {
      let lo = 0,
        hi = nearest;
      for (let axis = 0; axis < 3; axis++) {
        const a = axis === 0 ? x : axis === 1 ? y : z;
        const d = (axis === 0 ? ex : axis === 1 ? ey : ez) - a;
        const min = (axis === 0 ? b.x0 : axis === 1 ? b.y0 : b.z0) - 0.12;
        const max = (axis === 0 ? b.x1 : axis === 1 ? b.y1 : b.z1) + 0.12;
        if (Math.abs(d) < 1e-9) {
          if (a < min || a > max) {
            hi = -1;
            break;
          }
          continue;
        }
        const t0 = (min - a) / d,
          t1 = (max - a) / d;
        lo = Math.max(lo, Math.min(t0, t1));
        hi = Math.min(hi, Math.max(t0, t1));
        if (hi < lo) break;
      }
      if (hi >= lo) nearest = lo;
    }
  }
  return nearest;
}
