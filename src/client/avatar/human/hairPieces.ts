// Hair pieces (the crown, hairBack and hairSide jewelry slots): where they sit
// on a hairstyle and their geometry there. Each hairstyle's anchors (computed by
// scripts/appearance/hairAnchors.ts into public/models/doll/hair-anchors.json) give the hair's outer
// surface along an arc over the head, at the back, above each ear and where a
// ponytail leaves the head. Rigid pieces come from hair-pieces.glb (art/doll/
// blender/hair_pieces.py), each set in a frame at its anchor (+Z out of the
// hair, +Y up the head); headbands are drawn along the arc here. Geometry is
// built in the doll's model space, for WornJewelry to skin to the head (or
// pony) bone and merge with her other jewelry.
import * as THREE from "three";
import type { JewelryPiece } from "../../../game/avatar/jewelry.ts";
import { isMesh } from "../../world/guards.ts";
import { partTint } from "./jewelryParts.ts";

/** One hairstyle's anchors, in model space (meters, Y up, facing +Z). */
export type HairAnchors = {
  /** 11 points over the head from ear to ear (the headband's path). */
  arc: number[][];
  /** The hair's surface at the back of the head. */
  back: number[];
  /** The two points above the ears, her right then left. */
  side: number[][];
  /** Where a ponytail leaves the head: the tie's point, the direction it hangs, and its radius (meters). */
  pony?: { at: number[]; axis: number[]; radius: number } | undefined;
};

/** hair-anchors.json: each body's head middle and every hairstyle's anchors
 * (keyed by hair file, "bald" and "bald-m" for the scalp). */
export type HairAnchorFile = {
  center: Record<string, number[]>;
  sets: Record<string, HairAnchors>;
};

/** A 3-number array of finite numbers. */
const isPoint = (v: unknown): v is number[] =>
  Array.isArray(v) &&
  v.length === 3 &&
  v.every((x) => typeof x === "number" && Number.isFinite(x));

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

/** Validates one hairstyle's anchors: 11 arc points, a back point, two side
 * points, and an optional pony with a real axis and a radius under 0.2 m. */
function isAnchors(v: unknown): v is HairAnchors {
  if (!isRecord(v)) return false;
  const { arc, back, side, pony } = v;
  if (!Array.isArray(arc) || arc.length !== 11 || !arc.every(isPoint))
    return false;
  if (!isPoint(back)) return false;
  if (!Array.isArray(side) || side.length !== 2 || !side.every(isPoint))
    return false;
  if (pony === undefined) return true;
  return (
    isRecord(pony) &&
    isPoint(pony.at) &&
    isPoint(pony.axis) &&
    // a direction: a zero axis would collapse the scrunchie's frame
    Math.hypot(...pony.axis) > 0.5 &&
    typeof pony.radius === "number" &&
    pony.radius > 0 &&
    pony.radius < 0.2
  );
}

/** Whether fetched data is a well-formed anchor file. */
export function isHairAnchorFile(v: unknown): v is HairAnchorFile {
  if (!isRecord(v) || !isRecord(v.center) || !isRecord(v.sets)) return false;
  return (
    Object.values(v.center).every(isPoint) &&
    Object.values(v.sets).every(isAnchors)
  );
}

/** The head coverings: nothing goes on them (the hair pieces hide). */
const COVERINGS = new Set(["hijab", "head-wrap", "turban"]);

/**
 * Which anchors a doll's hair pieces use: her hair model's (from its URL),
 * her scalp's when she's bald, or none under a hat or a head covering.
 * `hairUrl` is her hair file's URL (null when none), `suffix` the body suffix
 * ("" or "-m") for the bald scalp, `hat` whether a hat is worn.
 */
export function hairAnchorKey(
  hairStyle: string,
  hairUrl: string | null,
  suffix: string,
  hat: boolean,
): string | null {
  if (hat || COVERINGS.has(hairStyle)) return null;
  if (hairUrl) {
    const m = /\/hair-([a-z0-9-]+)\.glb$/.exec(hairUrl);
    return m?.[1] ?? null;
  }
  return hairStyle === "bald" ? `bald${suffix}` : null;
}

/** A piece's geometry (model space), its material bucket `role` ("metal",
 * "fabric", "pearl"... see `jewelryParts.ts` `partTint`), and which bone carries it. */
export type HairPart = {
  geometry: THREE.BufferGeometry;
  role: string;
  bone: "head" | "pony";
};

/** A vector from a number array. */
const v3 = (p: readonly number[]) =>
  new THREE.Vector3(p[0] ?? 0, p[1] ?? 0, p[2] ?? 0);

/** A frame whose z is `out` and whose y leans towards `up`. */
function frame(at: THREE.Vector3, out: THREE.Vector3, up: THREE.Vector3) {
  const z = out.clone().normalize();
  const x = new THREE.Vector3().crossVectors(up, z).normalize();
  const y = new THREE.Vector3().crossVectors(z, x);
  return new THREE.Matrix4().makeBasis(x, y, z).setPosition(at);
}

/** A float copy of a geometry's positions and normals, moved by `m`
 * (library meshes are quantized; moving them in place would clip). */
function placed(
  src: THREE.BufferGeometry,
  m: THREE.Matrix4,
): THREE.BufferGeometry {
  const pos = src.getAttribute("position");
  const nrm = src.getAttribute("normal");
  const p = new Float32Array(pos.count * 3);
  const n = new Float32Array(pos.count * 3);
  const normal = new THREE.Matrix3().getNormalMatrix(m);
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i)
      .applyMatrix4(m)
      .toArray(p, i * 3);
    if (nrm)
      v.fromBufferAttribute(nrm, i)
        .applyMatrix3(normal)
        .normalize()
        .toArray(n, i * 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(p, 3));
  g.setAttribute("normal", new THREE.BufferAttribute(n, 3));
  if (src.index) g.setIndex(Array.from(src.index.array));
  if (!nrm) g.computeVertexNormals();
  return g;
}

/** The library's meshes by piece name, each with its material role and its node transform. */
export type HairLibrary = Map<
  string,
  { geometry: THREE.BufferGeometry; role: string; matrix: THREE.Matrix4 }[]
>;

/** hair-pieces.glb's meshes, gathered by node name. */
export function readLibrary(scene: THREE.Object3D): HairLibrary {
  scene.updateMatrixWorld(true);
  const out: HairLibrary = new Map();
  scene.traverse((o) => {
    if (!isMesh(o) || Array.isArray(o.material)) return;
    // a piece with several materials loads as meshes named <piece>_<n>
    const name = o.name.replace(/_\d+$/, "");
    const material: unknown = o.material;
    const role = material instanceof THREE.Material ? material.name : "metal";
    const list = out.get(name) ?? [];
    list.push({ geometry: o.geometry, role, matrix: o.matrixWorld.clone() });
    out.set(name, list);
  });
  return out;
}

/** A library shape (by node name) set at a frame `at` and scaled; nothing for an unknown name. */
function shape(
  lib: HairLibrary,
  name: string,
  at: THREE.Matrix4,
  bone: "head" | "pony" = "head",
  scale = new THREE.Vector3(1, 1, 1),
): HairPart[] {
  return (lib.get(name) ?? []).map(({ geometry, role, matrix }) => ({
    geometry: placed(
      geometry,
      at
        .clone()
        .multiply(new THREE.Matrix4().makeScale(scale.x, scale.y, scale.z))
        .multiply(matrix),
    ),
    role,
    bone,
  }));
}

/**
 * The arc's points as a headband lies on them: each one's distance from the
 * head's middle is the median of it and its neighbors (so a parting or a
 * stray curl doesn't dent or kink the band), and no more than a little past
 * the arc's typical one, so where hair puffs out by the ears the band's ends
 * tuck under it as a real one does.
 */
function arcPoints(a: HairAnchors, center: THREE.Vector3): THREE.Vector3[] {
  const pts = a.arc.map(v3);
  const r = pts.map((p) => p.distanceTo(center));
  const median = (xs: number[]) =>
    [...xs].sort((x, y) => x - y)[Math.floor(xs.length / 2)] ?? 0;
  const most = median(r) + 0.012;
  return pts.map((p, i) => {
    const near = r.slice(Math.max(0, i - 1), i + 2);
    const out = p.clone().sub(center).normalize();
    return center.clone().addScaledVector(out, Math.min(median(near), most));
  });
}

/** The arc over the head, `lift` meters out of the hair, smoothed. */
function arcCurve(a: HairAnchors, center: THREE.Vector3, lift: number) {
  const pts = arcPoints(a, center).map((q) =>
    q.addScaledVector(q.clone().sub(center).normalize(), lift),
  );
  return new THREE.CatmullRomCurve3(pts, false, "centripetal");
}

/** A tube along the arc (a thin headband, or a padded one). */
function tubeAlong(
  curve: THREE.Curve<THREE.Vector3>,
  r: number,
  role: string,
): HairPart {
  return {
    geometry: new THREE.TubeGeometry(curve, 48, r, 10, false),
    role,
    bone: "head",
  };
}

/** A flat band along the arc, `width` across the head (front to back). */
function bandAlong(
  curve: THREE.Curve<THREE.Vector3>,
  center: THREE.Vector3,
  width: number,
  thick: number,
  role: string,
): HairPart {
  const n = 48;
  const pos: number[] = [];
  const index: number[] = [];
  const corners = [
    [-0.5, 0.5],
    [0.5, 0.5],
    [0.5, -0.5],
    [-0.5, -0.5],
  ];
  for (let i = 0; i <= n; i++) {
    const p = curve.getPoint(i / n);
    const t = curve.getTangent(i / n);
    const out = p.clone().sub(center).normalize();
    const across = new THREE.Vector3().crossVectors(t, out).normalize();
    for (const [w, h] of corners)
      pos.push(
        ...p
          .clone()
          .addScaledVector(across, (w ?? 0) * width)
          .addScaledVector(out, (h ?? 0) * thick)
          .toArray(),
      );
  }
  for (let i = 0; i < n; i++)
    for (let c = 0; c < 4; c++) {
      const a = i * 4 + c;
      const b = i * 4 + ((c + 1) % 4);
      // wound so each face looks out of the band
      index.push(a, b, a + 4, b, b + 4, a + 4);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return { geometry: g, role, bone: "head" };
}

/** Beads along a curve, `r` in radius, touching. */
function beadsAlong(
  curve: THREE.Curve<THREE.Vector3>,
  r: number,
  role: string,
): HairPart[] {
  const count = Math.max(2, Math.floor(curve.getLength() / (r * 2.1)));
  const bead = new THREE.SphereGeometry(r, 10, 7);
  return Array.from({ length: count + 1 }, (_, i) => ({
    geometry: bead
      .clone()
      .applyMatrix4(
        new THREE.Matrix4().setPosition(curve.getPointAt(i / count)),
      ),
    role,
    bone: "head" as const,
  }));
}

/** Rope: three strands twisted along a curve. */
function ropeAlong(
  curve: THREE.Curve<THREE.Vector3>,
  center: THREE.Vector3,
  offset: number,
  r: number,
  role: string,
): HairPart[] {
  const n = 64;
  return [0, 1, 2].map((k) => {
    const pts = Array.from({ length: n + 1 }, (_, i) => {
      const p = curve.getPointAt(i / n);
      const t = curve.getTangentAt(i / n);
      const out = p.clone().sub(center).normalize();
      const across = new THREE.Vector3().crossVectors(t, out).normalize();
      const a = (k * 2 * Math.PI) / 3 + i * 0.7;
      return p
        .clone()
        .addScaledVector(out, Math.cos(a) * offset)
        .addScaledVector(across, Math.sin(a) * offset);
    });
    return tubeAlong(new THREE.CatmullRomCurve3(pts), r, role);
  });
}

// World axes: up the head, and out of the face (+Z).
const UP = new THREE.Vector3(0, 1, 0);
const FORWARD = new THREE.Vector3(0, 0, 1);

/** The frame at an arc point: z out of the hair, y forward (along the head
 * towards the face), for shapes that lie on the headband. */
function arcFrame(a: HairAnchors, center: THREE.Vector3, i: number, lift = 0) {
  const p = arcPoints(a, center)[i] ?? v3(a.back);
  const out = p.clone().sub(center).normalize();
  return frame(p.addScaledVector(out, lift), out, FORWARD);
}

/**
 * A piece's parts on one hairstyle (`a` its anchors, `centerAt` the head's
 * middle, `lib` the shape library). Pairs (barrettes, bobby pins) go on both
 * sides; other side pieces sit on her left (side anchor 1). Returns nothing
 * for an unknown piece.
 */
export function hairPieceParts(
  piece: JewelryPiece,
  a: HairAnchors,
  centerAt: readonly number[],
  lib: HairLibrary,
): HairPart[] {
  const center = v3(centerAt);
  const backAt = v3(a.back);
  const backOut = backAt.clone().sub(center).normalize();
  const back = frame(backAt, backOut, UP);
  const sideAt = (i: number) => v3(a.side[i] ?? a.back);
  const side = (i: number, tilt: number) => {
    const at = sideAt(i);
    const m = frame(at, at.clone().sub(center).normalize(), UP);
    return m.multiply(new THREE.Matrix4().makeRotationZ(tilt));
  };
  switch (piece) {
    case "thin-headband":
      return [tubeAlong(arcCurve(a, center, 0.0018), 0.0016, "metal")];
    case "wide-headband":
      return [
        bandAlong(arcCurve(a, center, 0.0025), center, 0.026, 0.004, "fabric"),
      ];
    case "padded-headband":
      return [tubeAlong(arcCurve(a, center, 0.005), 0.0085, "fabric")];
    case "knot-headband":
      return [
        tubeAlong(arcCurve(a, center, 0.004), 0.0065, "fabric"),
        ...shape(lib, "knot", arcFrame(a, center, 5, 0.005)),
      ];
    case "pearl-headband":
      return [
        tubeAlong(arcCurve(a, center, 0.0012), 0.001, "metal"),
        ...beadsAlong(arcCurve(a, center, 0.0042), 0.0038, "pearl"),
      ];
    case "tiara": {
      const top = v3(a.arc[5] ?? a.back);
      const out = top.clone().sub(center).normalize();
      // the crest stands out of the hair and faces forward
      const crest = new THREE.Matrix4()
        .makeBasis(
          new THREE.Vector3(1, 0, 0),
          out,
          new THREE.Vector3(1, 0, 0).cross(out).normalize(),
        )
        .setPosition(top.addScaledVector(out, 0.002));
      return [
        tubeAlong(arcCurve(a, center, 0.0015), 0.0014, "metal"),
        ...shape(lib, "tiara-front", crest),
      ];
    }
    case "flower-crown":
      return [
        tubeAlong(arcCurve(a, center, 0.002), 0.0018, "metal"),
        ...[1, 2, 3, 4, 5, 6, 7, 8, 9].flatMap((i) =>
          shape(lib, "flower", arcFrame(a, center, i, 0.003)),
        ),
      ];
    case "braid-headband":
      return ropeAlong(
        arcCurve(a, center, 0.006),
        center,
        0.003,
        0.0034,
        "fabric",
      );
    case "scrunchie": {
      if (!a.pony) return shape(lib, "scrunchie", back);
      const axis = v3(a.pony.axis).normalize();
      const at = frame(v3(a.pony.at), axis, UP);
      const s = (a.pony.radius + 0.005) / 0.022;
      return shape(lib, "scrunchie", at, "pony", new THREE.Vector3(s, s, 1));
    }
    case "claw-clip":
    case "big-claw":
    case "big-bow":
    case "small-bow":
    case "back-barrette":
    case "scarf-bow":
    case "hair-sticks":
      return shape(lib, piece, back);
    case "barrette-pair":
      return [
        ...shape(lib, piece, side(0, -0.45)),
        ...shape(lib, piece, side(1, 0.45)),
      ];
    case "bobby-pins":
      return [
        ...shape(lib, piece, side(0, 0)),
        ...shape(lib, piece, side(1, 0)),
      ];
    case "butterfly-clips":
    case "flower-clip":
    case "star-clips":
    case "pearl-pins":
    case "snap-clips":
    case "rhinestone-slide":
      return shape(lib, piece, side(1, 0.35));
    default:
      return [];
  }
}

/** The hair pieces' shapes and every hairstyle's anchors. */
export type HairKit = { lib: HairLibrary; anchors: HairAnchorFile };

/** What the hair pieces are built from: the worn pieces, the hairstyle's
 * anchors key, the doll's model suffix, the shapes and anchors, and the
 * bones' rest inverses. */
export type HairBuild = {
  worn: readonly { piece: JewelryPiece; metal: string; stone: string }[];
  key: string;
  suffix: string;
  kit: HairKit;
  restInverse: Map<string, THREE.Matrix4>;
};

// The bones the pieces ride: the head, or the ponytail bone when the doll has one.
const HEAD = "mixamorigHead";
const PONY = "pony";

/** Each worn hair piece's parts as meshes skinned wholly to the head (or
 * pony) bone, tinted for their bucket. Empty when the anchors or head middle
 * for `key` and `suffix` are unknown. Each mesh owns its geometry (`userData.ownGeometry`). */
export function hairMeshes(
  { worn, key, suffix, kit, restInverse }: HairBuild,
  bones: Map<string, THREE.Bone>,
) {
  const anchors = kit.anchors.sets[key];
  const center = kit.anchors.center[suffix];
  if (!anchors || !center) return [];
  return worn.flatMap(({ piece, metal, stone }) =>
    hairPieceParts(piece, anchors, center, kit.lib).flatMap((part) => {
      const tint = partTint(part.role, metal, stone);
      const name = part.bone === "pony" && bones.has(PONY) ? PONY : HEAD;
      const bone = bones.get(name);
      const inverse = restInverse.get(name);
      if (!tint || !bone || !inverse) return [];
      const g = part.geometry;
      const count = g.getAttribute("position").count;
      g.setAttribute(
        "skinIndex",
        new THREE.Uint16BufferAttribute(new Uint16Array(count * 4), 4),
      );
      const weights = new Float32Array(count * 4);
      for (let i = 0; i < count; i++) weights[i * 4] = 1;
      g.setAttribute("skinWeight", new THREE.BufferAttribute(weights, 4));
      const mesh = new THREE.SkinnedMesh(g);
      // built for this doll: disposed with her jewelry if it isn't merged
      mesh.userData.ownGeometry = true;
      mesh.bind(
        new THREE.Skeleton([bone], [inverse.clone()]),
        new THREE.Matrix4(),
      );
      return [{ mesh, color: tint.color, bucket: tint.bucket }];
    }),
  );
}
