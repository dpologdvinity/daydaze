// Portable lab sessions are separate from gameplay saves and validate on import.
// A session is the Character Lab's whole working state as one JSON document
// (export and import in `CharacterLab.tsx`); everything read back goes through
// `cleanSession`, which rejects the whole document if any part is bad.
import {
  DEFAULT_BODY,
  cleanBody,
  type BodyShape,
} from "../../../game/avatar/body.ts";
import {
  DEFAULT_LOOK,
  bodyOf,
  encodeFace,
  faceOf,
  validateLook,
  type Look,
  type Body,
} from "../../../game/avatar/look.ts";
import {
  cleanAppearance,
  isRecord,
  parseAppearance,
  type AppearanceSettings,
} from "../appearanceSettings.ts";

/** The lab's working state. */
export type LabSession = {
  version: 1;
  /** The doll's look (including the build, "feminine" or "masculine"). */
  look: Look;
  /** The proportion sliders. */
  body: BodyShape;
  /** The art edits being made. */
  appearance: AppearanceSettings;
  /** Where an imported model attaches: the head or torso bone, or sits on the floor. */
  attachment: "head" | "torso" | "floor";
  /** Whether the game's own hair is hidden while an imported piece is previewed. */
  hideGameHair: boolean;
  /** Raw morph-target values by name (-1 to 2), applied on top of the look. */
  morphs: Record<string, number>;
};
/** A fresh session on the feminine build, starting from `appearance`'s saved baseline (body and face) when it has one. */
export function newSession(appearance: AppearanceSettings): LabSession {
  return {
    version: 1,
    look: {
      ...DEFAULT_LOOK,
      ...(appearance.defaults?.feminine
        ? { face: appearance.defaults.feminine.face }
        : {}),
    },
    body: { ...(appearance.defaults?.feminine?.body ?? DEFAULT_BODY) },
    appearance,
    attachment: "head",
    hideGameHair: true,
    morphs: {},
  };
}
/** Validates an imported session (any JSON). Returns a clean copy, or null if
 * anything is wrong: a bad look, appearance, attachment or morph name or value
 * (at most 256 morphs; prototype keys barred), or a body trait that would be
 * clamped. `hideGameHair` defaults to true when absent. */
export function cleanSession(value: unknown): LabSession | null {
  if (
    !isRecord(value) ||
    value.version !== 1 ||
    !validateLook(value.look) ||
    !isRecord(value.body) ||
    !isRecord(value.morphs)
  )
    return null;
  if (
    value.hideGameHair !== undefined &&
    typeof value.hideGameHair !== "boolean"
  )
    return null;
  const appearance = cleanAppearance(value.appearance);
  if (
    !appearance ||
    !["head", "torso", "floor"].includes(String(value.attachment))
  )
    return null;
  const importedBody = value.body;
  const body = cleanBody(importedBody);
  if (Object.entries(body).some(([key, n]) => importedBody[key] !== n))
    return null;
  const morphs: Record<string, number> = {};
  if (Object.keys(value.morphs).length > 256) return null;
  for (const [name, n] of Object.entries(value.morphs)) {
    if (
      ["__proto__", "constructor", "prototype"].includes(name) ||
      name.length > 256 ||
      typeof n !== "number" ||
      !Number.isFinite(n) ||
      n < -1 ||
      n > 2
    )
      return null;
    morphs[name] = n;
  }
  return {
    version: 1,
    look: value.look,
    body,
    appearance,
    morphs,
    hideGameHair: value.hideGameHair !== false,
    attachment:
      value.attachment === "torso"
        ? "torso"
        : value.attachment === "floor"
          ? "floor"
          : "head",
  };
}

/** The settings to write to `appearance.json`: the session's edits, with this
 * build's body and face recorded as its baseline (the other build's baseline
 * comes from `source`, the file as last read, unless the session has one), and
 * the imported models' parts left out. */
export function sourceSettingsFor(
  session: LabSession,
  source: string | null,
): AppearanceSettings {
  const saved = source === null ? null : parseAppearance(source);
  return {
    ...session.appearance,
    defaults: {
      ...session.appearance.defaults,
      ...saved?.defaults,
      [bodyOf(session.look)]: {
        body: session.body,
        face: encodeFace(faceOf(session.look)),
      },
    },
    parts: Object.fromEntries(
      Object.entries(session.appearance.parts).filter(
        ([key]) => !key.startsWith("imported:"),
      ),
    ),
  };
}

/** Load the chosen build's proportions and retain the outgoing draft: the
 * outgoing build's body and face go into `appearance.defaults`, and the new
 * build's baseline (from the session or `source`) is loaded, or the defaults.
 * Returns `session` itself when `build` is already active. */
export function switchBuild(
  session: LabSession,
  build: Body,
  source: string | null,
): LabSession {
  const active = bodyOf(session.look);
  if (active === build) return session;
  const saved = source === null ? null : parseAppearance(source);
  const target =
    session.appearance.defaults?.[build] ?? saved?.defaults?.[build];
  const { face: _face, ...look } = session.look;
  return {
    ...session,
    body: target?.body ?? { ...DEFAULT_BODY },
    look: { ...look, body: build, ...(target ? { face: target.face } : {}) },
    appearance: {
      ...session.appearance,
      defaults: {
        ...session.appearance.defaults,
        [active]: {
          body: session.body,
          face: encodeFace(faceOf(session.look)),
        },
      },
    },
  };
}
