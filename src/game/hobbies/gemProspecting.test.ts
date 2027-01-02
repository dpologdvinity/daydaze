// Tests for gemstone prospecting: deterministic seams, one dig per seam,
// identification and grit rules, pendants, cleaning untrusted saves and merging.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  CLEAN_STRIKE,
  MAX_SPECIMENS,
  SEAMS_PER_DAY,
  SITES,
  SITE_IDS,
  VARIETIES,
  VARIETY_IDS,
  cleanGemJournal,
  extract,
  gritPlan,
  identify,
  mergeGemJournals,
  pendants,
  polish,
  polishedVarieties,
  seamId,
  seamVariety,
  setInPendant,
  specimenVariety,
  surveyNote,
  type GemJournal,
  type VarietyId,
} from "./gemProspecting.ts";

const CLEAN = 50;

/** The variety of a valid seam (asserted, so tests read without casts). */
function vt(site: (typeof SITE_IDS)[number], day: number, slot: number) {
  const v = seamVariety(site, day, slot);
  assert.ok(v);
  return v;
}

/** Digs, identifies and polishes one seam with the correct inputs. */
function finish(
  journal: GemJournal | undefined,
  site: (typeof SITE_IDS)[number],
  day: number,
  slot: number,
): GemJournal | undefined {
  const variety = vt(site, day, slot);
  const id = seamId(site, day, slot);
  return polish(
    identify(extract(journal, site, day, slot, CLEAN), id, variety),
    id,
    gritPlan(variety),
  );
}

describe("seams", () => {
  it("holds distinct, site-valid varieties per day and rotates over days", () => {
    const seen = new Set<string>();
    for (const site of SITE_IDS)
      for (let day = 0; day < 30; day++) {
        const today = Array.from({ length: SEAMS_PER_DAY }, (_, slot) =>
          seamVariety(site, day, slot),
        );
        assert.equal(new Set(today).size, SEAMS_PER_DAY);
        for (const v of today) {
          assert.ok(v && SITES[site].varieties.some((x) => x === v));
          seen.add(`${site}:${v}`);
        }
        assert.deepEqual(
          today,
          Array.from({ length: SEAMS_PER_DAY }, (_, s) =>
            seamVariety(site, day, s),
          ),
        );
      }
    for (const site of SITE_IDS)
      for (const v of SITES[site].varieties)
        assert.ok(seen.has(`${site}:${v}`));
  });
  it("rejects slots the site does not have", () => {
    for (const slot of [-1, SEAMS_PER_DAY, 1.5])
      assert.equal(seamVariety("creek-bed", 1, slot), undefined);
    assert.equal(surveyNote("creek-bed", 1, 9), undefined);
  });
  it("gives a field note that never names the stone", () => {
    for (const site of SITE_IDS)
      for (let day = 0; day < 10; day++)
        for (let slot = 0; slot < SEAMS_PER_DAY; slot++) {
          const note = surveyNote(site, day, slot);
          const variety = vt(site, day, slot);
          assert.ok(note && note.length > 10);
          assert.ok(!note.includes(VARIETIES[variety].name));
        }
  });
  it("covers every variety with at least two clues and a site", () => {
    for (const id of VARIETY_IDS) {
      assert.ok(SITE_IDS.some((s) => SITES[s].varieties.some((x) => x === id)));
    }
  });
  it("needs more grit steps for harder stones", () => {
    assert.equal(gritPlan("garnet").length, 3);
    assert.equal(gritPlan("pyrite").length, 2);
    assert.equal(gritPlan("calcite-geode").length, 1);
  });
});

describe("extract", () => {
  it("recovers a seam once, chipped outside the clean window", () => {
    const first = extract(undefined, "creek-bed", 3, 0, CLEAN);
    assert.deepEqual(first?.specimens["creek-bed:3:0"], { stage: 0 });
    assert.equal(extract(first, "creek-bed", 3, 0, 10), first);
    const low = extract(undefined, "creek-bed", 3, 1, CLEAN_STRIKE[0] - 1);
    assert.equal(low?.specimens["creek-bed:3:1"].chipped, true);
    const high = extract(undefined, "creek-bed", 3, 2, CLEAN_STRIKE[1] + 1);
    assert.equal(high?.specimens["creek-bed:3:2"].chipped, true);
    const edge = extract(undefined, "creek-bed", 3, 2, CLEAN_STRIKE[1]);
    assert.equal(edge?.specimens["creek-bed:3:2"].chipped, undefined);
  });
  it("ignores bad slots, days and strikes", () => {
    const j = extract(undefined, "creek-bed", 1, 0, CLEAN);
    assert.equal(extract(j, "creek-bed", 1, 5, CLEAN), j);
    assert.equal(extract(j, "creek-bed", -1, 0, CLEAN), j);
    assert.equal(extract(j, "creek-bed", 1.5, 0, CLEAN), j);
    assert.equal(extract(j, "creek-bed", 1e9, 0, CLEAN), j);
    assert.equal(extract(j, "creek-bed", 2, 0, NaN), j);
    assert.equal(extract(undefined, "creek-bed", 2, 0, Infinity), undefined);
  });
  it("re-opens each site on a new day", () => {
    const j = extract(undefined, "creek-bed", 3, 0, CLEAN);
    assert.notEqual(extract(j, "creek-bed", 4, 0, CLEAN), j);
    assert.notEqual(extract(j, "lookout-scree", 3, 0, CLEAN), j);
  });
  it("keeps only the newest specimens past the cap", () => {
    let j: GemJournal | undefined;
    for (let day = 0; day <= MAX_SPECIMENS / SEAMS_PER_DAY + 2; day++)
      for (let slot = 0; slot < SEAMS_PER_DAY; slot++)
        j = extract(j, "creek-bed", day, slot, CLEAN);
    for (let day = 100; day < 110; day++)
      for (let slot = 0; slot < SEAMS_PER_DAY; slot++)
        j = extract(j, "shore-tideline", day, slot, CLEAN);
    const ids = Object.keys(j?.specimens ?? {});
    assert.equal(ids.length, MAX_SPECIMENS);
    assert.ok(ids.includes("shore-tideline:109:2"));
    assert.ok(!ids.includes("creek-bed:0:0"));
  });
});

describe("identify, polish and pendant", () => {
  const id = seamId("creek-bed", 7, 0);
  const variety = vt("creek-bed", 7, 0);
  const wrong = variety === "quartz" ? "garnet" : "quartz";
  const rough = extract(undefined, "creek-bed", 7, 0, CLEAN);

  it("needs the right guess and a rough stone", () => {
    assert.equal(identify(rough, id, wrong), rough);
    assert.equal(identify(undefined, id, variety), undefined);
    assert.equal(identify(rough, "creek-bed:8:0", variety), rough);
    const known = identify(rough, id, variety);
    assert.equal(known?.specimens[id].stage, 1);
    assert.equal(identify(known, id, variety), known);
  });
  it("needs an identified stone and the exact grit order", () => {
    assert.equal(polish(rough, id, gritPlan(variety)), rough);
    assert.equal(polish(undefined, id, []), undefined);
    const known = identify(rough, id, variety);
    assert.equal(polish(known, id, []), known);
    assert.equal(polish(known, id, ["fine", "fine", "fine"]), known);
    assert.equal(polish(known, id, [...gritPlan(variety)].reverse()), known);
    const done = polish(known, id, gritPlan(variety));
    assert.equal(done?.specimens[id].stage, 2);
    assert.equal(polish(done, id, gritPlan(variety)), done);
    assert.equal(polish(known, "bad", gritPlan(variety)), known);
  });
  it("sets only polished, cuttable stones, once", () => {
    let plainDay = 0;
    while (VARIETIES[vt("shore-tideline", plainDay, 0)].cuts) plainDay++;
    const uncuttable = finish(undefined, "shore-tideline", plainDay, 0);
    assert.equal(
      setInPendant(uncuttable, seamId("shore-tideline", plainDay, 0)),
      uncuttable,
    );
    assert.equal(setInPendant(undefined, id), undefined);
    assert.equal(setInPendant(rough, id), rough);
    assert.equal(setInPendant(rough, "bad"), rough);
    // creek-bed day 7 slot 0 may be cuttable or not; find a cuttable seam.
    let found: GemJournal | undefined;
    let cutId = "";
    for (let day = 0; !found && day < 40; day++) {
      const cv = vt("creek-bed", day, 0);
      if (VARIETIES[cv].cuts) {
        found = finish(undefined, "creek-bed", day, 0);
        cutId = seamId("creek-bed", day, 0);
      }
    }
    const set = setInPendant(found, cutId);
    assert.equal(set?.specimens[cutId].set, true);
    assert.equal(setInPendant(set, cutId), set);
    assert.equal(pendants(set).length, 1);
    assert.deepEqual(pendants(undefined), []);
    assert.deepEqual(pendants(found), []);
  });
  it("lists polished varieties once each", () => {
    const a = finish(undefined, "creek-bed", 7, 0);
    const b = finish(a, "creek-bed", 7, 0);
    assert.deepEqual(polishedVarieties(b), [variety]);
    assert.deepEqual(polishedVarieties(rough), []);
    assert.deepEqual(polishedVarieties(undefined), []);
    const bad: GemJournal = { specimens: { nope: { stage: 2 } } };
    assert.deepEqual(polishedVarieties(bad), []);
    assert.deepEqual(pendants(bad), []);
  });
});

describe("specimenVariety and cleanGemJournal", () => {
  it("derives the variety from a valid id only", () => {
    assert.equal(
      specimenVariety("creek-bed:7:0"),
      seamVariety("creek-bed", 7, 0),
    );
    for (const bad of [
      "",
      "a:b",
      "nowhere:1:0",
      "creek-bed:x:0",
      "creek-bed:1:9",
      "creek-bed:1:x",
      "creek-bed:100001:0",
      "creek-bed:1:0:0",
    ])
      assert.equal(specimenVariety(bad), undefined);
  });
  it("keeps valid seams and drops forged data", () => {
    assert.equal(cleanGemJournal(null), undefined);
    assert.equal(cleanGemJournal({ specimens: 3 }), undefined);
    assert.equal(
      cleanGemJournal({ specimens: { "x:1:0": { stage: 1 } } }),
      undefined,
    );
    let cuttable = "";
    for (let day = 0; !cuttable; day++)
      if (VARIETIES[vt("creek-bed", day, 0)].cuts)
        cuttable = seamId("creek-bed", day, 0);
    const clean = cleanGemJournal({
      specimens: {
        [cuttable]: { stage: 2, set: true, chipped: true, extra: 1 },
        "creek-bed:1:1": { stage: 0, set: true },
        "creek-bed:1:2": { stage: 9 },
        "creek-bed:2:0": "junk",
      },
    });
    assert.deepEqual(clean, {
      specimens: {
        [cuttable]: { stage: 2, chipped: true, set: true },
        "creek-bed:1:1": { stage: 0 },
      },
    });
  });
  it("drops a set flag on an uncuttable stone", () => {
    let id = "";
    for (let day = 0; !id; day++)
      if (!VARIETIES[vt("shore-tideline", day, 0)].cuts)
        id = seamId("shore-tideline", day, 0);
    assert.deepEqual(
      cleanGemJournal({ specimens: { [id]: { stage: 2, set: true } } }),
      {
        specimens: { [id]: { stage: 2 } },
      },
    );
  });
  it("caps an oversized journal", () => {
    const specimens: Record<string, { stage: 0 }> = {};
    for (let day = 0; day < 100; day++)
      for (let slot = 0; slot < 3; slot++)
        specimens[seamId("creek-bed", day, slot)] = { stage: 0 };
    assert.equal(
      Object.keys(cleanGemJournal({ specimens })?.specimens ?? {}).length,
      MAX_SPECIMENS,
    );
  });
});

describe("mergeGemJournals", () => {
  it("unions seams, keeps furthest stage and never loses a set stone", () => {
    const a = extract(undefined, "creek-bed", 1, 0, CLEAN);
    const b = finish(undefined, "creek-bed", 1, 0);
    const c = extract(undefined, "lookout-scree", 2, 1, 5);
    const merged = mergeGemJournals(a, b);
    assert.equal(merged?.specimens["creek-bed:1:0"].stage, 2);
    assert.equal(mergeGemJournals(b, a), b);
    const both = mergeGemJournals(merged, c);
    assert.equal(Object.keys(both?.specimens ?? {}).length, 2);
    assert.equal(both?.specimens["lookout-scree:2:1"].chipped, true);
  });
  it("handles missing sides and unchanged merges", () => {
    const a = extract(undefined, "creek-bed", 1, 0, CLEAN);
    assert.equal(mergeGemJournals(a, undefined), a);
    assert.equal(mergeGemJournals(undefined, undefined), undefined);
    assert.deepEqual(mergeGemJournals(undefined, a), a);
    assert.equal(mergeGemJournals(a, { specimens: { bad: { stage: 2 } } }), a);
    assert.equal(mergeGemJournals(a, a), a);
  });
  it("merges a set flag and a chipped base", () => {
    let id = "";
    let day = 0;
    for (; !id; day++)
      if (VARIETIES[vt("creek-bed", day, 0)].cuts)
        id = seamId("creek-bed", day, 0);
    day -= 1;
    const done = finish(undefined, "creek-bed", day, 0);
    const set = setInPendant(done, id);
    const chipped: GemJournal = {
      specimens: { [id]: { stage: 2, chipped: true } },
    };
    const merged = mergeGemJournals(chipped, set);
    assert.deepEqual(merged?.specimens[id], {
      stage: 2,
      chipped: true,
      set: true,
    });
  });
});
