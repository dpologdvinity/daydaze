// Quiet, localized vendor ambience through the world's shared SFX bus.
import { STALLS, type MarketFood } from "../game/city/events/nightMarket.ts";
import { STREET_PROPS } from "../game/city/street/meshyStreet.ts";
import { FOOD_CARTS, type FoodKind } from "../game/city/street/vendors.ts";
import { serviceOpen } from "../game/city/crowd/schedules.ts";
import type { Vec2 } from "../game/core/walk.ts";
import {
  playControlledSoundFile,
  setLoop,
  type OneShotId,
  type SoundPlayback,
} from "./soundFiles.ts";

/** Kind of concession noise a vendor makes; picks the pulse clips below. */
type VendorSound = "grill" | "steam" | "popcorn" | "drinks" | "pani" | "paper";
/** A fixed vendor in the world (x/z meters). `service` is set for food carts
 * that keep opening hours; props and stalls are always audible. */
type SoundEmitter = {
  x: number;
  z: number;
  kind: VendorSound;
  service?: Exclude<FoodKind, "ice-cream">;
};
/** Meters within which a vendor is audible; level fades linearly to 0. */
const SOUND_RANGE = 8;
/** Street-prop model file to the sound its vendor makes. */
const VENDOR_SOUNDS: Readonly<Record<string, VendorSound>> = {
  "avika-grill": "grill",
  "sketchfab-food-truck": "grill",
  "panipuri-cart": "pani",
  "kokorec-cart": "grill",
  "coffee-cart": "steam",
  "popcorn-vendor": "popcorn",
  "vietnam-drinks-cart": "drinks",
};
/** Food-cart kind to its sound. */
const CART_SOUNDS: Readonly<
  Record<Exclude<FoodKind, "ice-cream">, VendorSound>
> = {
  "hot-dog": "grill",
  halal: "grill",
  pretzel: "paper",
  churro: "paper",
};
/** Night-market stall food to its sound. */
const MARKET_SOUNDS: Readonly<Record<MarketFood, VendorSound>> = {
  DUMPLINGS: "steam",
  TTEOKBOKKI: "steam",
  "BUBBLE WAFFLES": "paper",
  SKEWERS: "grill",
  BOBA: "drinks",
  BAO: "steam",
  HOTTEOK: "grill",
  "FISH BALLS": "steam",
};
/** Clips cycled through, one per pulse, for each sound; null is a deliberate
 * silent beat so the loop does not feel mechanical. */
const VENDOR_PULSES: Readonly<
  Record<VendorSound, readonly (OneShotId | null)[]>
> = {
  grill: ["street-chop", null],
  steam: ["street-coffee"],
  popcorn: ["street-popcorn"],
  drinks: ["street-ice", "street-pour"],
  pani: ["street-pour"],
  paper: ["street-bag", null],
};

/** Every street vendor: street props that make noise plus the food carts. */
const emitters: readonly SoundEmitter[] = [
  ...STREET_PROPS.flatMap((prop) => {
    const kind = VENDOR_SOUNDS[prop.file];
    return kind ? prop.spots.map(({ x, z }) => ({ x, z, kind })) : [];
  }),
  ...FOOD_CARTS.map(({ kind, at: [x, z] }): SoundEmitter => ({
    x,
    z,
    kind: CART_SOUNDS[kind],
    service: kind,
  })),
];
/** Night-market stalls (only audible while the market is open). */
const marketEmitters: readonly SoundEmitter[] = STALLS.map(
  ({ at: [x, z], food }) => ({
    x,
    z,
    kind: MARKET_SOUNDS[food],
  }),
);

/** The closest in-range emitter as a kind and level (max 0.35). Carts that
 * are closed at `hour` are skipped; `hour` undefined skips that check. */
function nearestSound(
  sources: readonly SoundEmitter[],
  at: Vec2,
  hour?: number,
): { kind: VendorSound; level: number } | null {
  let nearest: VendorSound | null = null;
  let distance = SOUND_RANGE;
  for (const emitter of sources) {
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

/** The nearest audible vendor, with a gentle distance fade. */
export function vendorSoundAt(
  at: Vec2,
  hour?: number,
): { kind: VendorSound; level: number } | null {
  return nearestSound(emitters, at, hour);
}

/** The nearest audible night-market stall prep sound while the market is open. */
export function marketPrepSoundAt(
  at: Vec2,
  open: boolean,
): { kind: VendorSound; level: number } | null {
  return open ? nearestSound(marketEmitters, at) : null;
}

/** Shared engine for both players: while a vendor kind is nearby, plays one
 * clip every 6 s (`nextPulse`, in the caller's clock). `generation` bumps on
 * every change so a clip still decoding when the player moves on is stopped
 * instead of started late. Level follows distance live via the gain callback. */
function createPulsePlayer(
  play: typeof playControlledSoundFile,
  onUpdate?: (sound: { kind: VendorSound; level: number } | null) => void,
) {
  let active: { kind: VendorSound; level: number } | null = null;
  let generation = 0;
  let nextPulse = 0;
  let pulseIndex = 0;
  let playback: SoundPlayback | undefined;
  const stopPlayback = () => {
    playback?.stop();
    playback = undefined;
  };
  return {
    update(sound: { kind: VendorSound; level: number } | null, now: number) {
      if (sound?.kind !== active?.kind) {
        generation++;
        stopPlayback();
        nextPulse = now;
        pulseIndex = 0;
      }
      active = sound;
      playback?.setGain(sound?.level ?? 0);
      onUpdate?.(sound);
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
      onUpdate?.(null);
    },
  };
}

/** Start on arrival, then play occasional concession sounds every six seconds.
 * A delayed recording uses the current volume and cannot outlive its visit.
 */
export function createVendorSoundPlayer(
  play = playControlledSoundFile,
  loop = setLoop,
) {
  const player = createPulsePlayer(play, (sound) => {
    loop("street-grill", sound?.kind === "grill" ? sound.level : 0);
  });
  return {
    update(at: Vec2, now: number, hour?: number) {
      player.update(vendorSoundAt(at, hour), now);
    },
    stop() {
      player.stop();
    },
  };
}

/** Localized prep pulses for open night-market stalls. NightMarket owns the
 * shared crowd and sizzle loops separately.
 */
export function createMarketPrepPlayer(play = playControlledSoundFile) {
  const player = createPulsePlayer(play);
  return {
    update(at: Vec2, now: number, open: boolean) {
      player.update(marketPrepSoundAt(at, open), now);
    },
    stop() {
      player.stop();
    },
  };
}
