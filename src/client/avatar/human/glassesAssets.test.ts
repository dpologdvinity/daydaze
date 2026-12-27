// Every glasses frame has a fitted model for both dolls, skinned to the head,
// with a frame part and a lens part for Glasses.tsx to tint: a frame that
// loads nothing, or has no lens to darken, can't ship.
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { GLASSES } from "../../../game/avatar/look.ts";
import { glassesUrl } from "./glassesUrl.ts";

/** A GLB's JSON chunk, as far as this test reads it. */
type Doc = {
  materials?: { name?: string }[];
  nodes?: { mesh?: number; skin?: number }[];
};

const isDoc = (v: unknown): v is Doc => typeof v === "object" && v !== null;

test("every frame has a skinned model for both dolls, with frame and lens parts", () => {
  for (const { id } of GLASSES) {
    if (id === "none") continue;
    for (const suffix of ["", "-m"]) {
      const url = glassesUrl(id, suffix);
      const path = new URL(`../../../../public${url}`, import.meta.url);
      assert.ok(existsSync(path), `missing ${url}`);
      const glb = readFileSync(path);
      const json: unknown = JSON.parse(
        glb.subarray(20, 20 + glb.readUInt32LE(12)).toString(),
      );
      assert.ok(isDoc(json));
      assert.ok(
        (json.nodes ?? []).some(
          (n) => n.mesh !== undefined && n.skin !== undefined,
        ),
        `${url} has no skinned mesh`,
      );
      const names = (json.materials ?? []).map((m) => m.name ?? "");
      for (const part of ["frame", "lens"])
        assert.ok(
          names.some((n) => n.startsWith(part)),
          `${url} has no ${part} part (${names.join(", ")})`,
        );
    }
  }
});
