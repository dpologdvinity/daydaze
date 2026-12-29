// Assemble complete gallery shards into a self-contained Actions artifact.
// Run by appearance-gallery.yml after the shard jobs:
//   node scripts/appearance/appearance-gallery.ts [shards-dir] [out-dir]
// Inputs: `appearance-shard-*` folders (PNGs plus manifest.json) written by
// appearance-shots.ts; defaults `appearance-shards` and `character-appearance`.
// Output: the PNGs, a manifest.json of the case catalog and a static index.html.
// Fails if any catalog case is missing, duplicated, unknown or empty.
import {
  copyFile,
  mkdir,
  readFile,
  readdir,
  stat,
  writeFile,
} from "node:fs/promises";
import { join } from "node:path";
import {
  appearanceCases,
  type AppearanceCase,
} from "../../src/client/avatar/appearanceCases.ts";

import { setActiveTier } from "../../src/game/core/age.ts";

/** Escapes text for HTML element and attribute contexts. */
function escapeHtml(text: string): string {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

/** PNG file name for a case ID; rejects IDs that could escape the folder. */
function pngName(id: string): string {
  if (!/^[a-z0-9-]+$/.test(id)) throw new Error(`Unsafe gallery ID: ${id}`);
  return `${id}.png`;
}

/** Buckets cases by a key, keeping first-seen order. */
function groupCases(
  cases: readonly AppearanceCase[],
  keyFor: (row: AppearanceCase) => string,
): Map<string, AppearanceCase[]> {
  const groups = new Map<string, AppearanceCase[]>();
  for (const row of cases) {
    const key = keyFor(row);
    const group = groups.get(key);
    if (group) group.push(row);
    else groups.set(key, [row]);
  }
  return groups;
}

/** Static gallery page: a feature nav plus one image grid per feature. */
export function galleryHtml(cases: readonly AppearanceCase[]): string {
  const sections = groupCases(cases, (row) => row.feature);
  const links = Array.from(
    sections.keys(),
    (feature, i) => `<a href="#feature-${i}">${escapeHtml(feature)}</a>`,
  );
  const content = Array.from(sections.entries(), ([feature, rows], i) => {
    const variants = groupCases(rows, (row) =>
      row.id.slice(row.id.indexOf("-") + 1),
    );
    const figures = [...variants.values()].flat().map((row) => {
      const label = escapeHtml(
        `${row.option} · ${row.look.body ?? "feminine"}`,
      );
      const image = pngName(row.id);
      return `<figure><a href="${image}"><img loading="lazy" width="600" height="640" src="${image}" alt="${label}"></a><figcaption>${label}</figcaption></figure>`;
    });
    return `<section id="feature-${i}"><h2>${escapeHtml(feature)}</h2><div class="images">${figures.join("\n")}</div></section>`;
  });
  return `<!doctype html>
<html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Daydaze character appearance</title>
<style>
  :root { color-scheme: dark; font: 1rem system-ui }
  body { margin: 1.5rem auto; max-width: 90rem; padding-inline: 1rem }
  nav, .images { display: grid; gap: .75rem }
  nav { grid-template-columns: repeat(auto-fit, minmax(10rem, 1fr)) }
  .images { grid-template-columns: repeat(auto-fill, minmax(11rem, 1fr)) }
  figure { margin: 0 }
  img { width: 100%; height: auto; display: block; background: #24232a }
  figcaption { padding-block: .35rem }
</style>
<h1>Daydaze character appearance</h1>
<p>${cases.length} captures across both builds. Open any image at full size.</p>
<nav aria-label="Appearance features">${links.join("\n")}</nav>
<main>${content.join("\n")}</main>
</html>\n`;
}

/** Verifies shard manifests cover the catalog exactly, then writes the gallery; returns the capture count. */
export async function assembleGallery(
  cases: readonly AppearanceCase[],
  shards: readonly string[],
  out: string,
): Promise<number> {
  const expected = new Set(cases.map((row) => row.id));
  if (!expected.size) throw new Error("Empty gallery catalog");
  const captures = new Map<string, string>();
  for (const dir of shards) {
    const ids: unknown = JSON.parse(
      await readFile(join(dir, "manifest.json"), "utf8"),
    );
    if (!Array.isArray(ids)) throw new Error(`Invalid manifest in ${dir}`);
    for (const id of ids) {
      if (typeof id !== "string" || !expected.has(id))
        throw new Error(`Unexpected capture in ${dir}`);
      if (captures.has(id)) throw new Error(`Duplicate capture: ${id}`);
      const source = join(dir, pngName(id));
      const info = await stat(source);
      if (!info.isFile() || !info.size) throw new Error(`Empty capture: ${id}`);
      captures.set(id, source);
    }
  }
  const missing = cases.filter((row) => !captures.has(row.id));
  if (missing.length)
    throw new Error(
      `Missing ${missing.length} captures: ${missing
        .slice(0, 10)
        .map((row) => row.id)
        .join(", ")}`,
    );
  await mkdir(out, { recursive: true });
  for (const [id, source] of captures)
    await copyFile(source, join(out, pngName(id)));
  await writeFile(join(out, "manifest.json"), JSON.stringify(cases, null, 2));
  await writeFile(join(out, "index.html"), galleryHtml(cases));
  return captures.size;
}

if (import.meta.main) {
  setActiveTier("adult");
  const input = process.argv[2] ?? "appearance-shards";
  const out = process.argv[3] ?? "character-appearance";
  const dirs = (await readdir(input, { withFileTypes: true }))
    .filter(
      (entry) =>
        entry.isDirectory() && entry.name.startsWith("appearance-shard-"),
    )
    .map((entry) => join(input, entry.name));
  const total = await assembleGallery(appearanceCases(), dirs, out);
  console.log(`Published ${total} character appearance captures.`);
}
