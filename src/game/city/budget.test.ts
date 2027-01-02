// The low tier's whole streamed city against the render budget: the plan
// with the architecture the low tier really draws, plus the street trees, the
// furniture and the park's undergrowth, each costed from its shipped GLB.
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { CHAT_GROUPS, nearestChatGroups } from "./crowd/chatGroups.ts";
import { CHAT_DOLLS, CHAT_RADIUS } from "./tuning.ts";
import { BUILDINGS, CITY_SPAWN } from "./layout.ts";
import { standInTriangles } from "./crowd/standIn.ts";
import {
  DREAM_KINDS,
  DREAM_LANDMARKS,
  type DreamSpot,
} from "./buildings/dream.ts";
import { DREAM_LANDMARK_COST } from "./buildings/dreamLandmarkCosts.generated.ts";
import { DREAM_MODEL_COST } from "./buildings/dreamCosts.generated.ts";
import {
  BODY_LO,
  LO_COST,
  PED_DOLL_CALLS,
  PED_DOLL_TRIS,
  dollCost,
} from "./crowd/streetLook.ts";
import { TRANSIT_MACHINES } from "./traffic/transit.ts";
import { PEDESTRIANS } from "./crowd/pedestrians.ts";
import { SHOES } from "../avatar/look.ts";
import { FAR_EYE_CALLS, FAR_EYE_TRIANGLES } from "../avatar/farEyes.ts";
import { garment, garmentAsset, decodeWear } from "../avatar/wardrobe.ts";
import { QUEUE_LOOKS, QUEUE_PERSON_TRIS } from "./crowd/queues.ts";
import { CROWD_BAKES, CROWD_TRIS, crowdUrl } from "../social/crowd.ts";
import {
  worstViewDreamTriangles,
  BAYS_CAMERA,
  baysWanted,
  liveCost,
  lowTierCost,
  meshyStreetCost,
  FAR_HAIR_TRIS,
  MODEL_COST,
  streetPropModel,
  modelsInBudget,
  NPC_DOLL_TRIS,
  parkedCost,
  planView,
  realCityCost,
  SEASON_MODEL,
  STATIC_CITY_LAYERS,
  trafficCost,
  treePitsCost,
  walkInShellsCost,
  WHEEL_TRIS,
  worstViewCircles,
} from "./budget.ts";
import { REAL_CITY_CHUNKS } from "./buildings/realCityCosts.generated.ts";
import { FACADE_RADIUS } from "./crowd/standIn.ts";
import { regulationPoles } from "./street/regulationPoles.ts";
import { streetSignCorners } from "./street/streetPoles.ts";
import { ROAD_NODES } from "./layout.ts";
import { BODY_KEYS, ROSTER_BODY } from "../driving/bodies.ts";
import { NEAR_BODY } from "./traffic/carDetail.ts";
import { PARKED_CARS, PARKED_RANGE } from "./street/dressing.ts";
import { LOW_RANGE, MESHY_TWINS, STREET_PROPS } from "./street/meshyStreet.ts";
import {
  WALK_INS,
  INDOOR_SIGHTLINE_RANGE,
  pointOutFrom,
} from "./buildings/walkIns.ts";
import type { Vec2 } from "../core/walk.ts";
import { vec2 } from "../core/typed.ts";

type Gltf = {
  meshes: {
    name?: string;
    primitives: { indices?: number; attributes: { POSITION: number } }[];
  }[];
  accessors: { count: number }[];
};
const isGltf = (v: unknown): v is Gltf =>
  typeof v === "object" &&
  v !== null &&
  "meshes" in v &&
  Array.isArray(v.meshes) &&
  "accessors" in v &&
  Array.isArray(v.accessors);

/** Triangles and primitives in a GLB, read from its JSON chunk. */
function glbCost(path: string, name?: string): { tris: number; parts: number } {
  const bytes = readFileSync(
    new URL(`../../../public/models/${path}.glb`, import.meta.url),
  );
  const length = bytes.readUInt32LE(12);
  const gltf: unknown = JSON.parse(bytes.subarray(20, 20 + length).toString());
  assert.ok(isGltf(gltf), path);
  let tris = 0;
  let parts = 0;
  for (const mesh of gltf.meshes) {
    if (name && mesh.name !== name) continue;
    for (const p of mesh.primitives) {
      parts += 1;
      const n = gltf.accessors[p.indices ?? p.attributes.POSITION]?.count ?? 0;
      tris += n / 3;
    }
  }
  return { tris: Math.round(tris), parts };
}

test("no hairstyle's far twin costs more than the street budget prices", () => {
  const twins = readdirSync(
    new URL("../../../public/models/doll/", import.meta.url),
  ).filter((f) => /^hair-.+-lo\.glb$/.test(f));
  assert.ok(twins.length > 100);
  for (const f of twins) {
    const { tris } = glbCost(`doll/${f.slice(0, -4)}`);
    assert.ok(tris <= FAR_HAIR_TRIS, `${f}: ${tris} triangles`);
  }
});

test("the budget's model costs match the shipped GLBs", () => {
  for (const path of modelsInBudget())
    assert.deepEqual(MODEL_COST[path], glbCost(path), path);
});

test("every dream family and its distant twin match generated costs and one draw call", () => {
  for (const kind of DREAM_KINDS)
    for (const far of [false, true]) {
      const name = `${kind}${far ? "-lo" : ""}`;
      assert.deepEqual(
        glbCost("city-dream/architecture", name),
        { tris: DREAM_MODEL_COST[kind][far ? "lo" : "tris"], parts: 1 },
        name,
      );
    }
});

test("the seasonal models' costs match the shipped GLBs", () => {
  for (const [path, cost] of Object.entries(SEASON_MODEL))
    assert.deepEqual(cost, glbCost(path), path);
});

/** A baked crowd file's path under public/models, as glbCost takes it. */
const crowdPath = (...a: Parameters<typeof crowdUrl>) =>
  crowdUrl(...a).replace(/^\/models\/(.*)\.glb$/, "$1");

test("every baked crowd person is one part, within its tier's triangles", () => {
  for (const { look, pose, tier } of CROWD_BAKES) {
    const cost = glbCost(crowdPath(look, pose, tier));
    assert.equal(cost.parts, 1, `${look}-${pose}-${tier}`);
    assert.ok(
      cost.tris <= CROWD_TRIS[tier],
      `${look}-${pose}-${tier}: ${cost.tris}`,
    );
  }
});

test("the queue people are no dearer than the budget says", () => {
  for (const look of QUEUE_LOOKS) {
    const cost = glbCost(crowdPath(look, "idle", "near"));
    assert.ok(cost.tris <= QUEUE_PERSON_TRIS, `${look}: ${cost.tris}`);
  }
});

// Low-tier target limits (tracked by #1629: merge WalkInShells proxy meshes,
// drop unused cityDream.set, and tighten real-city/live culling).
const LOW_TIER_TARGET = { drawCalls: 250, triangles: 600_000 } as const;

// Interim measured static baselines after merging WalkInShells proxy meshes
// and dropping unused cityDream.set (#1629). Kept separate from LOW_TIER_TARGET
// so regressions fail now and these ceilings tighten as follow-ups land.
// Measured peaks on the grids below (2026-12-28), so the headroom is visible:
//   street grid (32 m): 325 draw calls at [240, -256], 684,282 triangles at
//     [80, 0], against the 332 / 695k cap below;
//   overview grid (48 m): 312 draw calls at [48, 16], 810,263 triangles at
//     [144, 16], against the 320 / 820k cap below.
// Only the plan street at [-144, 0] (236 calls, 442,643 triangles) is held to
// LOW_TIER_TARGET itself; nothing on the grids is, until #1629 lands. A cap
// needs raising only when a real cost goes up: lower it in the same change
// whenever a cut brings a peak down.
const INTERIM_STREET_CAP = { drawCalls: 332, triangles: 695_000 } as const;
const INTERIM_OVERVIEW_CAP = { drawCalls: 320, triangles: 820_000 } as const;

test("wherever she stands, the low tier's city stays within the interim static baseline (target tracked in #1629)", () => {
  let worst = { tris: 0, at: vec2(0, 0) };
  for (let x = -432; x <= 432; x += 32)
    for (let z = -320; z <= 368; z += 32) {
      const at: Vec2 = [x, z];
      const cost = lowTierCost(at);
      assert.ok(
        cost.drawCalls <= INTERIM_STREET_CAP.drawCalls,
        `${cost.drawCalls} draw calls at ${at}`,
      );
      if (cost.triangles > worst.tris) worst = { tris: cost.triangles, at };
    }
  // the park, where the undergrowth is thickest
  const park = lowTierCost([228, -292]);
  assert.ok(
    park.triangles < INTERIM_STREET_CAP.triangles,
    `${park.triangles} triangles in the park`,
  );
  assert.ok(
    worst.tris < INTERIM_STREET_CAP.triangles,
    `${worst.tris} triangles at ${worst.at}`,
  );
});

test("pulled out to the overview, the low tier draws all loaded real-city chunks and yards within its interim baseline", () => {
  let worst = { tris: 0, at: vec2(0, 0) };
  for (let x = -432; x <= 432; x += 48)
    for (let z = -320; z <= 368; z += 48) {
      const at: Vec2 = [x, z];
      const cost = lowTierCost(at, false);
      assert.ok(
        cost.drawCalls <= INTERIM_OVERVIEW_CAP.drawCalls,
        `${cost.drawCalls} draw calls at ${at}`,
      );
      if (cost.triangles > worst.tris) worst = { tris: cost.triangles, at };
    }
  assert.ok(
    worst.tris < INTERIM_OVERVIEW_CAP.triangles,
    `${worst.tris} triangles at ${worst.at}`,
  );
  assert.ok(lowTierCost(CITY_SPAWN.position, false).planTriangles > 0);
});

test("the bays come in as the camera nears her and go as it pulls out to the overview, without flicker between", () => {
  // the overview (about 255 m out) and a street view
  assert.equal(baysWanted(255, true), false);
  assert.equal(baysWanted(30, false), true);
  // between the two edges it keeps what it had
  const mid = (BAYS_CAMERA.on + BAYS_CAMERA.off) / 2;
  assert.equal(baysWanted(mid, true), true);
  assert.equal(baysWanted(mid, false), false);
  assert.ok(BAYS_CAMERA.on < BAYS_CAMERA.off);
});

test("street-food downloads and nearby vendor costumes are included in the budget", () => {
  for (const model of [
    "vendors/truck",
    "vendors/cart",
    "doll/body-lo",
    "doll/hair-bob-lo",
    "doll/top-tee-lo",
    "doll/bottom-skinny-jeans-lo",
    "doll/shoes-platforms-lo",
  ]) {
    assert.ok(modelsInBudget().includes(model), model);
    assert.deepEqual(MODEL_COST[model], glbCost(model), model);
  }
  for (const at of [
    [254, -270],
    [246, -267.4],
    [262, -267.4],
    [-18, 15.6],
    [20, 15.6],
  ] satisfies Vec2[]) {
    const cost = lowTierCost(at);
    assert.ok(cost.triangles < 655_000, `${cost.triangles} at ${at}`);
    assert.ok(cost.drawCalls <= 350, `${cost.drawCalls} at ${at}`);
  }
});

test("the park's zoomed-out view prices its walkers, wildlife and dogs, and stays within the interim baseline", () => {
  // the street-food stop, where the camera pulled out sees the whole lawn
  const at: Vec2 = [254, -264];
  const priced: string[] = [];
  const live = liveCost(at, (model) => priced.push(model));
  assert.ok(live.triangles > 0, "walkers and the crowd are priced");
  for (const kind of ["deer", "rabbit", "fox", "labrador", "husky", "shibainu"])
    assert.ok(priced.includes(`animals/${kind}`), `${kind} is priced`);
  // the band shell stands 24 m away: its stage, chairs, instruments and band
  for (const model of ["park/band-shell", "park/lawn-chair", "park/band-stand"])
    assert.ok(priced.includes(model), `${model} is priced`);
  const cost = lowTierCost(at);
  assert.ok(
    cost.triangles >=
      (cost.parts.plan ?? 0) + (cost.parts["real city"] ?? 0) + live.triangles,
    "the total includes the live people and animals",
  );
  assert.ok(cost.triangles < 625_000, `${cost.triangles} triangles`);
  assert.ok(cost.drawCalls <= 345, `${cost.drawCalls} draw calls`);
});

// [-144, 0] is a plan street that meets the real target, not the grid's peak
// (those are the interim caps above), so this guards that one spot from drift.
test("the plan street at [-144, 0] still meets LOW_TIER_TARGET", () => {
  const cost = lowTierCost([-144, 0]);
  assert.ok(
    cost.drawCalls <= LOW_TIER_TARGET.drawCalls,
    `${cost.drawCalls} draw calls`,
  );
  assert.ok(
    cost.triangles < LOW_TIER_TARGET.triangles,
    `${cost.triangles} triangles`,
  );
});

test("traffic is priced from the shipped car bodies, more on a road than on a lawn", () => {
  // every body (near for the player's car, -lo for traffic) is in the budget
  for (const key of BODY_KEYS)
    for (const path of [`cars/${key}`, `cars/${key}-lo`])
      assert.ok(modelsInBudget().includes(path), path);
  // a distance twin is under 3,000 triangles, a near model under 12,000
  for (const key of BODY_KEYS) {
    assert.ok(MODEL_COST[`cars/${key}-lo`].tris <= 3000, key);
    assert.ok(MODEL_COST[`cars/${key}`].tris <= 12000, key);
  }
  const lawn: Vec2 = [254, -264];
  const crossing: Vec2 = [-144, 0];
  const onLawn = trafficCost(lawn);
  const onRoad = trafficCost(crossing);
  assert.ok(onRoad.triangles > onLawn.triangles);
  // at the wheel: the dearest road car's near model is in the road price
  const dearestOwn = Math.max(
    ...Object.values(ROSTER_BODY).map((k) => MODEL_COST[`cars/${k}`].tris),
  );
  assert.ok(onRoad.triangles >= dearestOwn);
  assert.ok(onLawn.triangles < dearestOwn);
});

// Interim park-gate baseline (updated in #1629 after merging WalkInShells
// proxies): measured exact is 314 calls / 608,986 tris, and the surrounding
// fine grid peaks at 335 calls / 650,732 tris with conservative chunk radii.
const INTERIM_GATE_CAP = 665_000;

test("the park gate, the dearest low-tier view, stays within its interim baseline", () => {
  const gate = lowTierCost([254, -270]);
  assert.ok(gate.triangles <= INTERIM_GATE_CAP, `${gate.triangles} triangles`);
  assert.ok(gate.drawCalls <= 327, `${gate.drawCalls} draw calls`);
  // and every spot around it, on a fine grid (the dearest is a step off the gate)
  for (let x = 200; x <= 300; x += 8)
    for (let z = -320; z <= -230; z += 8) {
      const { triangles, drawCalls } = lowTierCost([x, z]);
      assert.ok(
        triangles <= INTERIM_GATE_CAP,
        `${triangles} triangles at ${x},${z}`,
      );
      assert.ok(drawCalls <= 347, `${drawCalls} draw calls at ${x},${z}`);
    }
});

test("the sidewalk chat dolls are priced at the spawn, and none stand near the dearest views", () => {
  const people = nearestChatGroups(
    CITY_SPAWN.position,
    CHAT_RADIUS.low,
    CHAT_DOLLS.low,
  ).reduce((n, i) => n + (CHAT_GROUPS[i]?.looks.length ?? 0), 0);
  assert.ok(people >= 2 && people <= CHAT_DOLLS.low);
  const live = liveCost(CITY_SPAWN.position, () => {});
  assert.ok(live.triangles >= people * NPC_DOLL_TRIS, `${live.triangles}`);
  assert.ok(live.drawCalls >= people * 6);
  // the park gate and the park itself (the worst low-tier views) have no chat
  // dolls to add: the low tier draws groups only within CHAT_RADIUS.low and none are that near
  for (const at of [
    [254, -270],
    [228, -292],
  ] as const)
    assert.deepEqual(nearestChatGroups(at, CHAT_RADIUS.low, 5), [], `${at}`);
});

test("textured landmarks are priced from their shipped near and far meshes", () => {
  for (const kind of DREAM_LANDMARKS)
    for (const far of [false, true]) {
      const cost = DREAM_LANDMARK_COST[kind];
      const actual = glbCost(`city-dream/${kind}${far ? "-lo" : ""}`);
      assert.deepEqual(
        actual,
        {
          tris: far ? cost.lo : cost.tris,
          parts: far ? cost.loParts : cost.parts,
        },
        kind,
      );
    }
  // A one-off model replaces its base family, rather than adding both costs.
  const spot: DreamSpot = {
    id: "test",
    kind: "palazzo",
    landmark: "palace",
    far: false,
    x: 0,
    y: 0,
    z: 0,
    sx: 1,
    sy: 1,
    sz: 1,
    yaw: 0,
    color: "#ffffff",
  };
  assert.equal(
    worstViewDreamTriangles([spot], [0, 0]),
    DREAM_LANDMARK_COST.palace.tris,
  );
});

test("distant landmark roofs retain the detailed skyline height", () => {
  const raw: unknown = JSON.parse(
    readFileSync(
      new URL(
        "../../../public/models/city-dream/landmarks.generated.json",
        import.meta.url,
      ),
      "utf8",
    ),
  );
  type Detail = { bounds: { max: number[] } };
  type Entry = { near: Detail; far: Detail };
  const isDetail = (v: unknown): v is Detail =>
    typeof v === "object" &&
    v !== null &&
    "bounds" in v &&
    typeof v.bounds === "object" &&
    v.bounds !== null &&
    "max" in v.bounds &&
    Array.isArray(v.bounds.max);
  const isEntry = (v: unknown): v is Entry =>
    typeof v === "object" &&
    v !== null &&
    "near" in v &&
    isDetail(v.near) &&
    "far" in v &&
    isDetail(v.far);
  assert.ok(typeof raw === "object" && raw !== null);
  const metadata = new Map<string, unknown>(Object.entries(raw));
  for (const kind of DREAM_LANDMARKS) {
    const entry = metadata.get(kind);
    assert.ok(isEntry(entry), kind);
    assert.ok(
      Math.abs(entry.near.bounds.max[1] - entry.far.bounds.max[1]) < 0.3,
      `${kind} loses its roof or spire when switching detail`,
    );
  }
});

test("a pedestrian's far-twin costs are the shipped files' (the larger of her and his)", () => {
  assert.ok(Object.keys(LO_COST).length > 150);
  const bodies = ["body-lo", "body-m-lo"].map((f) => glbCost(`doll/${f}`));
  assert.deepEqual(
    {
      tris: Math.max(...bodies.map((b) => b.tris)) + FAR_EYE_TRIANGLES,
      parts: 1 + FAR_EYE_CALLS,
    },
    BODY_LO,
  );
  for (const [key, cost] of Object.entries(LO_COST)) {
    const [kind = "", id = ""] = key.split(":");
    const g = garment(id);
    const model =
      kind === "hair" || kind === "shoes"
        ? `${kind}-${id}`
        : g && g.slot === kind
          ? garmentAsset(g.slot, g.id).model
          : "";
    assert.notEqual(model, "", key);
    const files = ["-lo", "-m-lo"].map((s) => glbCost(`doll/${model}${s}`));
    assert.deepEqual(
      cost,
      {
        tris: Math.max(...files.map((f) => f.tris)),
        parts: Math.max(...files.map((f) => f.parts)),
      },
      key,
    );
  }
});

test("a sundress pedestrian's budget includes the fitted shorts lining", () => {
  const dress = glbCost("doll/dress-sundress-m-lo");
  const lining = glbCost("doll/bottom-bikini-bottom-one-m-lo");
  const shoes = LO_COST["shoes:sneakers"];
  assert.ok(shoes);
  assert.deepEqual(
    dollCost(
      "bald",
      { dress: { id: "sundress", color: "#736280" } },
      "sneakers",
    ),
    {
      tris: BODY_LO.tris + dress.tris + lining.tris + shoes.tris,
      parts: BODY_LO.parts + dress.parts + lining.parts + shoes.parts,
    },
  );
});

test("every pedestrian's doll fits the per-walker cap the low tier's budget prices", () => {
  for (const [i, p] of PEDESTRIANS.entries()) {
    const wear = decodeWear(p.look.wear);
    assert.ok(wear, `pedestrian ${i}`);
    const shoes = SHOES.find((s) => s.id === p.look.shoes)?.id ?? "sneakers";
    const cost = dollCost(p.look.hairStyle, wear, shoes);
    assert.ok(cost.tris <= PED_DOLL_TRIS, `${i}: ${cost.tris} triangles`);
    assert.ok(cost.parts <= PED_DOLL_CALLS, `${i}: ${cost.parts} draw calls`);
  }
});

test("the low tier prices the far stand-in: every building's massing across its sectors", () => {
  const cost = lowTierCost(CITY_SPAWN.position);
  assert.equal(cost.parts.standIn, standInTriangles(BUILDINGS));
  assert.ok(cost.parts.standIn > 0);
});

test("a kerb car in low-tier range is priced as its full body; past range it drops to zero", () => {
  const car = PARKED_CARS.find((c) => !c.lot);
  assert.ok(car);
  const full = MODEL_COST[`cars/${car.body}`].tris + 3 * WHEEL_TRIS.near;
  const twin = MODEL_COST[`cars/${car.body}-lo`].tris + 3 * WHEEL_TRIS.lo;
  const beside = parkedCost([car.x, car.z + 1]);
  assert.ok(beside.triangles >= full, `${beside.triangles} < ${full}`);
  assert.ok(NEAR_BODY.low >= PARKED_RANGE.low);
  // far outside every kerb car's low-tier range
  const away = parkedCost([car.x, car.z + 500]);
  assert.equal(away.triangles, 0);
  assert.ok(twin < full);
});

const STREET_DIR = new URL(
  "../../../public/models/meshy/street/",
  import.meta.url,
);

test("the fruit-stand distance mesh retains its canopy supports and produce detail", () => {
  const low = glbCost("meshy/street/fruit-stand-lo");
  // The visually reviewed LOD needs enough geometry to retain its poles,
  // scalloped awning and fruit. The previous 359-triangle mesh lost them.
  assert.ok(low.tris >= 1500 && low.tris <= 1800, `${low.tris} triangles`);
  assert.equal(low.parts, 1);
});

test("MESHY_TWINS lists exactly the -lo twins shipped, each far lighter than its model", () => {
  const files = readdirSync(STREET_DIR)
    .filter((f) => f.endsWith("-lo.glb"))
    .map((f) => f.replace("-lo.glb", ""));
  // gas pumps, hydrants and the subway entrance are not MeshyStreet props
  const used = files.filter(
    (f) => !["gas-pump", "hydrant", "subway-entrance"].includes(f),
  );
  assert.deepEqual([...MESHY_TWINS].sort(), used.sort());
  // Food scans and displays need extra geometry for recognizable ingredients
  // on Performance. The full city grid still enforces the overall budget.
  const detailedDisplays = new Set([
    "vendor-bakery-case",
    "vendor-bento",
    "vendor-bread-rack",
    "vendor-croissant-tray",
    "vendor-fruit-crate",
    "vendor-market-scan",
    "vendor-pepperoni-pizza",
    "vendor-sushi-plates",
    "vendor-vegetable-rack",
  ]);
  // Larger vendor silhouettes need enough geometry for their curved canopies,
  // wheels and body panels. Their atlases keep the draw-call count small.
  const detailedVendors = new Set([
    "coffee-cart",
    "kokorec-cart",
    "icecream-van",
  ]);
  for (const name of MESHY_TWINS) {
    const lo = glbCost(`meshy/street/${name}-lo`);
    const full = glbCost(`meshy/street/${name}`);
    // The large food truck retains its source material factors and curved
    // body panels. The tricycle keeps wheel spokes and its food pile readable.
    const cap =
      name === "sketchfab-food-truck"
        ? 84000
        : name === "panipuri-cart"
          ? 10000
          : detailedDisplays.has(name)
            ? 7000
            : detailedVendors.has(name)
              ? 4500
              : 1800;
    assert.ok(lo.tris <= cap, `${name}-lo: ${lo.tris}`);
    assert.ok(lo.tris < full.tris, name);
    assert.ok(lo.parts <= full.parts, name);
  }
});

test("the beach's Meshy street props are priced and the beach stays in budget (the unpriced props drew 2.9M triangles)", () => {
  const beach: Vec2 = [24, 290];
  const priced = meshyStreetCost(beach);
  assert.ok(priced.triangles > 0);
  const cost = lowTierCost(beach);
  assert.equal(cost.parts["meshy street"], priced.triangles);
  assert.ok(cost.triangles < 600_000, `${cost.triangles}`);
});

test("the Meshy street props are priced per spot in range, twin triangles each", () => {
  const spot = { x: 0, y: 0, z: 0, yaw: 0 };
  const props = [
    {
      file: "cobra-light",
      height: 9,
      spots: [spot, spot, { ...spot, x: LOW_RANGE + 1 }],
    },
    { file: "cobra-light", height: 9, spots: [spot], highOnly: true },
  ];
  const lo = MODEL_COST["meshy/street/cobra-light-lo"];
  assert.ok(lo);
  assert.deepEqual(meshyStreetCost([0, 0], props), {
    drawCalls: lo.parts,
    triangles: 2 * lo.tris,
    byModel: { "meshy/street/cobra-light-lo": 2 * lo.tris },
  });
  // a model with no twin costs its own triangles
  const rack = MODEL_COST["meshy/street/post-mailbox"];
  assert.ok(rack);
  assert.equal(
    meshyStreetCost(
      [0, 0],
      [{ file: "post-mailbox", height: 1, spots: [spot] }],
    ).triangles,
    rack.tris,
  );
});

test("every street prop the low tier draws has a costed model", () => {
  for (const p of STREET_PROPS) {
    if (p.highOnly || p.live) continue;
    const model = streetPropModel(p);
    assert.ok(MODEL_COST[model], model);
  }
});

test("live facade props (window-ac, fire-escape) are priced from their attached spots", () => {
  const spot = { x: 0, y: 2, z: 0, yaw: 0 };
  const far = { x: LOW_RANGE + 1, y: 2, z: 0, yaw: 0 };
  const empty = meshyStreetCost(
    [0, 0],
    [
      { file: "window-ac", height: 0.42, spots: [], live: "ac" },
      { file: "fire-escape", height: 3.6, spots: [], live: "escape" },
    ],
  );
  assert.deepEqual(empty, { drawCalls: 0, triangles: 0, byModel: {} });

  const ac = MODEL_COST["meshy/street/window-ac"];
  const esc = MODEL_COST["meshy/street/fire-escape-lo"];
  assert.ok(ac, "window-ac cost");
  assert.ok(esc, "fire-escape-lo cost");
  const priced = meshyStreetCost(
    [0, 0],
    [
      { file: "window-ac", height: 0.42, spots: [spot, spot, far], live: "ac" },
      {
        file: "fire-escape",
        height: 3.6,
        spots: [spot, far],
        live: "escape",
        lift: -2.6,
      },
    ],
  );
  assert.deepEqual(priced, {
    drawCalls: ac.parts + esc.parts,
    triangles: 2 * ac.tris + esc.tris,
    byModel: {
      "meshy/street/window-ac": 2 * ac.tris,
      "meshy/street/fire-escape-lo": esc.tris,
    },
  });
});

test("full-detail transit fixtures fit the interim low-tier baseline when the player is nearby", () => {
  for (const fixture of TRANSIT_MACHINES) {
    const cost = lowTierCost(fixture.at);
    assert.ok(
      cost.drawCalls <= 290,
      `${fixture.kind}: ${cost.drawCalls} draws`,
    );
    assert.ok(
      cost.triangles < 580_000,
      `${fixture.kind}: ${cost.triangles} triangles`,
    );
  }
});

test("inside a walk-in, the low tier drops occluded city layers while preserving front sightlines and outside views", () => {
  const pulse = WALK_INS.find((w) => w.venue === "pulse");
  assert.ok(pulse);
  const insideAt = pointOutFrom(pulse, -3);
  const inside = lowTierCost(insideAt);
  const door = lowTierCost(pointOutFrom(pulse, 0.5));
  // occluded layers drop to zero inside and remain active at the doorway
  assert.equal(inside.parts.standIn, 0);
  assert.equal(inside.parts.season, 0);
  assert.equal(inside.parts.ships ?? 0, 0);
  assert.ok(door.parts.standIn > 0);
  assert.ok(door.parts.season > 0);
  assert.ok((door.parts.ships ?? 0) > 0);
  // front-hemisphere layers shrink inside while keeping visible items outside
  assert.ok(inside.parts.queues > 0 && inside.parts.queues < door.parts.queues);
  assert.ok(inside.parts.kerb > 0 && inside.parts.kerb < door.parts.kerb);
  assert.ok(inside.parts.live > 0 && inside.parts.live < door.parts.live);
  assert.ok(inside.drawCalls < door.drawCalls);
  assert.ok(inside.triangles < door.triangles);
  // overview mode never applies indoor walk-in culling
  const overview = lowTierCost(insideAt, false);
  assert.ok(overview.parts.standIn > 0);
  assert.ok(overview.parts.season > 0);

  // park actors are culled inside a park-adjacent venue (aquarium)
  const aquarium = WALK_INS.find((w) => w.venue === "aquarium");
  assert.ok(aquarium);
  const aqAt = pointOutFrom(aquarium, -3);
  const outdoorModels: string[] = [];
  const indoorModels: string[] = [];
  liveCost(aqAt, (m) => outdoorModels.push(m), false);
  liveCost(aqAt, (m) => indoorModels.push(m), true);
  assert.ok(outdoorModels.includes("park/band-shell"));
  assert.ok(!indoorModels.includes("park/band-shell"));
  assert.ok(!indoorModels.some((m) => m.startsWith("animals/")));

  // meshyStreetCost retains front-side spots within range and drops behind/far
  const [fx, fz] = pointOutFrom(pulse, 4);
  const [bx, bz] = pointOutFrom(pulse, -4);
  const [farX, farZ] = pointOutFrom(pulse, INDOOR_SIGHTLINE_RANGE + 5);
  const props = [
    {
      file: "cobra-light",
      height: 9,
      spots: [
        { x: fx, y: 0, z: fz, yaw: 0 },
        { x: bx, y: 0, z: bz, yaw: 0 },
        { x: farX, y: 0, z: farZ, yaw: 0 },
      ],
    },
  ];
  assert.equal(
    meshyStreetCost(insideAt, props, null).triangles,
    3 * MODEL_COST["meshy/street/cobra-light-lo"].tris,
  );
  assert.equal(
    meshyStreetCost(insideAt, props, pulse).triangles,
    MODEL_COST["meshy/street/cobra-light-lo"].tris,
  );
});

test("realCityCost prices real-city chunks in FACADE_RADIUS.low and replaces unrendered dream in lowTierCost", () => {
  const at = CITY_SPAWN.position;
  const near = REAL_CITY_CHUNKS.filter(
    (c) => Math.hypot(c.cx - at[0], c.cz - at[1]) < FACADE_RADIUS.low,
  );
  assert.ok(near.length > 0);
  const overview = realCityCost(at, true);
  assert.equal(
    overview.drawCalls,
    near.reduce((n, c) => n + c.calls, 0),
  );
  assert.equal(
    overview.triangles,
    near.reduce((n, c) => n + c.tris, 0),
  );
  const street = realCityCost(at, false);
  assert.ok(street.drawCalls > 0 && street.drawCalls <= overview.drawCalls);
  assert.ok(street.triangles > 0 && street.triangles <= overview.triangles);
  const cost = lowTierCost(at);
  assert.equal(cost.parts["real city"], street.triangles);
  assert.equal(cost.parts.dream, undefined);
  assert.equal(lowTierCost(at, false).parts["real city"], overview.triangles);
});

test("worstViewCircles counts an extended chunk whose center is outside the 120° wedge when its bounds intersect the edge", () => {
  // Two chunks 130° apart (> 120° wedge) at distance 100 from origin:
  // with zero radius only one fits in a 120° wedge; with radius 25 the second
  // chunk's bounding circle reaches past the 120° boundary into the same wedge.
  const angle = (130 * Math.PI) / 180;
  const x2 = Math.cos(angle) * 100;
  const z2 = Math.sin(angle) * 100;
  assert.equal(
    worstViewCircles(
      [
        { x: 100, z: 0, radius: 0, cost: 10 },
        { x: x2, z: z2, radius: 0, cost: 20 },
      ],
      [0, 0],
    ),
    20,
  );
  assert.equal(
    worstViewCircles(
      [
        { x: 100, z: 0, radius: 0, cost: 10 },
        { x: x2, z: z2, radius: 25, cost: 20 },
      ],
      [0, 0],
    ),
    30,
  );
  // A chunk whose bounding circle encloses the player is always counted.
  assert.equal(
    worstViewCircles(
      [
        { x: 100, z: 0, radius: 0, cost: 10 },
        { x: -30, z: 0, radius: 45, cost: 50 },
      ],
      [0, 0],
    ),
    60,
  );
  // Wrap-around across the ±π seam still pairs both circles in one wedge.
  const seam = (170 * Math.PI) / 180;
  assert.equal(
    worstViewCircles(
      [
        {
          x: Math.cos(seam) * 100,
          z: Math.sin(seam) * 100,
          radius: 15,
          cost: 7,
        },
        {
          x: Math.cos(-seam) * 100,
          z: Math.sin(-seam) * 100,
          radius: 15,
          cost: 11,
        },
      ],
      [0, 0],
    ),
    18,
  );
});

test("walkInShellsCost prices merged shell meshes plus one merged proxy mesh", () => {
  const at = CITY_SPAWN.position;
  const overview = walkInShellsCost(at, true);
  const street = walkInShellsCost(at, false);
  assert.equal(overview.drawCalls, 7);
  assert.equal(street.drawCalls, 7);
  assert.equal(street.triangles, overview.triangles);
  assert.ok(street.triangles > 0);
  const cost = lowTierCost(at);
  assert.equal(cost.parts["walk-in shells"], street.triangles);
});

test("static city layers (signs, tree pits, curb ramps, outskirts, ground, player doll) match renderer draw rules", () => {
  assert.deepEqual(STATIC_CITY_LAYERS["regulation-signs"], {
    drawCalls: 2,
    triangles: regulationPoles().length * 36,
  });
  assert.deepEqual(STATIC_CITY_LAYERS["street-signs"], {
    drawCalls: 2,
    triangles: streetSignCorners().length * 40,
  });
  assert.deepEqual(STATIC_CITY_LAYERS["curb-ramps"], {
    drawCalls: 1,
    triangles: ROAD_NODES.length * 4 * 12,
  });
  assert.deepEqual(STATIC_CITY_LAYERS["city-outskirts"], {
    drawCalls: 1,
    triangles: 6,
  });
  assert.deepEqual(STATIC_CITY_LAYERS["city-ground"], {
    drawCalls: 1,
    triangles: 2,
  });
  assert.deepEqual(STATIC_CITY_LAYERS["player-doll"], {
    drawCalls: 6,
    triangles: 6427,
  });
  assert.deepEqual(treePitsCost(0), { drawCalls: 0, triangles: 0 });
  assert.deepEqual(treePitsCost(10), { drawCalls: 3, triangles: 1680 });
  assert.deepEqual(treePitsCost(2000), { drawCalls: 3, triangles: 1024 * 168 });

  const at = CITY_SPAWN.position;
  const plan = planView(at, "low", true);
  const cost = lowTierCost(at);
  for (const [name, layer] of Object.entries(STATIC_CITY_LAYERS))
    assert.equal(cost.parts[name], layer.triangles, name);
  assert.equal(
    cost.parts["tree-pits"],
    treePitsCost(plan.trees.length).triangles,
  );
});
