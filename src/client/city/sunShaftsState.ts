// Shared sun-disc mesh and daylight parameters read by GodRays in Effects.
import type { Mesh } from "three";
import type { Rgb } from "../../game/city/daylight.ts";
import { createStore } from "../rooms/shared/store.ts";

export type SunShaftsState = {
  sunMesh: Mesh | null;
  sun: number;
  golden: number;
  rain: number;
  storm: boolean;
  sunDirection: Rgb;
};

export const sunShaftsStore = createStore<SunShaftsState>({
  sunMesh: null,
  sun: 0,
  golden: 0,
  rain: 0,
  storm: false,
  sunDirection: [0, 1, -0.35],
});
