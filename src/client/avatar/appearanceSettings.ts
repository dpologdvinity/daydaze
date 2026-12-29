// Validated, serializable character-art overrides shared by the lab and renderer.
// The saved document is `appearance.json` beside this file (written by the
// Character Lab, read by `human/HumanDoll.tsx`); `appearanceEdits.ts` applies
// it. Everything read from JSON (the file or a lab import) passes through
// `cleanAppearance`, which rejects the whole document if any part is invalid.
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

/** The split choices as the lab lists them. */
export const SPLIT_MODES: readonly { id: SplitMode; label: string }[] = [
  { id: "islands", label: "Loose pieces" },
  { id: "regions", label: "Body regions" },
];

/** Whether a value is one of SPLIT_MODES' ids. */
export const isSplitMode = (value: unknown): value is SplitMode =>
  SPLIT_MODES.some((m) => m.id === value);

/** Three numbers: x, y, z. */
export type Triple = [number, number, number];
/** One part's (or one mesh's) edit. A `null` material field means "leave the asset's own". */
export type PartEdit = {
  /** Meters, each axis within +-10. */
  position: Triple;
  /** Degrees, each axis within +-360. */
  rotation: Triple;
  /** Multipliers, each axis 0.01 to 20; 1 is unchanged. */
  scale: Triple;
  visible: boolean;
  /** "#rrggbb" or null. */
  color: string | null;
  /** The 0..1 material overrides. */
  opacity: number | null;
  roughness: number | null;
  metalness: number | null;
  alphaTest: number | null;
  doubleSided: boolean | null;
  wireframe: boolean | null;
};
/** The whole saved document. */
export type AppearanceSettings = {
  version: 1;
  /** Edits by part key (`"hair"`...) or by mesh key (`meshEditKey`). */
  parts: Record<string, PartEdit>;
  /** Per-bone scale by "feminine/mixamorigName" or "masculine/mixamorigName", each axis 0.25 to 3. */
  bones: Record<string, Triple>;
  /** Meshes split into pieces, by the mesh's edit key (meshEditKey): each piece
   * is then a mesh of its own to move and resize (splitGeometry.ts). */
  splits?: Record<string, SplitMode>;
  /** Art baselines per build: the neutral body shape and face the editor treats as default (see `bodyWithBaseline`). */
  defaults?: Partial<
    Record<"feminine" | "masculine", { body: BodyShape; face: string }>
  >;
};
/** The document with no edits. Shared: never mutate it. */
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

/** A plain object (not null, not an array). Callers read own properties only, and
 * `safeKey` bars prototype keys, so imported JSON cannot poison prototypes. */
export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
/** A finite number within [min, max]. */
const finite = (v: unknown, min: number, max: number): v is number =>
  typeof v === "number" && Number.isFinite(v) && v >= min && v <= max;
/** Three finite numbers, each within [min, max]. */
export function isTriple(v: unknown, min: number, max: number): v is Triple {
  return (
    Array.isArray(v) && v.length === 3 && v.every((n) => finite(n, min, max))
  );
}
/** A usable record key: 1 to 2048 characters and not a prototype key. */
const safeKey = (key: string) =>
  key.length > 0 &&
  key.length <= 2048 &&
  !["__proto__", "constructor", "prototype"].includes(key);

/** Whether `value` is a complete, in-range `PartEdit`. Note `alphaTest` and the
 * other material numbers are all limited to 0..1. */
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
/** Validates the optional `splits` map (at most 64 entries); `{}` when absent, null when invalid. */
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
/** Validates the optional `defaults` map; `{}` when absent, null when invalid
 * (an unknown build, a bad face code, or a body with a trait out of range or
 * non-numeric, which `cleanBody` would silently change). */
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

/** Reject a bad document as a whole rather than silently losing someone's edits.
 * Returns a fresh, trimmed copy (limits: 512 parts, 256 bones) or null. */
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

/** Art baselines shift the neutral shape while preserving player adjustments:
 * each trait of `body` moves by how far `baseline` is from `DEFAULT_BODY`, then
 * is clamped. */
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

/** Stable individual mesh keys survive reloads without leaking random scene UUIDs.
 * `part` is the part key, `index` the mesh's position in that part. */
export function meshEditKey(
  part: string,
  meshName: string,
  index: number,
): string {
  return `${part}/mesh:${index}:${meshName}`;
}
