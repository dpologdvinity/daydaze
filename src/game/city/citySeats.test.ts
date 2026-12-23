// Tests for generated city bench, boardwalk bench, picnic-table, and chaise
// seats, plus city solid approach filtering and seat-slot uniqueness.
import assert from "node:assert/strict";
import { test } from "node:test";
import { FURNITURE } from "./dressing.ts";
import { CITY_FURNITURE_SEATS, withCityOpenApproach } from "./citySeats.ts";
import { groundHeightAt } from "./ground.ts";
import { seatSolidsOf, seatsIn } from "../seats.ts";
import { SQUARE_BENCHES } from "./layout.ts";

test("every city bench and boardbench yields >= 2 distinct seat slots facing outward along yaw", () => {
  const benches = FURNITURE.map((spot, index) => ({ spot, index })).filter(
    ({ spot }) =>
      (spot.kind === "bench" || spot.kind === "boardbench") &&
      (spot.y ?? 0) < 1.5,
  );
  assert.ok(benches.length > 0);
  for (const { spot, index } of benches) {
    const slots = CITY_FURNITURE_SEATS.filter((s) =>
      s.id.startsWith(`furn-seat-${index}-`),
    );
    assert.ok(
      slots.length >= 2,
      `${spot.kind} #${index} yielded ${slots.length} seat slots`,
    );
    const fx = Math.sin(spot.yaw);
    const fz = Math.cos(spot.yaw);
    for (const slot of slots) {
      assert.equal(slot.room, "city");
      assert.ok(slot.height > 0.3 && slot.height < 1.0);
      assert.ok(
        Math.abs(Math.sin(slot.yaw) - fx) < 1e-6 &&
          Math.abs(Math.cos(slot.yaw) - fz) < 1e-6,
        `${slot.id} yaw does not match rendered bench yaw`,
      );
      const ax = slot.approach[0] - slot.at[0];
      const az = slot.approach[1] - slot.at[1];
      assert.ok(
        ax * fx + az * fz > 0.4,
        `${slot.id} approach is not in front of bench`,
      );
    }
    const dist = Math.hypot(
      slots[0].at[0] - slots[1].at[0],
      slots[0].at[1] - slots[1].at[1],
    );
    assert.ok(dist >= 0.8, `${spot.kind} #${index} slots too close: ${dist}`);
  }
});

test("every picnic-table yields 2 opposing bench sides facing inward toward table center", () => {
  const tables = FURNITURE.map((spot, index) => ({ spot, index })).filter(
    ({ spot }) => spot.kind === "picnic-table" && (spot.y ?? 0) < 1.5,
  );
  assert.ok(tables.length > 0);
  for (const { spot, index } of tables) {
    const slots = CITY_FURNITURE_SEATS.filter((s) =>
      s.id.startsWith(`furn-seat-${index}-`),
    );
    assert.equal(slots.length, 4, `picnic-table #${index} should have 4 seats`);
    for (const slot of slots) {
      const toCenterX = spot.x - slot.at[0];
      const toCenterZ = spot.z - slot.at[1];
      const dot =
        toCenterX * Math.sin(slot.yaw) + toCenterZ * Math.cos(slot.yaw);
      assert.ok(dot > 0.5, `${slot.id} should face toward table center`);
    }
  }
});

test("every chaise seat has lie: true", () => {
  const chaises = FURNITURE.map((spot, index) => ({ spot, index })).filter(
    ({ spot }) => spot.kind === "chaise" && (spot.y ?? 0) < 1.5,
  );
  assert.ok(chaises.length > 0);
  for (const { index } of chaises) {
    const slots = CITY_FURNITURE_SEATS.filter((s) =>
      s.id.startsWith(`furn-seat-${index}-`),
    );
    assert.equal(slots.length, 1, `chaise #${index} should yield 1 seat`);
    assert.equal(slots[0].lie, true, `${slots[0].id} must have lie: true`);
  }
});

test("CITY_FURNITURE_SEATS ids are unique and do not collide with SQUARE_BENCHES seats", () => {
  const squareSeats = seatsIn("city").filter((s) =>
    s.id.startsWith("square-bench-"),
  );
  assert.equal(squareSeats.length, SQUARE_BENCHES.length * 2);
  const allIds = [...seatsIn("city"), ...CITY_FURNITURE_SEATS].map((s) => s.id);
  assert.equal(new Set(allIds).size, allIds.length);
});

test("seatSolidsOf with groundHeightAt sets city baseY and topY = baseY + height", () => {
  const sample = CITY_FURNITURE_SEATS.find(
    (s) => groundHeightAt(s.at[0], s.at[1]) > 0,
  );
  assert.ok(sample, "expected at least one city seat on raised ground");
  const [solid] = seatSolidsOf([sample], groundHeightAt);
  assert.ok(solid);
  const expectedBase = groundHeightAt(sample.at[0], sample.at[1]);
  assert.equal(solid.role, "seat");
  assert.equal(solid.climbable, true);
  assert.equal(solid.seatId, sample.id);
  assert.ok(Math.abs(solid.baseY - expectedBase) < 1e-6);
  assert.ok(Math.abs(solid.topY - (expectedBase + sample.height)) < 1e-6);
});

test("withCityOpenApproach returns seats with valid arrays", () => {
  const citySeats = seatsIn("city");
  const adjusted = withCityOpenApproach(citySeats);
  assert.equal(adjusted.length, citySeats.length);
});
