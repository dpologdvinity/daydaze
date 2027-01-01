// Where street furniture stands: its own ground height, else the city surface
// under it, so the model and its contact pad share one base (#1869).
import assert from "node:assert/strict";
import { test } from "node:test";
import { ROAD_HEIGHT, SIDEWALK_HEIGHT } from "../buildings/ground.ts";
import { furnitureBaseY } from "./furnitureBase.ts";
import type { FurnitureSpot } from "./furniture.ts";

const spot = (x: number, z: number, y?: number): FurnitureSpot => ({
  kind: "bench",
  x,
  z,
  yaw: 0,
  scale: 1,
  ...(y === undefined ? {} : { y }),
});

test("a spot with its own ground height stands on it", () => {
  assert.equal(furnitureBaseY(spot(0, 0, 0.6)), 0.6);
  assert.equal(furnitureBaseY(spot(0, 10, 0)), 0);
});

test("a spot without y stands on the drawn surface under it", () => {
  assert.equal(furnitureBaseY(spot(0, 10)), SIDEWALK_HEIGHT);
  assert.equal(furnitureBaseY(spot(0, 0)), ROAD_HEIGHT);
});
