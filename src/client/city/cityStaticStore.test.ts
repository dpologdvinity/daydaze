// The lazy city and apartment static-data registry: empty defaults before the
// data loads, then what was set, plus the seat hook's re-render on change.
import assert from "node:assert/strict";
import { test } from "node:test";
import { createElement } from "react";
import type { Seat } from "../../game/world/seats.ts";
import type { SolidVolume } from "../../game/solids.ts";
import { act, mountR3f } from "../testing/mountR3f.test.ts";
import {
  collectCityDynamicSolids,
  getApartmentSeatById,
  getApartmentStatics,
  getApartmentStep3D,
  getCityGroundHeightAt,
  getCitySeatById,
  getCityStatics,
  getCityStep3D,
  setApartmentStaticData,
  setCityStaticData,
  useCitySeats,
  type CityStaticData,
  type Step3DFn,
} from "./cityStaticStore.ts";

const seat: Seat = {
  id: "bench-1",
  room: "city",
  at: [1, 2],
  height: 0.5,
  yaw: 0,
  approach: [1, 3],
};
// only identity matters here; the store never calls it
const step: Step3DFn = () => {
  throw new Error("not called");
};
const empty: readonly SolidVolume[] = [];
const wall: SolidVolume = {
  id: "wall-1",
  shape: { kind: "obb", cx: 0, cz: 0, hx: 1, hz: 1, yaw: 0 },
  baseY: 0,
  topY: Infinity,
  role: "solid",
  climbable: false,
};

const cityData = (over: Partial<CityStaticData> = {}): CityStaticData => ({
  statics: empty,
  seats: [seat],
  seatById: new Map([[seat.id, seat]]),
  groundHeightAt: (x, z) => x + z,
  ...over,
});

test("before anything loads, the registry is empty and flat", () => {
  setCityStaticData(null);
  setApartmentStaticData(null);
  assert.deepEqual(getCityStatics(), []);
  assert.equal(getCitySeatById().size, 0);
  assert.equal(getCityGroundHeightAt()(5, 9), 0);
  assert.equal(getCityStep3D(), null);
  assert.deepEqual(getApartmentStatics(), []);
  assert.equal(getApartmentSeatById().size, 0);
  assert.equal(getApartmentStep3D(), null);
  const out: SolidVolume[] = [];
  assert.equal(collectCityDynamicSolids(out), 0);
});

test("loaded city data is served back, and dynamics are collected through it", () => {
  const data = cityData({
    collectDynamics: (out) => {
      out.push(wall);
      return 1;
    },
    step3D: step,
  });
  setCityStaticData(data);
  assert.equal(getCityStatics(), data.statics);
  assert.equal(getCitySeatById().get("bench-1"), seat);
  assert.equal(getCityGroundHeightAt()(2, 3), 5);
  assert.equal(getCityStep3D(), step);
  const out: SolidVolume[] = [];
  assert.equal(collectCityDynamicSolids(out), 1);
  assert.deepEqual(out, [wall]);
  // without a dynamics collector the output is cleared
  setCityStaticData(cityData());
  const stale = [wall];
  assert.equal(collectCityDynamicSolids(stale), 0);
  assert.deepEqual(stale, []);
  setCityStaticData(null);
});

test("apartment data is kept apart from the city's", () => {
  const seatById = new Map([[seat.id, seat]]);
  setApartmentStaticData({ statics: empty, seatById, step3D: step });
  assert.equal(getApartmentSeatById(), seatById);
  assert.equal(getApartmentStep3D(), step);
  assert.equal(getCitySeatById().size, 0);
  setApartmentStaticData(null);
});

test("useCitySeats follows the loaded city, and ignores setting the same data", async (t) => {
  setCityStaticData(null);
  const seen: (readonly Seat[])[] = [];
  const Probe = () => {
    seen.push(useCitySeats());
    return null;
  };
  const mounted = await mountR3f(createElement(Probe));
  t.after(() => mounted.unmount());
  assert.deepEqual(seen.at(-1), []);
  const data = cityData();
  await act(async () => setCityStaticData(data));
  assert.deepEqual(seen.at(-1), [seat]);
  const renders = seen.length;
  await act(async () => setCityStaticData(data));
  assert.equal(seen.length, renders);
  await act(async () => setCityStaticData(null));
  assert.deepEqual(seen.at(-1), []);
});
