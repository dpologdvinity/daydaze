// Validated, serializable character-art overrides shared by the lab and renderer.
import {
  BODY_TRAITS,
  DEFAULT_BODY,
  cleanBody,
  clampTrait,
  type BodyShape,
} from "../../game/body.ts";
import { decodeFace } from "../../game/look.ts";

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
  wireframe: boolean;
};
export type AppearanceSettings = {
  version: 1;
  parts: Record<string, PartEdit>;
  bones: Record<string, Triple>;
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
    wireframe: false,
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
  for (const [key, p] of Object.entries(value.parts)) {
    if (
      !safeKey(key) ||
      !isRecord(p) ||
      !isTriple(p.position, -10, 10) ||
      !isTriple(p.rotation, -360, 360) ||
      !isTriple(p.scale, 0.01, 20) ||
      typeof p.visible !== "boolean" ||
      typeof p.wireframe !== "boolean"
    )
      return null;
    if (
      p.color !== null &&
      (typeof p.color !== "string" || !/^#[\da-f]{6}$/i.test(p.color))
    )
      return null;
    if (p.doubleSided !== null && typeof p.doubleSided !== "boolean")
      return null;
    if (
      ![p.opacity, p.roughness, p.metalness, p.alphaTest].every(
        (n) => n === null || finite(n, 0, 1),
      )
    )
      return null;
    // The checks above validate the fields; build a fresh object without extra keys.
    parts[key] = {
      position: [...p.position],
      rotation: [...p.rotation],
      scale: [...p.scale],
      visible: p.visible,
      wireframe: p.wireframe,
      color: typeof p.color === "string" ? p.color : null,
      opacity: typeof p.opacity === "number" ? p.opacity : null,
      roughness: typeof p.roughness === "number" ? p.roughness : null,
      metalness: typeof p.metalness === "number" ? p.metalness : null,
      alphaTest: typeof p.alphaTest === "number" ? p.alphaTest : null,
      doubleSided: typeof p.doubleSided === "boolean" ? p.doubleSided : null,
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
  const defaults: NonNullable<AppearanceSettings["defaults"]> = {};
  if (value.defaults !== undefined) {
    if (!isRecord(value.defaults)) return null;
    for (const [build, baseline] of Object.entries(value.defaults)) {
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
  }
  return Object.keys(defaults).length
    ? { version: 1, parts, bones, defaults }
    : { version: 1, parts, bones };
}

/** Stable submesh keys survive reloads without leaking random scene UUIDs. */
export function meshEditKey(
  part: string,
  meshName: string,
  index: number,
): string {
  return `${part}/mesh:${index}:${meshName}`;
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
