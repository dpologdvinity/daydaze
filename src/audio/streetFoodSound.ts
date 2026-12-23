// Quiet, localized vendor ambience through the world's shared SFX bus.
import { STREET_PROPS } from "../game/city/meshyStreet.ts";
import { FOOD_CARTS } from "../game/city/vendors.ts";
import type { Vec2 } from "../game/walk.ts";
import { playCachedSound, setLoop } from "./soundFiles.ts";

type VendorSound = "grill" | "steam" | "popcorn";
const SOUND_RANGE = 8;
const VENDOR_SOUNDS: Readonly<Record<string, VendorSound>> = {
  "avika-grill": "grill",
  "kokorec-cart": "grill",
  "coffee-cart": "steam",
  "popcorn-vendor": "popcorn",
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
export function updateVendorSound(at: Vec2, pulse: boolean): void {
  const sound = vendorSoundAt(at);
  setLoop("street-grill", sound?.kind === "grill" ? sound.level : 0);
  if (!pulse || !sound || sound.kind === "grill") return;
  playCachedSound(
    sound.kind === "steam" ? "street-coffee" : "street-popcorn",
    sound.level,
  );
}

export function stopVendorSound(): void {
  setLoop("street-grill", 0);
}
