// What the El ride looks like to the HUD: where you are in the trip, the
// station you stand near, and your request for a trip. ElRide (in the 3D
// scene) drives it; ElPanel (in the dock) reads it and files requests.
import type { ElStation, ElTrip } from "../../../game/city/traffic/el.ts";
import { createStore } from "../../rooms/shared/store.ts";

/** Trip phase: idle, waiting on the platform, or riding. */
export type ElStatus =
  | { kind: "idle" }
  /** Standing on the platform, the train not in yet. */
  | { kind: "waiting"; trip: ElTrip }
  | { kind: "riding"; trip: ElTrip };

/** A panel request: ride to a station id, cancel, or none (null). */
export type ElRequest = { to: ElStation["id"] } | "cancel" | null;
type ElState = {
  status: ElStatus;
  /** The station whose stairs she is near, else null. */
  near: ElStation | null;
  /** A trip the panel asks for: to this station id, or "cancel". */
  request: ElRequest;
};
const IDLE: ElState = { status: { kind: "idle" }, near: null, request: null };

/**
 * The El ride store. ElRide writes status and `near`; ElPanel files requests.
 */
export const elRide = createStore<ElState>(IDLE);
/** Back to nothing happening (the scene unmounted). */
export const resetElRide = () => elRide.set(IDLE);
