// The fireworks over Beachside: a show over the sea once an hour, a
// shell every second or so, and a finale that fires them three at a time.
// Pure and deterministic on the clock, so every player sees the same show.

/** Seconds from one show's start to the next. */
export const SHOW_EVERY = 3600;
/** Seconds a show lasts, from the first launch to the last. */
export const SHOW_LENGTH = 70;
/** The last seconds of a show, when shells go up in threes. */
export const FINALE = 12;
/** Seconds between launches (three shells at once during the finale). */
export const SHELL_EVERY = 1.3;
/** Seconds a shell climbs, then seconds its stars burn. */
export const RISE = 1.4;
export const BURN = 2.6;

/** Burst colors as CSS hex; `Shell.color` indexes this list. */
export const SHELL_COLORS = [
  "#ff2f9a",
  "#ffb02e",
  "#4fe3ff",
  "#7dff6b",
  "#d9c8ff",
  "#fff1a8",
] as const;

/** The burst shape. */
export type ShellKind = "peony" | "ring" | "willow";
/** Pick list for a shell's kind; peony appears twice so it is twice as common. */
const KINDS: readonly ShellKind[] = ["peony", "peony", "ring", "willow"];

/** One shell in the air or burning; the objects are reused between frames. */
export type Shell = {
  /** Unique across all shows (show number * 1000 + launch slot), for the client to track bursts. */
  id: number;
  /** World x and z (meters) it launches from and bursts above. */
  x: number;
  z: number;
  /** Meters above the ground where it bursts (18..32). */
  height: number;
  /** Seconds since launch: it climbs for RISE, then its stars burn for BURN. */
  age: number;
  /** Index into SHELL_COLORS, not a color value. */
  color: number;
  kind: ShellKind;
  /** Burst radius, meters. */
  size: number;
};

/** Where shells go up (world meters): over the sea, which lies south (+z) of
 * the beach, off the length of the beach. */
const SPAN = { x0: -140, x1: 140, z0: 420, z1: 450 };

/** A stateless pseudo-random number in [0, 1) from `n` (the classic sine hash). */
function rand(n: number): number {
  const v = Math.sin(n * 12.9898 + 78.233) * 43758.5453;
  return v - Math.floor(v);
}

/** Whether a show is under way at clock time `t` seconds. */
export function showOn(t: number): boolean {
  return ((t % SHOW_EVERY) + SHOW_EVERY) % SHOW_EVERY < SHOW_LENGTH;
}

/** Every shell in the air (or still burning) at `t` seconds. Fills `out`,
 * reusing its objects, so a frame loop allocates nothing once warm. */
export function shellsAt(t: number, out: Shell[] = []): Shell[] {
  const show = Math.floor(t / SHOW_EVERY);
  const into = t - show * SHOW_EVERY; // seconds since this show's start
  const life = RISE + BURN;
  // Launch k fires at k * SHELL_EVERY; only launches in the last `life` seconds
  // can still be visible, so scan just that window.
  const first = Math.max(0, Math.floor((into - life) / SHELL_EVERY));
  const last = Math.floor(Math.min(into, SHOW_LENGTH) / SHELL_EVERY);
  let n = 0;
  for (let k = first; k <= last; k++) {
    const launched = k * SHELL_EVERY;
    if (launched >= SHOW_LENGTH) break;
    const age = into - launched;
    if (age < 0 || age > life) continue;
    const salvo = launched >= SHOW_LENGTH - FINALE ? 3 : 1;
    for (let j = 0; j < salvo; j++) {
      const id = show * 1000 + k * 3 + j;
      const shell = out[n] ?? (out[n] = { ...BLANK });
      n++;
      shell.id = id;
      shell.x = SPAN.x0 + rand(id) * (SPAN.x1 - SPAN.x0);
      shell.z = SPAN.z0 + rand(id + 0.31) * (SPAN.z1 - SPAN.z0);
      shell.height = 18 + rand(id + 0.57) * 14;
      shell.age = age;
      shell.color = Math.floor(rand(id + 0.73) * SHELL_COLORS.length);
      shell.kind = KINDS[Math.floor(rand(id + 0.91) * KINDS.length)];
      shell.size = 13 + rand(id + 0.13) * 7;
    }
  }
  out.length = n;
  return out;
}

/** Template copied into `out` slots the first time a frame needs them. */
const BLANK: Shell = {
  id: 0,
  x: 0,
  z: 0,
  height: 0,
  age: 0,
  color: 0,
  kind: "peony",
  size: 0,
};

/** Seconds until the next show starts; 0 while one is on. */
export function nextShowIn(t: number): number {
  if (showOn(t)) return 0;
  const into = ((t % SHOW_EVERY) + SHOW_EVERY) % SHOW_EVERY;
  return SHOW_EVERY - into;
}
