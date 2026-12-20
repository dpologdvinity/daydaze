// Hero street props generated with Meshy for the real city (public/models/
// meshy/street/, see art/meshy/meshy-tasks.json): cobra-head street lights
// along the avenues, mast-arm signals and litter baskets at every crossing,
// newsstands, bus shelters, hot dog carts and sidewalk sheds at a share of
// corners, and wooden water tanks
// on the roofs realFacade.ts picks. Each model is normalized at load (base at
// y=0, centered, scaled to its real height) and drawn as instanced parts.
import { useGLTF } from "@react-three/drei";
import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import {
  BUILDINGS,
  ROAD_EDGES,
  ROAD_NODES,
  SQUARE_BUS_STOP,
} from "../../game/city/layout.ts";
import { hash } from "../../game/city/hash.ts";
import { POLES } from "../../game/city/poles.ts";
import { partsOf } from "./CityFurniture.tsx";
import { useDetail } from "../world/quality.ts";
import type { Player } from "../world/PlayerController.tsx";
import { FURNITURE, facingOf } from "../../game/city/dressing.ts";
import {
  corniceSpots,
  doorSpots,
  roofSpots,
  waterTowerSpots,
} from "./realFacade.ts";
import { facadeProps } from "./RealBuildings.tsx";
import {
  SEAT_BLOCKERS,
  SEAT_MODEL,
  SEATS,
  SHOWER_BLOCKERS,
  SHOWER_MODEL,
  SHOWERS,
} from "../../game/city/beachsideDecor.ts";
import { meshyDir } from "../../game/meshyModels.ts";
import type { Vec2 } from "../../game/walk.ts";
import { AssetSlot } from "../rooms/shared/AssetBoundary.tsx";
import { Footings } from "../rooms/shared/Footings.tsx";

const DIR = "/models/meshy/street";

type Spot = { x: number; y: number; z: number; yaw: number; flat?: boolean };
type Prop = {
  file: string;
  /** The folder of the GLB when it is not DIR (the models with their own, registered in meshyModels.ts). */
  dir?: string;
  /** Solid footprints the walker meets: a plain slab shows in their place while the model loads or if it fails. */
  footings?: readonly (readonly Vec2[])[];
  height: number;
  spots: readonly Spot[];
  /** Hung on the facades as their chunks build (RealBuildings.facadeProps). */
  live?: "ac" | "escape";
  /** The lift of a live prop's base above its spot (a landing's stair hangs below it). */
  lift?: number;
  /** A color and roughness over the model's own (the bags came out brown). */
  tint?: { color: string; roughness: number };
  /** Draw only the spots within this many meters of the player (many spots). */
  range?: number;
  /** Skip on the low tier (its budget is spent on the walls themselves). */
  highOnly?: boolean;
};
/** The most instances a ranged prop draws at once. */
const RANGE_CAPACITY = 3000;
/** How far the low tier draws any prop: the Meshy models run 1.5k to 7k
 * triangles each and the street lights alone have 300 spots, so drawing them
 * all (2.9M triangles at the beach) left SwiftShader under 1 fps. */
const LOW_RANGE = 60;
const LIVE_CAPACITY = 8000;
/** How far the deck's showers and seats draw, both tiers: each model is 7k triangles and a shower stands every 51 m, so a longer reach spends the low tier's 300k on them. */
const BEACH_RANGE = 48;

/** Corners of every crossing: the four sidewalk corners, each with the yaw
 * that faces the street. */
function crossings(): { x: number; z: number; corners: Spot[] }[] {
  const out: { x: number; z: number; corners: Spot[] }[] = [];
  for (const n of ROAD_NODES) {
    const [x, z] = n.position;
    const d = 8.6;
    out.push({
      x,
      z,
      corners: [
        { x: x + d, y: 0, z: z - d, yaw: Math.PI * 1.25 },
        { x: x - d, y: 0, z: z - d, yaw: Math.PI * 0.75 },
        { x: x - d, y: 0, z: z + d, yaw: Math.PI * 0.25 },
        { x: x + d, y: 0, z: z + d, yaw: Math.PI * 1.75 },
      ],
    });
  }
  return out;
}

/** Street lights every 28 m down both sides of each road, turned to the curb. */
function lightSpots(): Spot[] {
  const at = new Map(ROAD_NODES.map((n) => [n.id, n.position]));
  const out: Spot[] = [];
  for (const e of ROAD_EDGES) {
    const a = at.get(e.from);
    const b = at.get(e.to);
    if (!a || !b) continue;
    const dx = b[0] - a[0];
    const dz = b[1] - a[1];
    const len = Math.hypot(dx, dz);
    if (len < 30) continue;
    const ux = dx / len;
    const uz = dz / len;
    // the curb line: half the asphalt plus a step onto the sidewalk
    const off = e.width / 2 + 0.7;
    for (let s = 14; s < len - 12; s += 28) {
      for (const side of [1, -1]) {
        const x = a[0] + ux * s - uz * off * side;
        const z = a[1] + uz * s + ux * off * side;
        // the arm reaches over the road: face the centerline
        out.push({
          x,
          y: 0,
          z,
          yaw: Math.atan2(uz * side, ux * side) + Math.PI,
        });
      }
    }
  }
  return out;
}

function props(): Prop[] {
  const xs = crossings();
  const pick = (i: number, salt: number) => hash(i * 7.1, salt);
  const baskets: Spot[] = [];
  const signals: Spot[] = [];
  const newsstands: Spot[] = [];
  const carts: Spot[] = [];
  const shelters: Spot[] = [
    { x: SQUARE_BUS_STOP[0], y: 0, z: SQUARE_BUS_STOP[1] - 1.2, yaw: Math.PI },
  ];
  xs.forEach((c, i) => {
    const [ne, nw, sw, se] = c.corners;
    if (!ne || !nw || !sw || !se) return;
    baskets.push({ ...ne, x: ne.x + 1.2 }, { ...sw, x: sw.x - 1.2 });
    signals.push({ ...nw, x: nw.x - 0.4, z: nw.z - 0.4, yaw: 0 });
    if (pick(i, 1) < 0.3)
      newsstands.push({
        ...se,
        x: se.x + 2.2,
        z: se.z + 2.2,
        yaw: Math.PI * 1.25,
      });
    if (pick(i, 2) < 0.25)
      carts.push({
        ...ne,
        x: ne.x + 2.6,
        z: ne.z - 1.0,
        yaw: pick(i, 3) * Math.PI * 2,
      });
    if (pick(i, 4) < 0.18)
      shelters.push({ ...sw, x: sw.x - 6, z: sw.z + 1.0, yaw: Math.PI });
  });
  // sidewalk sheds in front of a share of tenement fronts, along the wall
  const sheds: Spot[] = [];
  BUILDINGS.forEach((b, i) => {
    if (
      b.neighborhood === "downtown" ||
      b.neighborhood === "beachside" ||
      b.neighborhood === "suburbia"
    )
      return;
    if (hash(i, 9) > 0.07 || b.height < 12) return;
    const bx = b.footprint.map(([x]) => x);
    const bz = b.footprint.map(([, z]) => z);
    const cx = (Math.min(...bx) + Math.max(...bx)) / 2;
    const z1 = Math.max(...bz);
    const z0 = Math.min(...bz);
    // on the south face if it is nearer an avenue (z0 side when cz > 0)
    const south = (z0 + z1) / 2 > 0;
    sheds.push({ x: cx, y: 0, z: south ? z0 - 2.2 : z1 + 2.2, yaw: 0 });
  });
  // dumpsters beside the sheds and at a few corners; standpipes and cellar
  // doors along the fronts of tenement blocks (fronts along x only, where the
  // facing frame is the world's)
  const dumpsters: Spot[] = sheds.map((s) => ({
    ...s,
    x: s.x + 3.2,
    z: s.z + (s.z > 0 ? 0.6 : -0.6),
    yaw: Math.PI / 2,
  }));
  xs.forEach((c, i) => {
    const [, nw] = c.corners;
    if (nw && pick(i, 5) < 0.12)
      dumpsters.push({
        ...nw,
        x: nw.x - 2.5,
        z: nw.z + 2.5,
        yaw: pick(i, 6) * Math.PI,
      });
  });
  const standpipes: Spot[] = [];
  const cellars: Spot[] = [];
  BUILDINGS.forEach((b, i) => {
    if (
      b.neighborhood === "beachside" ||
      b.neighborhood === "suburbia" ||
      b.neighborhood === "fairground"
    )
      return;
    const { front: f, yaw } = facingOf(b);
    if (yaw !== 0 || f.w < 12) return;
    const out = f.out1;
    if (hash(i, 11) < 0.35)
      standpipes.push({
        x: f.cx + f.w * 0.3,
        y: 0,
        z: f.faceZ + out * 0.55,
        yaw: out > 0 ? 0 : Math.PI,
      });
    if (hash(i, 12) < 0.25)
      cellars.push({
        x: f.cx - f.w * 0.25,
        y: 0,
        z: f.faceZ + out * 1.4,
        yaw: 0,
        flat: true,
      });
  });
  // a few delivery trucks at the curb, along the lights' roads
  const lights = lightSpots();
  const curbside = (l: Spot): Spot => ({
    x: l.x + Math.cos(l.yaw) * -2.6,
    y: 0,
    z: l.z - Math.sin(l.yaw) * -2.6,
    yaw: l.yaw + Math.PI / 2,
  });
  const trucks: Spot[] = lights.filter((_, i) => i % 23 === 7).map(curbside);
  const foodTrucks: Spot[] = lights
    .filter((_, i) => i % 37 === 11)
    .map(curbside);
  // corner furniture at a share of crossings: mailboxes, kiosks, bike docks
  // and racks, fire alarm boxes, e-bikes, pigeons; steam stacks in the road
  const mailboxes: Spot[] = [];
  const halal: Spot[] = [];
  const papers: Spot[] = [];
  const tables: Spot[] = [];
  const kiosks: Spot[] = [];
  const docks: Spot[] = [];
  const racks: Spot[] = [];
  const alarms: Spot[] = [];
  const ebikes: Spot[] = [];
  const pigeons: Spot[] = [];
  const stacks: Spot[] = [];
  xs.forEach((c, i) => {
    const [ne, nw, sw, se] = c.corners;
    if (!ne || !nw || !sw || !se) return;
    if (pick(i, 70) < 0.18) halal.push({ ...nw, x: nw.x - 3.5, z: nw.z - 1.2 });
    if (pick(i, 71) < 0.3)
      papers.push({ ...sw, x: sw.x - 3, z: sw.z + 0.5, yaw: Math.PI });
    if (pick(i, 72) < 0.14)
      tables.push({ ...se, x: se.x + 1.5, z: se.z + 4.5, yaw: Math.PI * 0.5 });
    if (pick(i, 22) < 0.3)
      mailboxes.push({ ...se, x: se.x + 1.0, z: se.z + 0.6 });
    if (pick(i, 23) < 0.2) kiosks.push({ ...ne, x: ne.x + 4, yaw: 0 });
    if (pick(i, 24) < 0.12)
      docks.push({ ...sw, x: sw.x - 6, z: sw.z + 0.3, yaw: 0 });
    if (pick(i, 25) < 0.4)
      racks.push({ ...nw, x: nw.x - 4, z: nw.z - 0.5, yaw: 0 });
    if (pick(i, 29) < 0.2) alarms.push({ ...ne, x: ne.x + 2.5, z: ne.z - 2.5 });
    if (pick(i, 27) < 0.35)
      ebikes.push({
        ...se,
        x: se.x + 0.5,
        z: se.z + 3.5,
        yaw: pick(i, 30) * 6.3,
      });
    if (pick(i, 28) < 0.5) {
      const n = 3 + Math.floor(pick(i, 31) * 3);
      for (let k = 0; k < n; k++)
        pigeons.push({
          x: ne.x + 1.5 + pick(i, 40 + k) * 3,
          y: 0,
          z: ne.z - 1 - pick(i, 50 + k) * 3,
          yaw: pick(i, 60 + k) * 6.3,
        });
    }
    if (pick(i, 20) < 0.1)
      stacks.push({ x: c.x + 5.5, y: -0.14, z: c.z + 16, yaw: 0 });
  });
  // garbage bags at the curb in front of tenement blocks, pigeons at them
  const bags: Spot[] = [];
  BUILDINGS.forEach((b, i) => {
    if (
      b.neighborhood === "beachside" ||
      b.neighborhood === "suburbia" ||
      b.neighborhood === "fairground" ||
      b.neighborhood === "downtown"
    )
      return;
    const { front: f, yaw } = facingOf(b);
    if (yaw !== 0 || f.w < 10 || hash(i, 21) > 0.4) return;
    const x = f.cx - f.w * 0.4;
    const z = f.faceZ + f.out1 * 3.2;
    bags.push({ x, y: 0, z, yaw: hash(i, 32) * 6.3 });
    pigeons.push({ x: x + 1.2, y: 0, z: z - 0.8, yaw: hash(i, 33) * 6.3 });
  });
  // construction clutter with each sidewalk shed
  const drums: Spot[] = [];
  const barriers: Spot[] = [];
  for (const s of sheds) {
    const out = s.z > 0 ? 1 : -1;
    drums.push(
      { ...s, x: s.x - 4.5, z: s.z + out * 1.6 },
      { ...s, x: s.x + 5.2, z: s.z + out * 1.9 },
    );
    barriers.push({ ...s, x: s.x - 6.5, z: s.z + out * 2.4, yaw: 0 });
  }
  // fruit stands along a share of shop fronts (fronts along x)
  const fruit: Spot[] = [];
  BUILDINGS.forEach((b, i) => {
    if (
      !b.door ||
      b.neighborhood === "suburbia" ||
      b.neighborhood === "fairground"
    )
      return;
    const { front: f, yaw } = facingOf(b);
    if (yaw !== 0 || f.w < 14 || hash(i, 35) > 0.07) return;
    fruit.push({
      x: f.cx + f.w * 0.3,
      y: 0,
      z: f.faceZ + f.out1 * 1.3,
      yaw: f.out1 > 0 ? 0 : Math.PI,
    });
  });
  // a bus stop sign beside every shelter
  const stopSigns: Spot[] = shelters.map((s) => ({ ...s, x: s.x + 3.2 }));
  const roofs = roofSpots();
  const doors = doorSpots();
  // suburbia: a mailbox at the curb and a driveway hoop at a share of houses
  const postBoxes: Spot[] = [];
  const hoops: Spot[] = [];
  BUILDINGS.forEach((b, i) => {
    if (b.neighborhood !== "suburbia") return;
    const { front: f, yaw } = facingOf(b);
    if (yaw !== 0) return;
    const out = f.out1;
    postBoxes.push({
      x: f.cx + f.w * 0.35,
      y: 0,
      z: f.faceZ + out * 4.5,
      yaw: out > 0 ? Math.PI : 0,
    });
    if (hash(i, 34) < 0.3)
      hoops.push({
        x: f.cx - f.w * 0.45,
        y: 0,
        z: f.faceZ + out * 2.5,
        yaw: out > 0 ? Math.PI : 0,
      });
  });
  // the beach: the kit's lifeguard stands and umbrellas (boardwalk.ts) are
  // hidden in CityFurniture and drawn here from the same spots
  const beach = (kinds: string[]): Spot[] =>
    FURNITURE.filter((s) => kinds.includes(s.kind)).map((s) => ({
      x: s.x,
      y: (s.y ?? 0.14) - 0.14,
      z: s.z,
      yaw: s.yaw,
    }));
  // Beachside's Meshy conch showers by the beach accesses and shell seats
  // beside the deck benches (game/city/beachsideDecor.ts); spots are drawn
  // within BEACH_RANGE only (the deck runs 860 m, and each model is 7k triangles)
  const onDeck = (s: { x: number; z: number; yaw: number }): Spot => ({
    ...s,
    y: 0,
  });
  return [
    {
      file: "beachside-conch-shower",
      dir: `/models/${meshyDir("beachside-conch-shower")}`,
      height: SHOWER_MODEL.height,
      spots: SHOWERS.map(onDeck),
      range: BEACH_RANGE,
      footings: SHOWER_BLOCKERS,
    },
    {
      file: "beachside-shell-seat",
      dir: `/models/${meshyDir("beachside-shell-seat")}`,
      height: SEAT_MODEL.height,
      spots: SEATS.map(onDeck),
      range: BEACH_RANGE,
      footings: SEAT_BLOCKERS,
    },
    { file: "steam-stack", height: 6, spots: stacks },
    {
      file: "trash-bags",
      height: 1.1,
      spots: bags,
      tint: { color: "#2a2a2c", roughness: 0.35 },
    },
    { file: "usps-mailbox", height: 1.3, spots: mailboxes },
    { file: "wifi-kiosk", height: 2.9, spots: kiosks },
    { file: "bike-dock", height: 1.1, spots: docks },
    { file: "traffic-drum", height: 1.1, spots: drums },
    { file: "jersey-barrier", height: 0.8, spots: barriers },
    { file: "bike-rack", height: 0.85, spots: racks },
    { file: "fire-alarm-box", height: 1.6, spots: alarms },
    { file: "delivery-ebike", height: 1.15, spots: ebikes },
    { file: "pigeon", height: 0.3, spots: pigeons },
    { file: "post-mailbox", height: 1.2, spots: postBoxes },
    { file: "basketball-hoop", height: 3.3, spots: hoops },
    { file: "food-truck", height: 3.2, spots: foodTrucks },
    { file: "lifeguard-stand", height: 3.0, spots: beach(["lifeguard"]) },
    {
      file: "beach-umbrella",
      height: 2.2,
      spots: beach(["umbrella-red", "umbrella-blue"]),
    },
    { file: "cobra-light", height: 9, spots: lights },
    { file: "dumpster", height: 1.35, spots: dumpsters },
    { file: "standpipe", height: 0.95, spots: standpipes },
    { file: "cellar-doors", height: 1.8, spots: cellars },
    { file: "box-truck", height: 3.4, spots: trucks },
    { file: "mast-signal", height: 6, spots: signals },
    { file: "litter-basket", height: 1.05, spots: baskets },
    { file: "newsstand", height: 2.6, spots: newsstands },
    { file: "hotdog-cart", height: 2.3, spots: carts },
    { file: "bus-shelter", height: 2.7, spots: shelters },
    { file: "sidewalk-shed", height: 4.2, spots: sheds },
    {
      file: "water-tank",
      height: 7.5,
      spots: waterTowerSpots(),
    },
    { file: "halal-cart", height: 2.4, spots: halal },
    { file: "fruit-stand", height: 2.3, spots: fruit },
    { file: "newspaper-boxes", height: 1.2, spots: papers },
    { file: "vendor-table", height: 2.2, spots: tables },
    { file: "bus-stop-sign", height: 3.2, spots: stopSigns },
    { file: "rooftop-hvac", height: 1.8, spots: roofs.hvac },
    {
      file: "satellite-dishes",
      height: 1.6,
      spots: roofs.dishes,
    },
    { file: "window-ac", height: 0.42, spots: [], live: "ac" },
    { file: "fire-escape", height: 3.6, spots: [], live: "escape", lift: -2.6 },
    // art/city/trim_kit.py's cornice module (Blender, not Meshy): its base
    // is the spot, which already sits at the cornice's foot
    {
      file: "cornice",
      height: 1.0,
      spots: corniceSpots(),
      lift: -0.14,
      range: 180,
      highOnly: true,
      tint: { color: "#c9bfae", roughness: 0.85 },
    },
    // the side streets' utility poles (poles.ts; Wires.tsx hangs the lines)
    {
      file: "utility-pole",
      height: 11,
      spots: POLES.map((p) => ({ ...p, y: 0 })),
      lift: -0.14,
      highOnly: true,
    },
    // its doors, in their own paint and brass
    {
      file: "door-entry",
      height: 2.4,
      spots: doors.entry,
      lift: -0.14,
      range: 180,
      highOnly: true,
    },
    {
      file: "door-stoop",
      height: 2.9,
      spots: doors.stoop,
      lift: -0.14,
      range: 180,
      highOnly: true,
    },
  ];
}

const PROPS = props();

function Prop({ prop, player }: { prop: Prop; player: Player }) {
  const scene = useThree((s) => s.scene);
  const gltf = useGLTF(`${prop.dir ?? DIR}/${prop.file}.glb`);
  const live = facadeProps.use();
  const source: readonly Spot[] = prop.live ? live[prop.live] : prop.spots;
  // a ranged prop keeps the spots around the player, picked again once she
  // has walked a quarter of the range (the filter allocates only then); on
  // the low tier every prop is ranged, the live ones included
  const [near, setNear] = useState<readonly Spot[]>([]);
  const pickedAt = useRef(new THREE.Vector3(Infinity, 0, Infinity));
  const detail = useDetail();
  const range =
    detail === "low"
      ? Math.min(prop.range ?? LOW_RANGE, LOW_RANGE)
      : prop.range;
  // new spots (a chunk's windows just built) pick again on the next frame
  useEffect(() => {
    pickedAt.current.set(Infinity, 0, Infinity);
  }, [source]);
  useFrame(() => {
    if (!range) return;
    const p = player.pos;
    if (p.distanceTo(pickedAt.current) < range / 4) return;
    pickedAt.current.copy(p);
    const r2 = range * range;
    setNear(source.filter((s) => (s.x - p.x) ** 2 + (s.z - p.z) ** 2 < r2));
  });
  const spots: readonly Spot[] = range ? near : source;
  const capacity = prop.live
    ? LIVE_CAPACITY
    : range
      ? Math.min(RANGE_CAPACITY, Math.max(1, source.length))
      : Math.max(1, source.length);
  const meshes = useMemo(() => {
    // normalize: real height, base on the ground, centered on its footprint
    const box = new THREE.Box3().setFromObject(gltf.scene);
    const size = new THREE.Vector3();
    box.getSize(size);
    const k = prop.height / Math.max(1e-3, size.y);
    const cx = (box.min.x + box.max.x) / 2;
    const cz = (box.min.z + box.max.z) / 2;
    const parts = partsOf(gltf.scene, null, capacity);
    const norm = new THREE.Matrix4()
      .makeScale(k, k, k)
      .multiply(new THREE.Matrix4().makeTranslation(-cx, -box.min.y, -cz));
    for (const part of parts) {
      part.userData.norm = norm;
      part.castShadow = true;
      part.receiveShadow = true;
      part.name = `meshy ${prop.file}`;
      const mat: unknown = part.material;
      if (mat instanceof THREE.MeshStandardMaterial) {
        mat.envMapIntensity = 0.6;
        if (prop.tint) {
          mat.color.set(prop.tint.color);
          mat.roughness = prop.tint.roughness;
        }
      }
    }
    return parts;
  }, [gltf, prop, capacity]);
  useEffect(() => {
    const m = new THREE.Matrix4();
    const flat = new THREE.Matrix4().makeRotationX(-Math.PI / 2);
    const n = Math.min(spots.length, capacity);
    for (let i = 0; i < n; i++) {
      const s = spots[i];
      if (!s) continue;
      m.makeRotationY(s.yaw);
      m.setPosition(
        s.x,
        s.y + 0.14 + (s.flat ? 0.04 : 0) + (prop.lift ?? 0),
        s.z,
      );
      if (s.flat) m.multiply(flat);
      for (const part of meshes) {
        const norm: unknown = part.userData.norm;
        if (norm instanceof THREE.Matrix4)
          part.setMatrixAt(i, m.clone().multiply(norm));
      }
    }
    for (const part of meshes) {
      part.count = n;
      part.instanceMatrix.needsUpdate = true;
    }
  }, [meshes, spots, prop, capacity]);
  useEffect(() => {
    for (const mesh of meshes) scene.add(mesh);
    return () => {
      for (const mesh of meshes) {
        scene.remove(mesh);
        mesh.dispose();
      }
    };
  }, [meshes, scene]);
  return null;
}

export function MeshyStreet({ player }: { player: Player }) {
  const detail = useDetail();
  return (
    <>
      {PROPS.filter((p) => !p.highOnly || detail === "high").map((p) =>
        p.footings ? (
          <AssetSlot key={p.file} fallback={<Footings polygons={p.footings} />}>
            <Prop prop={p} player={player} />
          </AssetSlot>
        ) : (
          <Prop key={p.file} prop={p} player={player} />
        ),
      )}
    </>
  );
}

for (const p of PROPS) useGLTF.preload(`${p.dir ?? DIR}/${p.file}.glb`);
