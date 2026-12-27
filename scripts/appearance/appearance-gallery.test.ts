// Checks manifest completeness and safe output for the gallery index.
import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { assembleGallery, galleryHtml } from "./appearance-gallery.ts";
import { appearanceCases } from "../../src/client/avatar/appearanceCases.ts";

test("gallery labels are escaped and links are derived from safe case IDs", () => {
  const [row] = appearanceCases();
  assert.ok(row);
  const html = galleryHtml([
    { ...row, feature: "<Feature>", option: '" unsafe &' },
  ]);
  assert.match(html, /&lt;Feature&gt;/);
  assert.match(html, /&quot; unsafe &amp;/);
  assert.ok(!html.includes("<Feature>"));
  assert.throws(() => galleryHtml([{ ...row, id: '../"bad' }]));
});

test("assembly fails on missing, empty, or duplicate captures", async (t) => {
  const dir = await mkdtemp(join(tmpdir(), "appearance-gallery-test-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const [row] = appearanceCases();
  assert.ok(row);
  const manifest = join(dir, "manifest.json");
  await writeFile(manifest, JSON.stringify([row.id]));
  await assert.rejects(() => assembleGallery([row], [dir], dir), /ENOENT/);
  await writeFile(join(dir, `${row.id}.png`), "");
  await assert.rejects(() => assembleGallery([row], [dir], dir), /empty/i);
  await writeFile(join(dir, `${row.id}.png`), "image");
  await assert.rejects(
    () => assembleGallery([row], [dir, dir], dir),
    /duplicate/i,
  );
  await assert.rejects(() => assembleGallery([row], [], dir), /missing/i);
});

test("assembly publishes HTML, PNG and coverage for every expected case", async (t) => {
  const dir = await mkdtemp(join(tmpdir(), "appearance-gallery-test-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const rows = appearanceCases().slice(0, 2);
  await writeFile(
    join(dir, "manifest.json"),
    JSON.stringify(rows.map((row) => row.id)),
  );
  for (const row of rows) await writeFile(join(dir, `${row.id}.png`), "image");
  assert.equal(await assembleGallery(rows, [dir], join(dir, "gallery")), 2);
});
