// Lazy-populated registry for static city physics solids, ground heights, and
// interactive seats so PlayerController and Seats avoid pulling heavy city
// data (dressing, clutter, vegetation, solidDimensions) into the initial bundle.
import { useSyncExternalStore } from "react";
import type { WalkArea } from "../../game/world/area.ts";
import type { Seat } from "../../game/world/seats.ts";
import type { SolidVolume } from "../../game/solids.ts";
import type { Vec2 } from "../../game/world/walk.ts";
import type {
  Step3DOptions,
  Step3DResult,
  Walker,
} from "../../game/world/walker.ts";

export type Step3DFn = (
  walker: Walker,
  area: WalkArea,
  intent: Vec2 | null,
  dt: number,
  speedScale: number,
  options: Step3DOptions,
) => Step3DResult;

export type CityStaticData = {
  readonly statics: readonly SolidVolume[];
  readonly seats: readonly Seat[];
  readonly seatById: ReadonlyMap<string, Seat>;
  readonly groundHeightAt: (x: number, z: number) => number;
  readonly collectDynamics?: (out: SolidVolume[]) => number;
  readonly parkedSolids?: () => readonly SolidVolume[];
  readonly step3D?: Step3DFn;
};

const EMPTY_STATICS: readonly SolidVolume[] = [];
const EMPTY_SEATS: readonly Seat[] = [];
const EMPTY_SEAT_BY_ID: ReadonlyMap<string, Seat> = new Map();
const FLAT_GROUND = (): number => 0;

let current: CityStaticData | null = null;
let apartmentCurrent: {
  readonly statics: readonly SolidVolume[];
  readonly seatById: ReadonlyMap<string, Seat>;
  readonly step3D?: Step3DFn;
} | null = null;
const listeners = new Set<() => void>();

export function setApartmentStaticData(
  data: {
    readonly statics: readonly SolidVolume[];
    readonly seatById: ReadonlyMap<string, Seat>;
    readonly step3D?: Step3DFn;
  } | null,
): void {
  apartmentCurrent = data;
}

export function getCityStep3D(): Step3DFn | null {
  return current?.step3D ?? null;
}

export function getApartmentStep3D(): Step3DFn | null {
  return apartmentCurrent?.step3D ?? null;
}

export function getApartmentStatics(): readonly SolidVolume[] {
  return apartmentCurrent?.statics ?? EMPTY_STATICS;
}

export function getApartmentSeatById(): ReadonlyMap<string, Seat> {
  return apartmentCurrent?.seatById ?? EMPTY_SEAT_BY_ID;
}

function notify(): void {
  for (const listener of listeners) listener();
}

export function setCityStaticData(data: CityStaticData | null): void {
  if (current === data) return;
  current = data;
  notify();
}

export function getCityStatics(): readonly SolidVolume[] {
  return current?.statics ?? EMPTY_STATICS;
}

export function getCityParkedSolids(): readonly SolidVolume[] {
  return current?.parkedSolids?.() ?? EMPTY_STATICS;
}

export function getCitySeatById(): ReadonlyMap<string, Seat> {
  return current?.seatById ?? EMPTY_SEAT_BY_ID;
}

export function getCityGroundHeightAt(): (x: number, z: number) => number {
  return current?.groundHeightAt ?? FLAT_GROUND;
}

export function collectCityDynamicSolids(out: SolidVolume[]): number {
  if (current?.collectDynamics) return current.collectDynamics(out);
  out.length = 0;
  return 0;
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useCitySeats(): readonly Seat[] {
  return useSyncExternalStore(
    subscribe,
    () => current?.seats ?? EMPTY_SEATS,
    () => EMPTY_SEATS,
  );
}
