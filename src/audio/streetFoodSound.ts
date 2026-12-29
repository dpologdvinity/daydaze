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

type VendorSound = "grill" | "steam" | "popcorn" | "drinks" | "pani" | "paper";
type SoundEmitter = {
  x: number;
  z: number;
  kind: VendorSound;
  service?: Exclude<FoodKind, "ice-cream">;
};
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
const CART_SOUNDS: Readonly<
  Record<Exclude<FoodKind, "ice-cream">, VendorSound>
> = {
  "hot-dog": "grill",
  halal: "grill",
  pretzel: "paper",
  churro: "paper",
};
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
const marketEmitters: readonly SoundEmitter[] = STALLS.map(
  ({ at: [x, z], food }) => ({
    x,
    z,
    kind: MARKET_SOUNDS[food],
  }),
);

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
