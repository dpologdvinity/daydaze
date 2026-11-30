// Hair pieces: the shipped anchors are well formed and cover every hairstyle
// on both bodies, a look's hair picks the right anchors (none under a hat or
// a head covering), and every hair piece builds real geometry on the head.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { Box3, Vector3 } from "three";
import { GLTFLoader, MeshoptDecoder } from "three-stdlib";
import { piecesFor } from "../../../game/jewelry.ts";
import { HAIR_STYLES } from "../../../game/look.ts";
import {
  hairAnchorKey,
  hairPieceParts,
  isHairAnchorFile,
  readLibrary,
} from "./hairPieces.ts";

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
});

test("a look's hair picks its anchors; hats and head coverings take none", () => {
  assert.equal(
    hairAnchorKey("waves", "/models/doll/hair-waves-m.glb", "-m"),
    "waves-m",
  );
  assert.equal(hairAnchorKey("bald", null, ""), "bald");
  assert.equal(hairAnchorKey("waves", null, ""), null); // under a hat
  assert.equal(hairAnchorKey("hijab", "/models/doll/hair-hijab.glb", ""), null);
});

test("every hair piece builds geometry on the head of a short and a long style", async () => {
  assert.ok(isHairAnchorFile(anchors));
  const bytes = Uint8Array.from(readFileSync(new URL("hair-pieces.glb", DOLL)));
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder());
  const { scene } = await loader.parseAsync(bytes.buffer, "");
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
        // on the head, not lost at the origin or floating off it
        const far = Math.max(
          box.min.distanceTo(head),
          box.max.distanceTo(head),
        );
        assert.ok(far < 0.3, `${id} on ${style} reaches ${far.toFixed(2)} m`);
      }
  }
});
