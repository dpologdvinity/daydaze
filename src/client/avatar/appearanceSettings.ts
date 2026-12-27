// Validated, serializable character-art overrides shared by the lab and renderer.
import {
  BODY_TRAITS,
  DEFAULT_BODY,
  cleanBody,
  clampTrait,
  type BodyShape,
} from "../../game/avatar/body.ts";
import { decodeFace } from "../../game/avatar/look.ts";

/** How a mesh is split into pieces: its disconnected islands, or body regions. */
export type SplitMode = "islands" | "regions";

export const SPLIT_MODES: readonly { id: SplitMode; label: string }[] = [
  { id: "islands", label: "Loose pieces" },
  { id: "regions", label: "Body regions" },
];

/** Whether a value is one of SPLIT_MODES' ids. */
export const isSplitMode = (value: unknown): value is SplitMode =>
  SPLIT_MODES.some((m) => m.id === value);

export type Triple = [number, number, number];
export type PartEdit = {
  position: Triple;
  rotation: Triple;
  scale: Triple;
  visible: boolean;
  color: string | null;
  opacity: number | null;
  roughness: number | null;
  metalness: number | null;
  alphaTest: number | null;
  doubleSided: boolean | null;
  wireframe: boolean | null;
};
export type AppearanceSettings = {
  version: 1;
  parts: Record<string, PartEdit>;
  bones: Record<string, Triple>;
  /** Meshes split into pieces, by the mesh's edit key (meshEditKey): each piece
   * is then a mesh of its own to move and resize (splitGeometry.ts). */
  splits?: Record<string, SplitMode>;
  defaults?: Partial<
    Record<"feminine" | "masculine", { body: BodyShape; face: string }>
  >;
};
export const EMPTY_APPEARANCE: AppearanceSettings = {
  version: 1,
  parts: {},
  bones: {},
};

/** A neutral edit preserves the asset's materials and fitting. */
export function defaultPartEdit(): PartEdit {
  return {
    position: [0, 0, 0],
    rotation: [0, 0, 0],
    scale: [1, 1, 1],
    visible: true,
    color: null,
    opacity: null,
    roughness: null,
    metalness: null,
    alphaTest: null,
    doubleSided: null,
    wireframe: null,
  };
}

/** Own-property reads only; imported JSON must not supply prototype keys. */
export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
const finite = (v: unknown, min: number, max: number): v is number =>
  typeof v === "number" && Number.isFinite(v) && v >= min && v <= max;
export function isTriple(v: unknown, min: number, max: number): v is Triple {
  return (
    Array.isArray(v) && v.length === 3 && v.every((n) => finite(n, min, max))
  );
}
const safeKey = (key: string) =>
  key.length > 0 &&
  key.length <= 2048 &&
  !["__proto__", "constructor", "prototype"].includes(key);

function isPartEdit(value: unknown): value is PartEdit {
  if (!isRecord(value)) return false;
  return (
    isTriple(value.position, -10, 10) &&
    isTriple(value.rotation, -360, 360) &&
    isTriple(value.scale, 0.01, 20) &&
    typeof value.visible === "boolean" &&
    (typeof value.wireframe === "boolean" || value.wireframe === null) &&
    (value.color === null ||
      (typeof value.color === "string" &&
        /^#[\da-f]{6}$/i.test(value.color))) &&
    (value.doubleSided === null || typeof value.doubleSided === "boolean") &&
    [value.opacity, value.roughness, value.metalness, value.alphaTest].every(
      (n) => n === null || finite(n, 0, 1),
    )
  );
}
function cleanSplits(value: unknown): Record<string, SplitMode> | null {
  if (value === undefined) return {};
  if (!isRecord(value) || Object.keys(value).length > 64) return null;
  const splits: Record<string, SplitMode> = {};
  for (const [key, mode] of Object.entries(value)) {
    if (!safeKey(key) || !isSplitMode(mode)) return null;
    splits[key] = mode;
  }
  return splits;
}
function cleanDefaults(value: unknown): AppearanceSettings["defaults"] | null {
  if (value === undefined) return {};
  if (!isRecord(value)) return null;
  const defaults: NonNullable<AppearanceSettings["defaults"]> = {};
  for (const [build, baseline] of Object.entries(value)) {
    if (
      (build !== "feminine" && build !== "masculine") ||
      !isRecord(baseline) ||
      !isRecord(baseline.body) ||
      typeof baseline.face !== "string" ||
      !decodeFace(baseline.face)
    )
      return null;
    const sourceBody = baseline.body;
    const body = cleanBody(sourceBody);
    if (BODY_TRAITS.some((trait) => body[trait] !== sourceBody[trait]))
      return null;
    defaults[build] = { body, face: baseline.face };
  }
  return defaults;
}

/** Reject a bad document as a whole rather than silently losing someone's edits. */
export function cleanAppearance(value: unknown): AppearanceSettings | null {
  if (
    !isRecord(value) ||
    value.version !== 1 ||
    !isRecord(value.parts) ||
    !isRecord(value.bones)
  )
    return null;
  if (
    Object.keys(value.parts).length > 512 ||
    Object.keys(value.bones).length > 256
  )
    return null;
  const parts: Record<string, PartEdit> = {};
  for (const [key, part] of Object.entries(value.parts)) {
    if (!safeKey(key) || !isPartEdit(part)) return null;
    parts[key] = {
      position: [...part.position],
      rotation: [...part.rotation],
      scale: [...part.scale],
      visible: part.visible,
      color: part.color,
      opacity: part.opacity,
      roughness: part.roughness,
      metalness: part.metalness,
      alphaTest: part.alphaTest,
      doubleSided: part.doubleSided,
      wireframe: part.wireframe,
    };
  }
  const bones: Record<string, Triple> = {};
  for (const [key, scale] of Object.entries(value.bones)) {
    if (
      !/^(feminine|masculine)\/mixamorig[A-Za-z0-9]+$/.test(key) ||
      !isTriple(scale, 0.25, 3)
    )
      return null;
    bones[key] = [...scale];
  }
  const splits = cleanSplits(value.splits);
  if (!splits) return null;
  const defaults = cleanDefaults(value.defaults);
  if (!defaults) return null;
  return {
    version: 1,
    parts,
    bones,
    ...(Object.keys(splits).length ? { splits } : {}),
    ...(Object.keys(defaults).length ? { defaults } : {}),
  };
}

/** Art baselines shift the neutral shape while preserving player adjustments. */
export function bodyWithBaseline(
  body: BodyShape,
  baseline: BodyShape,
): BodyShape {
  const result = { ...body };
  for (const trait of BODY_TRAITS)
    result[trait] = clampTrait(
      body[trait] + baseline[trait] - DEFAULT_BODY[trait],
    );
  return result;
}

/** Parse source without trusting its syntax or shape (also used by the lab). */
export function parseAppearance(source: string): AppearanceSettings | null {
  try {
    const value: unknown = JSON.parse(source);
    return cleanAppearance(value);
  } catch {
    return null;
  }
}

/** Stable individual mesh keys survive reloads without leaking random scene UUIDs. */
export function meshEditKey(
  part: string,
  meshName: string,
  index: number,
): string {
  return `${part}/mesh:${index}:${meshName}`;
}
