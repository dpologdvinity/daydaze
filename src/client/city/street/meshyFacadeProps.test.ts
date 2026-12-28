// The Meshy props placed from the facade recipes (meshyFacadeProps.ts) and
// the live attachments hung per chunk (realFacade.ts chunkGeometry) are
// priced on top of the budget's own street props; caps are re-baselined in
// #1611 to match budget.ts after pricing real-city chunks, walk-in shells,
// signs, tree pits, curb ramps, outskirts, ground, and the player doll.
import assert from "node:assert/strict";
import test from "node:test";
import {
  lowTierCost,
  meshyStreetCost,
  MODEL_COST,
  streetPropModel,
} from "../../../game/city/budget.ts";
import { BUILDINGS, type Building } from "../../../game/city/layout.ts";
import {
  MESHY_TWINS,
  STREET_PROPS,
} from "../../../game/city/street/meshyStreet.ts";
import type { Vec2 } from "../../../game/core/walk.ts";
import {
  type Attachments,
  chunkGeometry,
  chunkKey,
} from "../buildings/realFacade.ts";
import { facadeStreetProps } from "./meshyFacadeProps.ts";

/** Collect every chunk's live facade attachments (same path as RealBuildings). */
function facadeAttachments(): Attachments {
  const byChunk = new Map<string, Building[]>();
  for (const b of BUILDINGS) {
    const key = chunkKey(b);
    const list = byChunk.get(key) ?? [];
    list.push(b);
    byChunk.set(key, list);
  }
  const ac: Attachments["ac"] = [];
  const escape: Attachments["escape"] = [];
  for (const list of byChunk.values()) {
    const out: Attachments = { ac: [], escape: [] };
    const geometry = chunkGeometry(list, out);
    geometry.dispose();
    ac.push(...out.ac);
    escape.push(...out.escape);
  }
  return { ac, escape };
}

const LIVE = facadeAttachments();
const FACADE = facadeStreetProps().map((p) =>
  p.live === "ac"
    ? { ...p, spots: LIVE.ac }
    : p.live === "escape"
      ? { ...p, spots: LIVE.escape }
      : p,
);

test("every facade prop the low tier draws has a costed model and spots (live included)", () => {
  for (const p of FACADE) {
    if (p.highOnly) continue;
    const model = streetPropModel(p);
    assert.ok(MODEL_COST[model], model);
    if (p.file !== "window-ac") assert.ok(MESHY_TWINS.has(p.file), p.file);
    assert.ok(p.spots.length > 0, p.file);
  }
});

test("the facade props (including live window ACs and fire escapes) keep the low tier inside its budget everywhere", () => {
  let worst: { tris: number; at: Vec2 } = { tris: 0, at: [0, 0] };
  let acSeen = false;
  let escapeSeen = false;
  for (let x = -432; x <= 432; x += 32)
    for (let z = -320; z <= 368; z += 32) {
      const at: Vec2 = [x, z];
      const props = meshyStreetCost(at, FACADE);
      if (props.byModel["meshy/street/window-ac"] > 0) acSeen = true;
      if (props.byModel["meshy/street/fire-escape-lo"] > 0) escapeSeen = true;
      const cost = lowTierCost(at, true, FACADE);
      assert.ok(cost.drawCalls <= 335, `${cost.drawCalls} draw calls at ${at}`);
      if (cost.triangles > worst.tris) worst = { tris: cost.triangles, at };
    }
  assert.ok(acSeen, "expected window-ac to be priced somewhere in the city");
  assert.ok(
    escapeSeen,
    "expected fire-escape-lo to be priced somewhere in the city",
  );
  assert.ok(worst.tris < 695_000, `${worst.tris} triangles at ${worst.at}`);
});

test("the Beachside vietnam-drinks-cart view prices the cart and stays within the interim low-tier baseline", () => {
  const at: Vec2 = [261, 276.8];
  const props = meshyStreetCost(at, [...STREET_PROPS, ...FACADE]);
  assert.ok(props.byModel["meshy/street/vietnam-drinks-cart-lo"] > 0);
  const cost = lowTierCost(at, true, FACADE);
  assert.ok(cost.drawCalls <= 270, `${cost.drawCalls} draw calls at ${at}`);
  assert.ok(cost.triangles < 420_000, `${cost.triangles} triangles at ${at}`);
});
