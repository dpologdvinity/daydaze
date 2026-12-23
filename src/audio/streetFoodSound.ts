// Quiet, localized vendor ambience through the world's shared SFX bus.
import { STREET_PROPS } from "../game/city/meshyStreet.ts";
import { FOOD_CARTS } from "../game/city/vendors.ts";
import type { Vec2 } from "../game/walk.ts";
import { playSoundFile, setLoop, type OneShotId } from "./soundFiles.ts";

type VendorSound = "grill" | "steam" | "popcorn" | "drinks";
const SOUND_RANGE = 8;
const VENDOR_SOUNDS: Readonly<Record<string, VendorSound>> = {
  "avika-grill": "grill",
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
};

const emitters = [
  ...STREET_PROPS.flatMap((prop) => {
    const kind = VENDOR_SOUNDS[prop.file];
    return kind ? prop.spots.map(({ x, z }) => ({ x, z, kind })) : [];
  }),
  ...FOOD_CARTS.filter(
    (cart) => cart.kind === "hot-dog" || cart.kind === "halal",
  ).map(({ at: [x, z] }) => ({ x, z, kind: "grill" as const })),
];

/** The nearest audible vendor, with a gentle distance fade. */
export function vendorSoundAt(
  at: Vec2,
): { kind: VendorSound; level: number } | null {
  let nearest: VendorSound | null = null;
  let distance = SOUND_RANGE;
  for (const emitter of emitters) {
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
export function createVendorSoundPlayer(play = playSoundFile, loop = setLoop) {
  let active: ReturnType<typeof vendorSoundAt> = null;
  let generation = 0;
  let nextPulse = 0;
  let pulseIndex = 0;
  return {
    update(at: Vec2, now: number) {
      const sound = vendorSoundAt(at);
      if (sound?.kind !== active?.kind) {
        generation++;
        nextPulse = now;
        pulseIndex = 0;
      }
      active = sound;
      loop("street-grill", sound?.kind === "grill" ? sound.level : 0);
      if (!sound || now < nextPulse) return;
      nextPulse = now + 6;
      const sounds = VENDOR_PULSES[sound.kind];
      const id = sounds[pulseIndex % sounds.length];
      pulseIndex++;
      const pulse = ++generation;
      if (!id) return;
      void play(id, () => (pulse === generation ? (active?.level ?? 0) : 0));
    },
    stop() {
      generation++;
      active = null;
      loop("street-grill", 0);
    },
  };
}
