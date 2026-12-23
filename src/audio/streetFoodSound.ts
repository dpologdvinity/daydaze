// Quiet, localized vendor ambience through the world's shared SFX bus.
import { STREET_PROPS } from "../game/city/meshyStreet.ts";
import { FOOD_CARTS } from "../game/city/vendors.ts";
import type { Vec2 } from "../game/walk.ts";
import { playCachedSound, setLoop, type OneShotId } from "./soundFiles.ts";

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

/** Play the newly recorded cooking loop and occasional concession sounds. */
export function updateVendorSound(at: Vec2, pulse: number | null): void {
  const sound = vendorSoundAt(at);
  setLoop("street-grill", sound?.kind === "grill" ? sound.level : 0);
  if (pulse === null || !sound) return;
  const sounds = VENDOR_PULSES[sound.kind];
  const id = sounds[pulse % sounds.length];
  if (id) playCachedSound(id, sound.level);
}

export function stopVendorSound(): void {
  setLoop("street-grill", 0);
}
