// Render-resource contracts for the festival kits, without a WebGL context.
import assert from "node:assert/strict";
import { test } from "node:test";
import * as THREE from "three";
import { FESTIVAL_SITES } from "../../../game/events/festivals/decor.ts";
import { fixturePieces } from "../../../game/events/festivals/fixturePieces.ts";
import { disposeInstanced } from "../dispose.ts";
import { buildFestivalMeshes } from "./festivalMeshes.ts";
import { festivalAudioCue } from "./festivalAudio.ts";

test("each detail tier batches every fixture, respects a small draw/triangle budget, and releases its owned buffers", () => {
  for (const detail of ["low", "high"] as const)
    for (const site of FESTIVAL_SITES) {
      const meshes = buildFestivalMeshes(site, detail);
      assert.equal(
        meshes.reduce((n, m) => n + m.count, 0),
        fixturePieces(site, detail).length,
      );
      assert.ok(meshes.length + (site.sign ? 1 : 0) <= 6);
      const triangles = meshes.reduce(
        (sum, mesh) =>
          sum +
          ((mesh.geometry.index?.count ??
            mesh.geometry.attributes.position.count) /
            3) *
            mesh.count,
        0,
      );
      assert.ok(
        triangles < (detail === "low" ? 3000 : 10000),
        `${site.id}: ${triangles}`,
      );
      let disposed = 0;
      for (const mesh of meshes) {
        assert.ok(mesh.boundingSphere && mesh.boundingSphere.radius > 0);
        assert.ok(mesh.instanceColor);
        assert.ok(mesh.material instanceof THREE.Material);
        mesh.geometry.addEventListener("dispose", () => disposed++);
        mesh.material.addEventListener("dispose", () => disposed++);
        mesh.addEventListener("dispose", () => disposed++);
      }
      disposeInstanced(meshes, true);
      assert.equal(disposed, meshes.length * 3);
    }
});

test("festival cues reuse existing audio and clear to an empty override", () => {
  assert.deepEqual(festivalAudioCue(undefined), {});
  assert.deepEqual(festivalAudioCue("market"), { track: "canopy-lofi" });
  assert.deepEqual(festivalAudioCue("fair"), {
    bed: "boardwalk",
    gain: 0.18,
    track: "carnival-calliope",
  });
});
