// Verify that rebuilt dolls expose the editor's actual controls and load in a
// neutral state, before runtime effects select clothing and facial morphs.
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { Vector3 } from "three";
import { GLTFLoader, MeshoptDecoder } from "three-stdlib";
import { readGlb } from "../../../../scripts/pruneMorphs.ts";
import {
  BODIES,
  FACE_SLIDERS,
  SHOES,
  SWIMSUITS,
  swimAssets,
} from "../../../game/avatar/look.ts";
import { garmentAsset, GARMENTS } from "../../../game/avatar/wardrobe.ts";
import { isSkinnedMesh } from "../../world/guards.ts";

// Face sliders the eye shader applies; the body models carry no morph for them.
const SHADER_ONLY_SLIDERS: ReadonlySet<string> = new Set([
  "irisSize",
  "limbalRing",
]);

test("both human bodies and their distance models carry every facial slider", () => {
  for (const file of ["body", "body-lo", "body-m", "body-m-lo"]) {
    const { json } = readGlb(
      readFileSync(
        new URL(`../../../../public/models/doll/${file}.glb`, import.meta.url),
      ),
    );
    // The eyeballs carry only the two keys that move the eye sockets, so
    // they follow them; the skin carries every slider.
    const eyes = json.meshes.find((mesh) => mesh.name === "Eyes");
    for (const id of file.endsWith("-lo") ? [] : ["eyeSpacing", "eyeHeight"])
      assert.ok(eyes?.extras?.targetNames?.includes(id), `${file}: eyes ${id}`);
    const shaped = json.meshes.filter(
      (mesh) => mesh.name !== "Eyes" && mesh.extras?.targetNames?.length,
    );
    assert.ok(shaped.length, file);
    for (const mesh of shaped) {
      for (const { id } of FACE_SLIDERS) {
        // iris size and limbal ring live in the eye shader, not a shape key
        if (SHADER_ONLY_SLIDERS.has(id)) continue;
        assert.ok(mesh.extras?.targetNames?.includes(id), `${file}: ${id}`);
      }
      assert.ok(
        mesh.weights?.every((value) => value === 0),
        `${file}: neutral defaults`,
      );
    }
  }
});

// A picker option without a real deformation would appear to save but do nothing.
test("new eye and lip presets deform both bodies at both detail levels", () => {
  for (const file of ["body", "body-lo", "body-m", "body-m-lo"]) {
    const { json } = readGlb(
      readFileSync(
        new URL(`../../../../public/models/doll/${file}.glb`, import.meta.url),
      ),
    );
    for (const key of [
      "eye_narrow",
      "eye_open",
      "eye_soft-almond",
      "lips_rounded",
      "lips_cupid",
      "lips_top-full",
      "lips_bottom-full",
    ]) {
      const mesh = json.meshes.find((mesh) =>
        mesh.extras?.targetNames?.includes(key),
      );
      assert.ok(mesh, `${file}: ${key}`);
      const index = mesh.extras?.targetNames?.indexOf(key) ?? -1;
      assert.ok(
        mesh.primitives.some((primitive) => {
          const position = primitive.targets?.[index]?.POSITION;
          if (position === undefined) return false;
          const accessor = json.accessors[position];
          return [...(accessor.min ?? []), ...(accessor.max ?? [])].some(
            (value) => Math.abs(value) > 0.0001,
          );
        }),
        `${file}: ${key} must move vertices`,
      );
    }
  }
});

// Every wardrobe garment ships for both builds at both detail levels, and
// each body carries the cover key that masks the skin under it.
test("every garment ships fitted to both bodies, with its tuck key", () => {
  for (const m of ["", "-m"]) {
    for (const lo of ["", "-lo"]) {
      const { json } = readGlb(
        readFileSync(
          new URL(
            `../../../../public/models/doll/body${m}${lo}.glb`,
            import.meta.url,
          ),
        ),
      );
      const keys = new Set(
        json.meshes.flatMap((mesh) => mesh.extras?.targetNames ?? []),
      );
      // masks only: a tuck_ key would move the skin (#1182)
      assert.deepEqual(
        [...keys].filter((key) => key.startsWith("tuck_")),
        [],
        `body${m}${lo}`,
      );
      for (const { id } of SHOES)
        assert.ok(keys.has(`cover_${id}`), `body${m}${lo}: cover_${id}`);
      for (const g of GARMENTS) {
        const { model, tuck } = garmentAsset(g.slot, g.id);
        const file = `${model}${m}${lo}.glb`;
        assert.ok(
          existsSync(
            new URL(`../../../../public/models/doll/${file}`, import.meta.url),
          ),
          file,
        );
        if (tuck)
          assert.ok(
            keys.has(tuck.replace(/^tuck_/, "cover_")),
            `body${m}${lo}: ${tuck}`,
          );
      }
    }
  }
});

test("all swimwear styles ship both fits and detail levels with coverage masks", () => {
  for (const { id: body } of BODIES) {
    const suffix = body === "masculine" ? "-m" : "";
    for (const lod of ["", "-lo"]) {
      const root = new URL("../../../../public/models/doll/", import.meta.url);
      const { json } = readGlb(
        readFileSync(new URL(`body${suffix}${lod}.glb`, root)),
      );
      const keys = new Set(
        json.meshes.flatMap((mesh) => mesh.extras?.targetNames ?? []),
      );
      for (const { id } of SWIMSUITS) {
        for (const { model, tuck } of swimAssets(id, body)) {
          assert.ok(
            existsSync(new URL(`${model}${suffix}${lod}.glb`, root)),
            model,
          );
          assert.ok(
            tuck && keys.has(tuck.replace(/^tuck_/, "cover_")),
            `${body}: ${tuck}`,
          );
          const entry = GARMENTS.find(
            (g) => garmentAsset(g.slot, g.id).model === model,
          );
          assert.ok(!entry || !("adultOnly" in entry), model);
        }
      }
    }
  }
});

test("the imported boots fit existing jeans on both bodies and distance levels", () => {
  const boots = SHOES.filter(({ id }) =>
    /^(hero(?:ine)?-boots-|male-boots$|pirate-boots$)/.test(id),
  );
  assert.equal(boots.length, 11);
  for (const suffix of ["", "-m", "-lo", "-m-lo"]) {
    const { json } = readGlb(
      readFileSync(
        new URL(
          `../../../../public/models/doll/bottom-skinny-jeans${suffix}.glb`,
          import.meta.url,
        ),
      ),
    );
    const keys = new Set(
      json.meshes.flatMap((mesh) => mesh.extras?.targetNames ?? []),
    );
    for (const { id } of boots)
      assert.ok(keys.has(`in_${id}`), `skinny jeans${suffix}: ${id}`);
  }
});

test("the imported fishnets preserve their texture cutouts and visible skin", () => {
  const fishnets = GARMENTS.filter((g) => g.id.includes("-fishnet-"));
  assert.equal(fishnets.length, 12);
  for (const suffix of ["", "-m", "-lo", "-m-lo"]) {
    const { json: body } = readGlb(
      readFileSync(
        new URL(
          `../../../../public/models/doll/body${suffix}.glb`,
          import.meta.url,
        ),
      ),
    );
    for (const g of fishnets) {
      const { model } = garmentAsset(g.slot, g.id);
      const { json: part } = readGlb(
        readFileSync(
          new URL(
            `../../../../public/models/doll/${model}${suffix}.glb`,
            import.meta.url,
          ),
        ),
      );
      const materials =
        "materials" in part && Array.isArray(part.materials)
          ? part.materials
          : [];
      assert.ok(
        materials.some(
          (m: unknown) =>
            typeof m === "object" &&
            m !== null &&
            "alphaMode" in m &&
            (m.alphaMode === "MASK" || m.alphaMode === "BLEND"),
        ),
        model,
      );
      for (const mesh of body.meshes) {
        const index = mesh.extras?.targetNames?.indexOf(`cover_${g.id}`) ?? -1;
        if (index < 0) continue;
        for (const primitive of mesh.primitives) {
          const position = primitive.targets?.[index]?.POSITION;
          if (position === undefined) continue;
          const target = body.accessors[position];
          assert.ok(
            [...(target.min ?? []), ...(target.max ?? [])].every(
              (value) => Math.abs(value) < 1e-6,
            ),
            `${model}: visible skin`,
          );
        }
      }
    }
  }
});

// Bare arms must stay visible even when the nearby bra's coverage rays
// cross the armpit and hit the reverse side of its bodice.
test("strapless and sports bras keep uncovered arm skin visible", async () => {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder());
  for (const file of ["body", "body-lo", "body-m", "body-m-lo"]) {
    const bytes = Uint8Array.from(
      readFileSync(
        new URL(`../../../../public/models/doll/${file}.glb`, import.meta.url),
      ),
    );
    const { scene } = await loader.parseAsync(bytes.buffer, "");
    for (const id of [
      "punkduck-bandeau-bra",
      "punkduck-bandeau-bikini-bra",
      "punkduck-sport-bra",
    ]) {
      let covered = 0;
      scene.traverse((mesh) => {
        if (!isSkinnedMesh(mesh)) return;
        const index = mesh.morphTargetDictionary?.[`cover_${id}`];
        if (index === undefined) return;
        const target = mesh.geometry.morphAttributes.position?.[index];
        assert.ok(target, `${file}: ${id} cover data`);
        const joints = mesh.geometry.getAttribute("skinIndex");
        const weights = mesh.geometry.getAttribute("skinWeight");
        for (let vertex = 0; vertex < target.count; vertex++) {
          if (Math.abs(target.getX(vertex)) < 1e-6) continue;
          covered++;
          let armWeight = 0;
          for (let component = 0; component < 4; component++) {
            const bone =
              mesh.skeleton.bones[joints.getComponent(vertex, component)];
            if (bone?.name.includes("Arm"))
              armWeight += weights.getComponent(vertex, component);
          }
          assert.ok(armWeight <= 0.5, `${file}: ${id} hides an arm vertex`);
        }
      });
      assert.ok(covered > 0, `${file}: ${id} covers torso skin`);
    }
  }
});

test("tights cover the leg down to the foot and sneakers have no_socks morph", async () => {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder());
  const vertex = new Vector3();
  for (const m of ["", "-m"]) {
    for (const lo of ["", "-lo"]) {
      const file = `legwear-tights${m}${lo}.glb`;
      const bytes = Uint8Array.from(
        readFileSync(
          new URL(`../../../../public/models/doll/${file}`, import.meta.url),
        ),
      );
      const { scene } = await loader.parseAsync(bytes.buffer, "");
      scene.updateMatrixWorld(true);
      // The inverse bind matrices carry the meshopt quantization transform.
      let lowest = Infinity;
      scene.traverse((object) => {
        if (!isSkinnedMesh(object)) return;
        const count = object.geometry.getAttribute("position").count;
        for (let i = 0; i < count; i++) {
          object.getVertexPosition(i, vertex);
          object.localToWorld(vertex);
          lowest = Math.min(lowest, vertex.y);
        }
      });
      assert.ok(
        lowest < 0.02,
        `${file}: tights must reach foot level (got ${lowest})`,
      );
    }

    // Sneakers have no_socks shape key that moves vertices
    for (const lo of ["", "-lo"]) {
      const file = `shoes-sneakers${m}${lo}.glb`;
      const { json } = readGlb(
        readFileSync(
          new URL(`../../../../public/models/doll/${file}`, import.meta.url),
        ),
      );
      const mesh = json.meshes[0];
      const targets = mesh?.extras?.targetNames ?? [];
      assert.ok(
        targets.includes("no_socks"),
        `${file}: must carry no_socks morph target`,
      );
      const targetIdx = targets.indexOf("no_socks");
      assert.ok(
        mesh?.primitives.some((primitive) => {
          const position = primitive.targets?.[targetIdx]?.POSITION;
          if (position === undefined) return false;
          const accessor = json.accessors[position];
          return [...(accessor.min ?? []), ...(accessor.max ?? [])].some(
            (value) => Math.abs(value) > 0.0001,
          );
        }),
        `${file}: no_socks must move vertices`,
      );
    }
  }
});

// Under a jacket, a top is pressed in to clear it (doll_outfits.py layer,
// HumanDoll's under_outer key). Tops that stand well off the body must carry
// the key and move with it, or they poke through every coat over them.
test("roomy tops carry an under_outer morph that moves them", () => {
  for (const id of ["peasant-blouse", "zip-hoodie", "lace-up-blouse"]) {
    for (const m of ["", "-m"]) {
      for (const lo of ["", "-lo"]) {
        const file = `top-${id}${m}${lo}.glb`;
        const { json } = readGlb(
          readFileSync(
            new URL(`../../../../public/models/doll/${file}`, import.meta.url),
          ),
        );
        const mesh = json.meshes[0];
        const index = mesh?.extras?.targetNames?.indexOf("under_outer") ?? -1;
        assert.ok(index >= 0, `${file}: must carry under_outer`);
        assert.ok(
          mesh?.primitives.some((primitive) => {
            const position = primitive.targets?.[index]?.POSITION;
            if (position === undefined) return false;
            const accessor = json.accessors[position];
            return [...(accessor.min ?? []), ...(accessor.max ?? [])].some(
              (value) => Math.abs(value) > 0.005,
            );
          }),
          `${file}: under_outer must press the cloth in`,
        );
      }
    }
  }
});
