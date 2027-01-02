// Every jewelry piece has a fitted, skinned model for each side it can be worn
// on, for both dolls, and every part of it has a role the client can color:
// a piece that loads nothing, or shows in a stray color, can't ship. A full
// set's parts also merge into one mesh per bucket, as WornJewelry does, and
// the hair piece library's parts are colorable too.
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { Skeleton, type Bone } from "three";
import { GLTFLoader, MeshoptDecoder } from "three-stdlib";
import { JEWELRY_SLOTS, piecesFor } from "../../../game/avatar/jewelry.ts";
import { isBone, isSkinnedMesh } from "../../world/guards.ts";
import { HAIR_KINDS, jewelryUrl, partTint } from "./jewelryParts.ts";
import { mergeGarments, type Piece } from "./mergeGarments.ts";

/** A GLB's JSON chunk, as far as this test reads it. */
type Doc = {
  materials?: { name?: string }[];
  skins?: unknown[];
  nodes?: { mesh?: number; skin?: number }[];
  meshes?: {
    primitives: { material?: number }[];
    extras?: { targetNames?: string[] };
  }[];
};

const isDoc = (v: unknown): v is Doc => typeof v === "object" && v !== null;

function readDoc(path: URL): Doc {
  const glb = readFileSync(path);
  const length = glb.readUInt32LE(12);
  const json: unknown = JSON.parse(glb.subarray(20, 20 + length).toString());
  assert.ok(isDoc(json));
  return json;
}

test("every piece has a skinned model per side for both dolls, all parts colorable", () => {
  const seen = new Set<string>();
  // hair pieces are built on the hairstyle from hair-pieces.glb instead
  for (const slot of JEWELRY_SLOTS.filter((s) => !HAIR_KINDS.has(s.kind)))
    for (const piece of piecesFor(slot.kind))
      for (const suffix of ["", "-m"])
        for (const realistic of [false, true]) {
          const url = jewelryUrl(piece.id, slot.id, suffix, realistic);
          if (seen.has(url)) continue;
          seen.add(url);
          const path = new URL(`../../../../public${url}`, import.meta.url);
          assert.ok(existsSync(path), `missing ${url}`);
          const doc = readDoc(path);
          // a node must draw a mesh with a skin, and every part of every
          // drawn mesh must name a role the client colors
          const drawn = (doc.nodes ?? []).filter(
            (n) => n.mesh !== undefined && n.skin !== undefined,
          );
          assert.ok(drawn.length, `${url} has no skinned mesh`);
          for (const node of drawn) {
            const mesh = doc.meshes?.[node.mesh ?? -1];
            assert.ok(mesh?.primitives.length, `${url}: empty mesh`);
            for (const prim of mesh.primitives) {
              const name = doc.materials?.[prim.material ?? -1]?.name ?? "";
              assert.ok(
                partTint(name, "gold", "diamond"),
                `${url}: part "${name}" has no role`,
              );
            }
          }
        }
});

test("every fitted neck and wrist model carries its clothing clearance targets", () => {
  const urls = new Set<string>();
  for (const slot of JEWELRY_SLOTS) {
    if (
      slot.kind !== "necklace" &&
      slot.kind !== "collar" &&
      slot.kind !== "wrist"
    )
      continue;
    const keys =
      slot.kind === "wrist" ? ["over_sleeve"] : ["over_top", "over_outer"];
    for (const piece of piecesFor(slot.kind))
      for (const suffix of ["", "-m"])
        for (const realistic of [false, true]) {
          const url = jewelryUrl(piece.id, slot.id, suffix, realistic);
          if (urls.has(url)) continue;
          urls.add(url);
          const doc = readDoc(
            new URL(`../../../../public${url}`, import.meta.url),
          );
          for (const mesh of doc.meshes ?? [])
            for (const key of keys)
              assert.ok(
                mesh.extras?.targetNames?.includes(key),
                `${url}: no ${key} morph`,
              );
        }
  }
});

test("every part of the hair piece library has a role the client colors", () => {
  const doc = readDoc(
    new URL("../../../../public/models/doll/hair-pieces.glb", import.meta.url),
  );
  assert.ok(doc.materials?.length);
  for (const { name = "" } of doc.materials)
    assert.ok(partTint(name, "gold", "ruby"), `part "${name}" has no role`);
});

test("a full set's parts re-bind to one skeleton and merge per bucket", async () => {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder());
  const files = [
    "jewelry-hoop-large-l",
    "jewelry-cuban",
    "jewelry-name-plate",
    "jewelry-watch-classic-l",
    "jewelry-every-finger-r",
    "jewelry-chain-anklet-l",
  ];
  // the first file's bones stand in for the doll's
  const bones = new Map<string, Bone>();
  const byBucket = new Map<string, Piece[]>();
  let vertices = 0;
  for (const name of files) {
    const bytes = Uint8Array.from(
      readFileSync(
        new URL(`../../../../public/models/doll/${name}.glb`, import.meta.url),
      ),
    );
    const { scene } = await loader.parseAsync(bytes.buffer, "");
    scene.updateMatrixWorld(true);
    scene.traverse((o) => {
      if (isBone(o) && !bones.has(o.name)) bones.set(o.name, o);
    });
    let parts = 0;
    scene.traverse((o) => {
      if (!isSkinnedMesh(o) || Array.isArray(o.material)) return;
      parts++;
      const tint = partTint(o.material.name, "gold", "diamond");
      assert.ok(tint, `${name}: ${o.material.name}`);
      const mesh = o.clone();
      mesh.bind(
        new Skeleton(
          o.skeleton.bones.map((b) => bones.get(b.name) ?? b),
          o.skeleton.boneInverses,
        ),
        o.bindMatrix,
      );
      vertices += mesh.geometry.getAttribute("position").count;
      const list = byBucket.get(tint.bucket) ?? [];
      list.push({ mesh, color: tint.color });
      byBucket.set(tint.bucket, list);
    });
    assert.ok(parts > 0, `${name} gave the merge nothing`);
  }
  let merged = 0;
  for (const [bucket, pieces] of byBucket) {
    const mesh = mergeGarments(pieces);
    assert.ok(mesh, `${bucket} did not merge`);
    merged += mesh.geometry.getAttribute("position").count;
  }
  assert.equal(merged, vertices);
  assert.ok(byBucket.size <= 4);
});
