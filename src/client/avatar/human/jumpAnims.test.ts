// Both shipped doll animation packs (female and male) must contain all jump
// clips registered in src/game/dance/mocap.ts with full bone channel counts.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { clipOf } from "../../../game/dance/clips.ts";

type GltfAnimation = { name: string; channelCount: number };

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null;
}

function readGlbAnimations(path: string): Map<string, GltfAnimation> {
  const buf = readFileSync(path);
  assert.equal(buf.toString("ascii", 0, 4), "glTF", `${path} magic`);
  const jsonLen = buf.readUInt32LE(12);
  const jsonType = buf.readUInt32LE(16);
  assert.equal(jsonType, 0x4e4f534a, `${path} JSON chunk`);
  const parsed: unknown = JSON.parse(buf.toString("utf8", 20, 20 + jsonLen));
  assert.ok(isRecord(parsed), `${path} root object`);
  const list = Array.isArray(parsed.animations) ? parsed.animations : [];
  const byName = new Map<string, GltfAnimation>();
  for (const item of list) {
    if (!isRecord(item) || typeof item.name !== "string") continue;
    const channelCount = Array.isArray(item.channels)
      ? item.channels.length
      : 0;
    byName.set(item.name, { name: item.name, channelCount });
  }
  return byName;
}

const REQUIRED = ["jump", "jump-run", "jump-sprint"] as const;

test("female and male anims.glb both ship jump, jump-run, and jump-sprint", () => {
  for (const id of REQUIRED) {
    assert.equal(clipOf(id)?.pack, "core", `${id} should live in core pack`);
  }
  for (const file of [
    "public/models/doll/anims.glb",
    "public/models/doll/anims-m.glb",
  ]) {
    const byName = readGlbAnimations(file);
    for (const id of REQUIRED) {
      const anim = byName.get(id);
      assert.ok(anim, `${file} missing animation "${id}"`);
      assert.equal(
        anim.channelCount,
        26,
        `${file} "${id}" expected 26 channels`,
      );
    }
  }
});
