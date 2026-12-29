// Shared sun-disc mesh store and mutable daylight state for the god-rays pass
// (`world/Effects.tsx` and `effects/FilmCameraPost.tsx`); CityScene writes both.
import type { Mesh } from "three";
import type { Rgb } from "../../game/city/weather/daylight.ts";
import { createStore } from "../rooms/shared/store.ts";

/** Subscribed by Effects only when the sun emitter mounts or unmounts. */
export const sunMeshStore = createStore<{ sunMesh: Mesh | null }>({
  sunMesh: null,
});

/**
 * Updated by CityScene on daylight/weather ticks and read inside useFrame.
 * `sun`, `golden` and `rain` are 0..1 strengths; `sunDirection` is the unit
 * vector toward the sun (x east, y up, z south), typed `Rgb` only because that
 * is a 3-number tuple.
 */
export const sunShaftsLive: {
  sun: number;
  golden: number;
  rain: number;
  storm: boolean;
  sunDirection: Rgb;
} = {
  sun: 0,
  golden: 0,
  rain: 0,
  storm: false,
  sunDirection: [0, 1, -0.35],
};
