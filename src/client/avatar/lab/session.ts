// Portable lab sessions are separate from gameplay saves and validate on import.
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

export type LabSession = {
  version: 1;
  look: Look;
  body: BodyShape;
  appearance: AppearanceSettings;
  attachment: "head" | "torso" | "floor";
  hideGameHair: boolean;
  morphs: Record<string, number>;
};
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

/** Save the edited build while retaining baselines from the source revision. */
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

/** Load the chosen build's proportions and retain the outgoing draft. */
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
