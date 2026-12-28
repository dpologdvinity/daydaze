// Shared sun-disc mesh store and mutable daylight state for GodRays in Effects.
import type { Mesh } from "three";
import type { Rgb } from "../../game/city/weather/daylight.ts";
import { createStore } from "../rooms/shared/store.ts";

/** Subscribed by Effects only when the sun emitter mounts or unmounts. */
export const sunMeshStore = createStore<{ sunMesh: Mesh | null }>({
  sunMesh: null,
});

/** Updated by CityScene on daylight/weather ticks and read inside useFrame. */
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
