// Pure atmospheric rules for the city: exponential height-fog density,
// golden-hour light shafts, driving motion blur, dust motes and splash height.
import { onRoad } from "../traffic/drive.ts";
import { groundAt } from "../buildings/ground.ts";

const clamp = (value: number, min: number, max: number): number =>
  Math.max(min, Math.min(max, value));

const smoothstep = (edge0: number, edge1: number, x: number): number => {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
};

/**
 * Exponential height-fog base density for the city. Scales up at night and in
 * storms for closer mist, and eases down with far draw distance so distant
 * skylines stay readable out to the horizon.
 */
export function cityFogDensity({
  sun,
  rain,
  storm,
  far,
}: {
  sun: number;
  rain: number;
  storm: boolean;
  far: number;
}): number {
  const base = 0.005 - 0.0015 * clamp(sun, 0, 1);
  const weatherBoost = 1 + (storm ? 0.55 : 0.2) * clamp(rain, 0, 1);
  const distScale = clamp(600 / Math.max(far, 240), 0.72, 1.2);
  return base * weatherBoost * distScale;
}

export type SunShaftsLook = {
  active: boolean;
  weight: number;
  exposure: number;
  decay: number;
  density: number;
  tint: [number, number, number];
};

export function createSunShaftsLook(): SunShaftsLook {
  return {
    active: false,
    weight: 0,
    exposure: 0,
    decay: 0.93,
    density: 0.96,
    tint: [1, 0.92, 0.78],
  };
}

/**
 * Screen-space god-ray parameters from sun elevation, golden-hour glow, rain
 * and camera-to-sun alignment (`dot(camForward, sunDir)`). Peaks at dawn/dusk
 * and turns off at night, in heavy downpours or when looking away from the sun.
 */
export function sunShaftsLook(
  {
    sun,
    golden,
    rain,
    storm,
    alignment,
  }: {
    sun: number;
    golden: number;
    rain: number;
    storm: boolean;
    alignment: number;
  },
  out: SunShaftsLook = createSunShaftsLook(),
): SunShaftsLook {
  const sunUp = smoothstep(0.03, 0.25, sun);
  const facing = smoothstep(0.05, 0.55, alignment);
  const weather = 1 - (storm ? 0.88 : 0.65) * clamp(rain, 0, 1);
  const g = clamp(golden, 0, 1);
  const strength = sunUp * facing * weather;
  if (strength <= 0.005) {
    out.active = false;
    out.weight = 0;
    out.exposure = 0;
    out.decay = 0.93;
    out.density = 0.96;
    out.tint[0] = 1;
    out.tint[1] = 0.92;
    out.tint[2] = 0.78;
    return out;
  }
  const goldenBoost = 0.42 + 0.58 * g;
  out.active = true;
  out.weight = (0.2 + 0.18 * g) * strength;
  out.exposure = 0.48 * goldenBoost * strength;
  out.decay = 0.92 + 0.03 * g;
  out.density = 0.95;
  out.tint[0] = 1;
  out.tint[1] = 0.92 - 0.14 * g;
  out.tint[2] = 0.8 - 0.28 * g;
  return out;
}

/**
 * Radial driving blur strength (0..1) from car speed in m/s. Walking and slow
 * parking crawl stay completely sharp; highway speeds ramp smoothly up to 1.
 */
export function drivingBlurStrength(speed: number): number {
  const absSpeed = Math.abs(speed);
  return smoothstep(4, 30, absSpeed);
}

export type DustLook = { opacity: number; warmth: number };

/**
 * Floating atmospheric dust mote visibility and warm sun tint. Brighter in
 * golden sunlight, softer at night and dimmed during rainstorms.
 */
export function dustVisibility(
  {
    sun,
    golden,
    rain,
    storm,
  }: {
    sun: number;
    golden: number;
    rain: number;
    storm: boolean;
  },
  out: DustLook = { opacity: 0, warmth: 0 },
): DustLook {
  const day = clamp(sun, 0, 1);
  const g = clamp(golden, 0, 1);
  const wetFade = 1 - (storm ? 0.8 : 0.6) * clamp(rain, 0, 1);
  out.opacity = (0.12 + 0.24 * day + 0.14 * g) * wetFade;
  out.warmth = clamp(0.25 + 0.45 * day + 0.3 * g, 0, 1);
  return out;
}

/**
 * Surface Y where raindrop ground splashes sit in the city: 0.03 on roads and
 * the beach, 0.16 on raised sidewalks, parks and boardwalk.
 */
export function rainSplashY(x: number, z: number): number {
  if (onRoad([x, z], 0.15)) return 0.03;
  const g = groundAt(x, z);
  if (g === "sand" || g === "puddle") return 0.03;
  return 0.16;
}
