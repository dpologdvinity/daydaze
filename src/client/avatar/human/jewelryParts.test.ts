// Jewelry parts: each worn piece maps to its side's model for the doll, and
// every part role gets a bucket and color (a stoneless stone part is metal).
import assert from "node:assert/strict";
import { test } from "node:test";
import { NO_JEWELRY, wearPiece } from "../../../game/avatar/jewelry.ts";
import {
  METAL_COLORS,
  STONE_COLORS,
  hairWorn,
  jewelryFiles,
  jewelryUrl,
  partTint,
} from "./jewelryParts.ts";

test("each worn slot loads its piece's model for that side and doll", () => {
  let j = wearPiece(NO_JEWELRY, "lobeR", {
    piece: "hoop-large",
    metal: "gold",
    stone: "none",
  });
  j = wearPiece(j, "chest", {
    piece: "locket",
    metal: "silver",
    stone: "none",
  });
  assert.deepEqual(
    jewelryFiles(j, "-m").map((f) => f.url),
    [
      "/models/doll/jewelry-hoop-large-r-m.glb",
      "/models/doll/jewelry-locket-m.glb",
    ],
  );
  assert.deepEqual(jewelryFiles(NO_JEWELRY, ""), []);
});

test("parts take the slot's metal and stone, or a fixed color", () => {
  assert.deepEqual(partTint("metal", "rose-gold", "ruby"), {
    bucket: "shine",
    color: METAL_COLORS["rose-gold"],
  });
  assert.deepEqual(partTint("stone", "gold", "emerald"), {
    bucket: "gem",
    color: STONE_COLORS.emerald,
  });
  // no stone chosen: the setting's stone is a plain metal bead
  assert.deepEqual(partTint("stone", "gold", "none"), {
    bucket: "shine",
    color: METAL_COLORS.gold,
  });
  assert.equal(partTint("velvet", "gold", "none")?.bucket, "matte");
  assert.equal(partTint("pearl", "silver", "ruby")?.bucket, "pearl");
  assert.equal(partTint("stone", "silver", "pearl")?.bucket, "pearl");
  assert.equal(partTint("skin", "gold", "none"), null);
  assert.equal(partTint("toString", "gold", "none"), null);
});

test("hair pieces are built, not loaded, and fabric takes the chosen color", () => {
  let j = wearPiece(NO_JEWELRY, "crown", {
    piece: "tiara",
    metal: "gold",
    stone: "ruby",
  });
  j = wearPiece(j, "lobeL", { piece: "stud", metal: "gold", stone: "none" });
  assert.deepEqual(
    jewelryFiles(j, "").map((f) => f.slot),
    ["lobeL"],
  );
  assert.deepEqual(
    hairWorn(j).map((w) => w.piece),
    ["tiara"],
  );
  assert.deepEqual(partTint("fabric", "gold", "sapphire"), {
    bucket: "matte",
    color: STONE_COLORS.sapphire,
  });
  assert.equal(partTint("fabric", "gold", "none")?.bucket, "matte");
});

test("custom RGB metal, stone and fabric colors tint directly", () => {
  assert.deepEqual(partTint("metal", "#ff00aa", "none"), {
    bucket: "shine",
    color: "#ff00aa",
  });
  assert.deepEqual(partTint("stone", "#ff00aa", "none"), {
    bucket: "shine",
    color: "#ff00aa",
  });
  assert.deepEqual(partTint("stone", "gold", "#00cc88"), {
    bucket: "gem",
    color: "#00cc88",
  });
  assert.deepEqual(partTint("fabric", "silver", "#2244ff"), {
    bucket: "matte",
    color: "#2244ff",
  });
});

test("Realistic uses source-density jewelry where a detailed model exists", () => {
  assert.equal(
    jewelryUrl("diamond-ring-01", "handR", "-m", true),
    "/models/doll/jewelry-diamond-ring-01-r-m-hi.glb",
  );
  assert.equal(
    jewelryUrl("diamond-ring-01", "handR", "-m"),
    "/models/doll/jewelry-diamond-ring-01-r-m.glb",
  );
  assert.equal(
    jewelryUrl("stud", "lobeL", "", true),
    "/models/doll/jewelry-stud-l.glb",
  );
});
