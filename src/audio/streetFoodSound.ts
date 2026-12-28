// Quiet, localized vendor ambience through the world's shared SFX bus.
import { STREET_PROPS } from "../game/city/street/meshyStreet.ts";
import { FOOD_CARTS } from "../game/city/street/vendors.ts";
import { serviceOpen } from "../game/city/crowd/schedules.ts";
import type { Vec2 } from "../game/core/walk.ts";
import {
  playControlledSoundFile,
  setLoop,
  type OneShotId,
  type SoundPlayback,
} from "./soundFiles.ts";

type VendorSound = "grill" | "steam" | "popcorn" | "drinks" | "pani";
const SOUND_RANGE = 8;
const VENDOR_SOUNDS: Readonly<Record<string, VendorSound>> = {
  "avika-grill": "grill",
  "sketchfab-food-truck": "grill",
  "panipuri-cart": "pani",
  "kokorec-cart": "grill",
  "coffee-cart": "steam",
  "popcorn-vendor": "popcorn",
  "vietnam-drinks-cart": "drinks",
};
const VENDOR_PULSES: Readonly<
  Record<VendorSound, readonly (OneShotId | null)[]>
> = {
  grill: ["street-chop", null],
  steam: ["street-coffee"],
  popcorn: ["street-popcorn"],
  drinks: ["street-ice", "street-pour"],
  pani: ["street-pour"],
};

const emitters: readonly {
  x: number;
  z: number;
  kind: VendorSound;
  service?: "hot-dog" | "halal";
}[] = [
  ...STREET_PROPS.flatMap((prop) => {
    const kind = VENDOR_SOUNDS[prop.file];
    return kind ? prop.spots.map(({ x, z }) => ({ x, z, kind })) : [];
  }),
  ...FOOD_CARTS.flatMap(({ kind, at: [x, z] }) =>
    kind === "hot-dog" || kind === "halal"
      ? [{ x, z, kind: "grill" as const, service: kind }]
      : [],
  ),
];

/** The nearest audible vendor, with a gentle distance fade. */
export function vendorSoundAt(
  at: Vec2,
  hour?: number,
): { kind: VendorSound; level: number } | null {
  let nearest: VendorSound | null = null;
  let distance = SOUND_RANGE;
  for (const emitter of emitters) {
    if (
      emitter.service &&
      hour !== undefined &&
      !serviceOpen(emitter.service, 0, hour)
    )
      continue;
    const away = Math.hypot(emitter.x - at[0], emitter.z - at[1]);
    if (away >= distance) continue;
    nearest = emitter.kind;
    distance = away;
  }
  return nearest
    ? { kind: nearest, level: 0.35 * (1 - distance / SOUND_RANGE) }
    : null;
}

/** Start on arrival, then play occasional concession sounds every six seconds.
 * A delayed recording uses the current volume and cannot outlive its visit.
 */
export function createVendorSoundPlayer(
  play = playControlledSoundFile,
  loop = setLoop,
) {
  let active: ReturnType<typeof vendorSoundAt> = null;
  let generation = 0;
  let nextPulse = 0;
  let pulseIndex = 0;
  let playback: SoundPlayback | undefined;
  const stopPlayback = () => {
    playback?.stop();
    playback = undefined;
  };
  return {
    update(at: Vec2, now: number, hour?: number) {
      const sound = vendorSoundAt(at, hour);
      if (sound?.kind !== active?.kind) {
        generation++;
        stopPlayback();
        nextPulse = now;
        pulseIndex = 0;
      }
      active = sound;
      playback?.setGain(sound?.level ?? 0);
      loop("street-grill", sound?.kind === "grill" ? sound.level : 0);
      if (!sound || now < nextPulse) return;
      nextPulse = now + 6;
      const sounds = VENDOR_PULSES[sound.kind];
      const id = sounds[pulseIndex % sounds.length];
      pulseIndex++;
      const pulse = ++generation;
      stopPlayback();
      if (!id) return;
      void play(id, () =>
        pulse === generation ? (active?.level ?? 0) : 0,
      ).then((current) => {
        if (pulse === generation) playback = current;
        else current?.stop();
      });
    },
    stop() {
      generation++;
      active = null;
      stopPlayback();
      loop("street-grill", 0);
    },
  };
}
