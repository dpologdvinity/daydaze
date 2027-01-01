// Asset attribution stays in sync with the human-maintained source ledger.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { CREDITS, creditsFor } from "./credits.ts";
import { MOCAP_SOURCES } from "../dance/mocapSources.ts";

/** All pipe-table rows are assets; prose and headings can change freely. */
function assetRows(markdown: string): string[][] {
  return markdown
    .split(/\r?\n/)
    .filter((line) => line.includes("|"))
    .map((line) =>
      line
        .trim()
        .replace(/^\||\|$/g, "")
        .split("|")
        .map((cell) => cell.trim().replace(/^<(https?:\/\/[^>\s]+)>$/, "$1")),
    )
    .filter((cells) => !cells.every((cell) => /^:?-+:?$/.test(cell)))
    .filter((cells) => cells.join("|") !== "Title|Author|License|URL|Used for");
}

const rows = () =>
  CREDITS.flatMap((group) =>
    group.entries.map((entry) => [
      entry.title,
      entry.author,
      entry.license,
      entry.url,
      entry.usedFor,
    ]),
  );
const sorted = (entries: string[][]) =>
  entries.map((row) => JSON.stringify(row)).sort();

test("credits include all five groups and complete CC-BY attribution", () => {
  assert.deepEqual(
    CREDITS.map((group) => group.title),
    ["Audio", "3D models", "Textures", "Animations", "Code libraries"],
  );
  for (const entry of CREDITS.flatMap((group) => group.entries)) {
    assert.ok(entry.title.trim());
    assert.ok(entry.usedFor.trim());
    assert.ok(entry.author.trim(), `${entry.title}: missing author`);
    assert.ok(entry.license.trim(), `${entry.title}: missing license`);
    assert.match(
      entry.url,
      /^https?:\/\//,
      `${entry.title}: missing source URL`,
    );
  }
});

test("every documented asset agrees with its in-game credit", () => {
  const documented = assetRows(
    readFileSync(new URL("../../../docs/assets.md", import.meta.url), "utf8"),
  );
  assert.ok(documented.length > 0, "asset ledger must not be empty");
  for (const row of documented)
    assert.equal(row.length, 5, `invalid asset row: ${row}`);
  assert.deepEqual(sorted(rows()), sorted(documented));
});

test("asset tables accept alignment, multiple tables and CRLF without dropping new rows", () => {
  const table =
    "| Title | Author | License | URL | Used for |\r\n| :--- | ---: | --- | --- | --- |\r\n| Tree | Artist | CC-BY 4.0 | https://example.com/tree | Park |";
  assert.deepEqual(assetRows(`${table}\n\n## More\n${table}`), [
    ["Tree", "Artist", "CC-BY 4.0", "https://example.com/tree", "Park"],
    ["Tree", "Artist", "CC-BY 4.0", "https://example.com/tree", "Park"],
  ]);
  const autolinked =
    "| Title | Author | License | URL | Used for |\n| --- | --- | --- | --- | --- |\n| Shop | Author | CC0 1.0 | <https://example.com/Shop_-_1.jpg> | Glass |";
  assert.deepEqual(assetRows(autolinked), [
    ["Shop", "Author", "CC0 1.0", "https://example.com/Shop_-_1.jpg", "Glass"],
  ]);
});

test("every shipped motion capture provider has a credit", () => {
  const titles: Record<string, string> = {
    CMU: "CMU motion capture",
    Mixamo: "Mixamo animations",
    Meshy: "Meshy motion",
    Local: "MotionSmith sneeze motion",
    UAL: "Universal Animation Library 1 and 2 (Standard)",
  };
  const credited = CREDITS.flatMap((group) =>
    group.entries.map((entry) => entry.title),
  );
  for (const source of Object.values(MOCAP_SOURCES)) {
    const provider = source.split(" ")[0];
    assert.ok(
      credited.includes(titles[provider]),
      `missing attribution for ${source}`,
    );
  }
});

test("Green Haze stock and sound attribution is only shown in the adult tier", () => {
  const adultUrls = creditsFor("adult").flatMap((group) =>
    group.entries.map((entry) => entry.url),
  );
  const teenUrls = creditsFor("teen").flatMap((group) =>
    group.entries.map((entry) => entry.url),
  );
  for (const id of [
    "e08566610e344b418d387fe5aab41e79",
    "6da4f3bb4c3d464a9139b17acb803ef0",
    "ea31a5768c06457ea2fd67c3eb3458b8",
    "00b86fecb88f4e5aa9a3f492dfae8448",
    "728224/",
    "880768/",
    "879801/",
    "339065/",
    "608216/",
    "37166/",
  ]) {
    assert.ok(adultUrls.some((url) => url.endsWith(id)));
    assert.ok(!teenUrls.some((url) => url.endsWith(id)));
  }
  assert.ok(teenUrls.length > 0);
});

test("credits for adult-only garments are adultOnly so 13+ players do not read them (#1981)", async () => {
  const { GARMENTS } = await import("../avatar/wardrobe.ts");
  // A credit title is the garment label, optionally followed by "(author)".
  const baseTitle = (title: string) =>
    title
      .replace(/\s*\([^)]*\)\s*$/, "")
      .trim()
      .toLowerCase();
  const entries = CREDITS.flatMap((group) => group.entries);
  const adultGarments = GARMENTS.filter(
    (g) => "adultOnly" in g && g.adultOnly === true,
  );
  assert.ok(adultGarments.length > 0);
  for (const g of adultGarments) {
    const matches = entries.filter(
      (entry) => baseTitle(entry.title) === g.label.toLowerCase(),
    );
    assert.ok(matches.length > 0, `${g.label} has a credit`);
    for (const entry of matches)
      assert.equal(entry.adultOnly, true, `${entry.title} is adultOnly`);
  }
});

test("no asset is credited twice (a second use goes in the first entry's usedFor)", () => {
  const keys = CREDITS.flatMap((g) =>
    g.entries.map((e) => `${e.title}|${e.url}`),
  );
  const dupes = keys.filter((k, i) => keys.indexOf(k) !== i);
  assert.deepEqual(dupes, []);
});

test("CC licenses use one spelling; only MakeHuman assets may omit the CC-BY version (#1982)", () => {
  for (const entry of CREDITS.flatMap((group) => group.entries)) {
    assert.doesNotMatch(
      entry.license,
      /^CC[ _]BY|^CC0$|^CC0 (?!1\.0$)/,
      `${entry.title}: use "CC-BY x.0" or "CC0 1.0", got "${entry.license}"`,
    );
    if (entry.license === "CC-BY")
      // shortcut: MakeHuman headers often state no version, listed in the #1982 PR; add it when a source states one.
      assert.match(
        new URL(entry.url).host,
        /makehumancommunity\.org$/,
        `${entry.title}: CC-BY needs a version`,
      );
  }
});
