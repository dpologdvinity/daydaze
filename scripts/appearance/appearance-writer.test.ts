// Source saves reject invalid documents, stale revisions and concurrent writes.
import assert from "node:assert/strict";
import { mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import {
  APPEARANCE_PATH,
  createAppearanceWriter,
} from "./appearance-writer.ts";
import {
  EMPTY_APPEARANCE,
  defaultPartEdit,
} from "../../src/client/avatar/appearanceSettings.ts";

test("appearance writer validates settings, limits its path and refuses stale saves", async () => {
  const root = await mkdtemp(join(tmpdir(), "daydaze-lab-"));
  try {
    await mkdir(join(root, "src/client/avatar"), { recursive: true });
    const original = JSON.stringify(EMPTY_APPEARANCE);
    await writeFile(join(root, APPEARANCE_PATH), original);
    const save = createAppearanceWriter(root);
    assert.equal(
      (await save({ previous: original, settings: { version: 999 } })).status,
      400,
    );
    assert.equal(
      (
        await save({
          previous: original,
          settings: {
            ...EMPTY_APPEARANCE,
            parts: { "imported:hair.glb": defaultPartEdit() },
          },
        })
      ).status,
      400,
    );
    const settings = {
      ...EMPTY_APPEARANCE,
      parts: { "hair:style": defaultPartEdit() },
    };
    const results = await Promise.all([
      save({ previous: original, settings }),
      save({ previous: original, settings: EMPTY_APPEARANCE }),
    ]);
    assert.deepEqual(
      results.map((r) => r.status),
      [200, 409],
    );
    assert.deepEqual(
      JSON.parse(await readFile(join(root, APPEARANCE_PATH), "utf8")),
      settings,
    );
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("a second writer leaves an active save's temporary file intact", async () => {
  const root = await mkdtemp(join(tmpdir(), "daydaze-lab-"));
  try {
    await mkdir(join(root, "src/client/avatar"), { recursive: true });
    const path = join(root, APPEARANCE_PATH);
    const original = JSON.stringify(EMPTY_APPEARANCE);
    await writeFile(path, original);
    await writeFile(path + ".lab-tmp", "another writer's draft");
    const save = createAppearanceWriter(root);
    const result = await save({
      previous: original,
      settings: EMPTY_APPEARANCE,
    });
    assert.equal(result.status, 409);
    assert.equal(
      await readFile(path + ".lab-tmp", "utf8"),
      "another writer's draft",
    );
    assert.equal(await readFile(path, "utf8"), original);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
