// Hair pieces: the shipped anchors are well formed and cover every hairstyle
// on both bodies, a look's hair picks the right anchors (none under a hat or
// a head covering), every hair piece builds real geometry on the head, and a
// set skinned to the doll's bones merges and stays where it was built.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { Box3, Matrix4, Sphere, Vector3, type Bone } from "three";
import { GLTFLoader, MeshoptDecoder } from "three-stdlib";
import { piecesFor } from "../../../game/avatar/jewelry.ts";
import { HAIR_STYLES } from "../../../game/avatar/look.ts";
import { isBone } from "../../world/guards.ts";
import {
  hairAnchorKey,
  hairMeshes,
  hairPieceParts,
  isHairAnchorFile,
  readLibrary,
} from "./hairPieces.ts";
import { mergeGarments } from "./mergeGarments.ts";

const DOLL = new URL("../../../../public/models/doll/", import.meta.url);
const anchors: unknown = JSON.parse(
  readFileSync(new URL("hair-anchors.json", DOLL), "utf8"),
);
// salon styles wearing another style's model (HumanDoll's HAIR)
const WORN_AS: Record<string, string> = {
  "sleek-bob": "bob",
  "curl-cloud": "mid-curly",
};

test("the anchors file is valid and covers every hairstyle on both bodies", () => {
  assert.ok(isHairAnchorFile(anchors));
  for (const { id } of HAIR_STYLES) {
    if (["hijab", "head-wrap", "turban"].includes(id)) continue;
    for (const m of ["", "-m"]) {
      const key = id === "bald" ? `bald${m}` : `${WORN_AS[id] ?? id}${m}`;
      assert.ok(anchors.sets[key], `no anchors for ${key}`);
    }
  }
  assert.equal(
    isHairAnchorFile({ center: {}, sets: { x: { arc: [] } } }),
    false,
  );
  assert.equal(isHairAnchorFile(null), false);
  // a ponytail with no direction is rejected
  const set = anchors.sets.ponytail;
  assert.ok(set?.pony);
  const flat = { ...set, pony: { ...set.pony, axis: [0, 0, 0] } };
  assert.equal(
    isHairAnchorFile({ center: anchors.center, sets: { ponytail: flat } }),
    false,
  );
});

test("a look's hair picks its anchors; hats and head coverings take none", () => {
  assert.equal(
    hairAnchorKey("waves", "/models/doll/hair-waves-m.glb", "-m", false),
    "waves-m",
  );
  assert.equal(hairAnchorKey("bald", null, "", false), "bald");
  assert.equal(hairAnchorKey("bald", null, "", true), null); // in a hat
  assert.equal(hairAnchorKey("waves", null, "", true), null);
  assert.equal(
    hairAnchorKey("hijab", "/models/doll/hair-hijab.glb", "", false),
    null,
  );
});

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder());
const load = (file: string) =>
  loader.parseAsync(
    Uint8Array.from(readFileSync(new URL(file, DOLL))).buffer,
    "",
  );

test("a hair set skinned to the doll's bones merges and stays on her head", async () => {
  assert.ok(isHairAnchorFile(anchors));
  const lib = readLibrary((await load("hair-pieces.glb")).scene);
  // an earring's file carries the whole skeleton, at rest
  const { scene } = await load("jewelry-hoop-huge-l.glb");
  scene.updateMatrixWorld(true);
  const bones = new Map<string, Bone>();
  const restInverse = new Map<string, Matrix4>();
  scene.traverse((o) => {
    if (!isBone(o)) return;
    bones.set(o.name, o);
    restInverse.set(o.name, o.matrixWorld.clone().invert());
  });
  const built = hairMeshes(
    {
      worn: [
        { piece: "tiara", metal: "gold", stone: "ruby" },
        { piece: "scrunchie", metal: "gold", stone: "ruby" },
        { piece: "snap-clips", metal: "gold", stone: "ruby" },
      ],
      key: "ponytail",
      suffix: "",
      kit: { lib, anchors },
      restInverse,
    },
    bones,
  );
  assert.ok(built.length >= 3);
  const merged = mergeGarments(built);
  assert.ok(merged, "the hair parts merge into one mesh");
  const head = new Vector3(...(anchors.center[""] ?? []));
  const p = new Vector3();
  const count = merged.geometry.getAttribute("position").count;
  assert.equal(
    count,
    built.reduce(
      (n, b) => n + b.mesh.geometry.getAttribute("position").count,
      0,
    ),
  );
  assert.ok((merged.geometry.index?.count ?? 0) > 0, "it draws triangles");
  for (let i = 0; i < count; i += 7) {
    merged.getVertexPosition(i, p);
    assert.ok(p.distanceTo(head) < 0.3, `vertex ${i} is off her head`);
  }
});

test("every hair piece builds geometry on the head of a short and a long style", async () => {
  assert.ok(isHairAnchorFile(anchors));
  const { scene } = await load("hair-pieces.glb");
  const lib = readLibrary(scene);
  const center = anchors.center[""];
  assert.ok(center);
  const head = new Vector3(...center);
  for (const style of ["pixie", "ponytail", "afro", "bald"]) {
    const set = anchors.sets[style];
    assert.ok(set, style);
    for (const kind of ["crown", "hairBack", "hairSide"] as const)
      for (const { id } of piecesFor(kind)) {
        const parts = hairPieceParts(id, set, center, lib);
        assert.ok(parts.length, `${id} on ${style} built nothing`);
        const box = new Box3();
        for (const p of parts) {
          p.geometry.computeBoundingBox();
          if (p.geometry.boundingBox) box.union(p.geometry.boundingBox);
          assert.ok(p.geometry.getAttribute("normal"), `${id}: normals`);
        }
        // on the head, not lost at the origin or floating off it: every
        // corner of the box within reach (an afro reaches 0.2 m out)
        const sphere = box.getBoundingSphere(new Sphere());
        const far = sphere.center.distanceTo(head) + sphere.radius;
        assert.ok(far < 0.35, `${id} on ${style} reaches ${far.toFixed(2)} m`);
      }
  }
});

test("the wide headband faces out of the hair, so its outer side is drawn", async () => {
  assert.ok(isHairAnchorFile(anchors));
  const lib = readLibrary((await load("hair-pieces.glb")).scene);
  const center = anchors.center[""] ?? [];
  const head = new Vector3(...center);
  const set = anchors.sets.bald;
  assert.ok(set);
  // built face by face here (the tubes are three's own)
  for (const id of ["wide-headband"] as const) {
    let out = 0;
    for (const { geometry } of hairPieceParts(id, set, center, lib)) {
      const pos = geometry.getAttribute("position");
      const nrm = geometry.getAttribute("normal");
      const p = new Vector3();
      const n = new Vector3();
      for (let i = 0; i < pos.count; i++)
        out += n
          .fromBufferAttribute(nrm, i)
          .dot(p.fromBufferAttribute(pos, i).sub(head).normalize());
    }
    assert.ok(out > 0, `${id} faces into the head`);
  }
});
