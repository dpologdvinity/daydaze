// Lazy-populated registry for static city physics solids, ground heights, and
// interactive seats so PlayerController and Seats avoid pulling heavy city
// data (dressing, clutter, vegetation, solidDimensions) into the initial bundle.
// CityScene writes it (`setCityStaticData`); the walker, seats and physics read
// it, falling back to empty or flat values before the city has mounted.
import { useSyncExternalStore } from "react";
import type { WalkArea } from "../../game/area.ts";
import type { Seat } from "../../game/seats.ts";
import type { SolidVolume } from "../../game/core/solids.ts";
import type { Vec2 } from "../../game/core/walk.ts";
import type { Step3DOptions, Step3DResult, Walker } from "../../game/walker.ts";

/** The 3D walk step (`game/walker.ts`), injected so this file stays light. */
export type Step3DFn = (
  walker: Walker,
  area: WalkArea,
  intent: Vec2 | null,
  dt: number,
  speedScale: number,
  options: Step3DOptions,
) => Step3DResult;

/**
 * What the city scene publishes once its plan is built: collision solids,
 * seats, terrain height, and optional hooks for moving solids (traffic, parked
 * cars) and the 3D walk step. The fields are readonly references; the two
 * optional hooks return live data, so callers read them each time they need it.
 */
export type CityStaticData = {
  readonly statics: readonly SolidVolume[];
  readonly seats: readonly Seat[];
  readonly seatById: ReadonlyMap<string, Seat>;
  readonly groundHeightAt: (x: number, z: number) => number;
  readonly collectDynamics?: (out: SolidVolume[]) => number;
  readonly parkedSolids?: () => readonly SolidVolume[];
  readonly step3D?: Step3DFn;
};

// Shared empties so getters return a stable reference before the city loads.
const EMPTY_STATICS: readonly SolidVolume[] = [];
const EMPTY_SEATS: readonly Seat[] = [];
const EMPTY_SEAT_BY_ID: ReadonlyMap<string, Seat> = new Map();
// Ground height before the city loads: flat at y = 0 (meters).
const FLAT_GROUND = (): number => 0;

// The city's published data; null until CityScene mounts, and again on unmount.
let current: CityStaticData | null = null;
// The apartment interior's counterpart (no subscribers: read per call).
let apartmentCurrent: {
  readonly statics: readonly SolidVolume[];
  readonly seatById: ReadonlyMap<string, Seat>;
  readonly step3D?: Step3DFn;
} | null = null;
const listeners = new Set<() => void>();

/** Publishes (or clears, with null) the apartment's solids and seats. */
export function setApartmentStaticData(
  data: {
    readonly statics: readonly SolidVolume[];
    readonly seatById: ReadonlyMap<string, Seat>;
    readonly step3D?: Step3DFn;
  } | null,
): void {
  apartmentCurrent = data;
}

/** The city's 3D walk step, or null before the city has loaded. */
export function getCityStep3D(): Step3DFn | null {
  return current?.step3D ?? null;
}

/** The apartment's 3D walk step, or null outside the apartment. */
export function getApartmentStep3D(): Step3DFn | null {
  return apartmentCurrent?.step3D ?? null;
}

/** The apartment's collision solids (empty outside the apartment). */
export function getApartmentStatics(): readonly SolidVolume[] {
  return apartmentCurrent?.statics ?? EMPTY_STATICS;
}

/** The apartment's seats by id (empty outside the apartment). */
export function getApartmentSeatById(): ReadonlyMap<string, Seat> {
  return apartmentCurrent?.seatById ?? EMPTY_SEAT_BY_ID;
}

// Wakes `useCitySeats` subscribers after the city data changes.
function notify(): void {
  for (const listener of listeners) listener();
}

/** Publishes (or clears, with null) the city data and notifies hooks. */
export function setCityStaticData(data: CityStaticData | null): void {
  if (current === data) return;
  current = data;
  notify();
}

/** The city's static collision solids (empty before the city loads). */
export function getCityStatics(): readonly SolidVolume[] {
  return current?.statics ?? EMPTY_STATICS;
}

/** Solids of currently parked cars; read each call as they change. */
export function getCityParkedSolids(): readonly SolidVolume[] {
  return current?.parkedSolids?.() ?? EMPTY_STATICS;
}

/** The city's seats by id (empty before the city loads). */
export function getCitySeatById(): ReadonlyMap<string, Seat> {
  return current?.seatById ?? EMPTY_SEAT_BY_ID;
}

/** Terrain height lookup `(x, z) => y` in meters; flat until loaded. */
export function getCityGroundHeightAt(): (x: number, z: number) => number {
  return current?.groundHeightAt ?? FLAT_GROUND;
}

/**
 * Fills `out` with moving solids (e.g. traffic) and returns the count; with
 * no city loaded it empties `out` and returns 0.
 */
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

/** React hook: the city's seats, re-rendered when the city data changes. */
export function useCitySeats(): readonly Seat[] {
  return useSyncExternalStore(
    subscribe,
    () => current?.seats ?? EMPTY_SEATS,
    () => EMPTY_SEATS,
  );
}
