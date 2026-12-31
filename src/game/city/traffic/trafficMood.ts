// The active lane roster thins overnight, with changes outside the player bubble.
// Keeps `traffic.cars` (what sim and drawing read) in step with the full fleet
// built by traffic.ts without popping cars in or out near the player. (The
// file name is historical: it holds the roster updater, not a mood.)
import type { Vec2 } from "../../core/walk.ts";
import { carPose, type Traffic, type TrafficCar } from "./traffic.ts";

/** Scratch pose reused by every call so the roster update allocates nothing. */
const pose = { x: 0, z: 0, yaw: 0 };

/**
 * Keep one roster for simulation and drawing. The reserve keeps stable IDs.
 * `fleet` is indexed by car id; `limit` is how many ids are active now. Heavy
 * vehicles and taxis always stay. A car only joins or leaves when it is more
 * than `range` meters from `at`. The roster stays sorted by id; the optional
 * `cab` (the player's taxi) rides at the end and is re-appended each call.
 */
export function updateAmbientTraffic(
  traffic: Traffic,
  fleet: readonly TrafficCar[],
  limit: number,
  at: Vec2,
  range: number,
  cab: TrafficCar | null,
): void {
  const cars = traffic.cars;
  // The previous call's cab sits last and is not in the fleet: drop it first.
  const last = cars.at(-1);
  if (last && fleet[last.id] !== last) cars.pop();
  // Everyone is active and already in the roster: nothing to add or drop.
  if (cars.length === fleet.length && limit === fleet.length) {
    if (cab) cars.push(cab);
    return;
  }
  for (const car of fleet) {
    const wanted =
      car.id < limit || car.kind === "heavy" || car.body === "taxi";
    const index = cars.indexOf(car);
    if (wanted === index >= 0) continue; // already in the state it should be
    carPose(car, pose);
    // inside the player's bubble: leave it as it is, so nothing pops in view
    if (Math.hypot(pose.x - at[0], pose.z - at[1]) <= range) continue;
    if (wanted) {
      // insertion by id keeps the roster sorted
      let slot = cars.length;
      while (slot > 0 && cars[slot - 1].id > car.id) {
        cars[slot] = cars[slot - 1];
        slot--;
      }
      cars[slot] = car;
    } else {
      cars.copyWithin(index, index + 1);
      cars.pop();
    }
  }
  if (cab) cars.push(cab);
}
