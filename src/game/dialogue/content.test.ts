// Dialogue banks: every role has a bank with the required situations and enough
// lines, known placeholders only, and no banned brands, slurs or drug words.
import { test } from "node:test";
import assert from "node:assert/strict";
import { loadDialogue, pickLine, seededRng } from "./pick.ts";
import { bouncerBank } from "./bouncer.ts";
import { timeOfDayAt } from "./timeOfDay.ts";
import { coatCheckBank } from "./coat-check.ts";
import { LINE_BANKS } from "./index.ts";
import { pitCrewBank } from "./pit-crew.ts";
import {
  ROLE_IDS,
  SITUATION_IDS,
  TIME_OF_DAY_IDS,
  type DialogueSituation,
  type LineEntry,
  type RoleBank,
} from "./types.ts";
import { isOneOf, typedKeys } from "../core/typed.ts";
import { ROOMS } from "../rooms.ts";

const REQUIRED_SITUATIONS: DialogueSituation[] = [
  "greeting-first",
  "tapped",
  "idle",
  "goodbye",
];
const ALLOWED_PLACEHOLDERS = new Set([
  "name",
  "item",
  "place",
  "drink",
  "theme",
]);
const MIN_LINES_PER_SITUATION = 10;
const MIN_TOTAL_LINES = 1500;
// Drug words may appear only in these situations.
const DRUG_SITUATIONS = new Set<DialogueSituation>([
  "state-high",
  "state-tripping",
  "state-rolling",
  "state-wired",
]);

// Patterns avoid spelling out slurs and brand names in full where a stem works.
const BANNED_PATTERNS: Array<[string, RegExp]> = [
  [
    "fast-food brand",
    /\bmc\s?donald'?s\b|\bburger king\b|\bwendy'?s\b|\bkfc\b|\btaco bell\b|\bpopeyes\b|\bjollibee\b/i,
  ],
  [
    "fast-food brand",
    /\bdunkin\b|\bchick-?fil-?a\b|\bdairy queen\b|\bsubway sandwich/i,
  ],
  [
    "cosmetics brand",
    /\bsephora\b|\bmaybelline\b|\bl'?or[eé]al\b|\brevlon\b|\bclinique\b|\bestee lauder\b/i,
  ],
  [
    "cosmetics brand",
    /\bglossier\b|\bfenty\b|\burban decay\b|\bmilani\b|\bh ?& ?m\b/i,
  ],
  [
    "car brand",
    /\btoyota\b|\bhonda\b|\bbmw\b|\bmercedes\b|\btesla\b|\bferrari\b|\blamborghini\b/i,
  ],
  [
    "car brand",
    /\bporsche\b|\bchevrolet\b|\bvolkswagen\b|\bhyundai\b|\bnissan\b|\bsubaru\b|\bjeep\b/i,
  ],
  ["car brand", /\bFord\b/],
  [
    "brand",
    /\bnike\b|\badidas\b|\bgucci\b|\bprada\b|\bchanel\b|\blouis vuitton\b|\bsanrio\b|\bhello kitty\b/i,
  ],
  [
    "brand",
    /\bcoca-?cola\b|\bpepsi\b|\bstarbucks\b|\bred bull\b|\bspotify\b|\bnetflix\b|\buber\b/i,
  ],
  [
    "brand",
    /\bgoogle\b|\binstagram\b|\btik ?tok\b|\bamazon\b|\bwalmart\b|\bdisney\b|\bclub penguin\b/i,
  ],
  [
    "brand",
    /\bseafood city\b|\bh ?mart\b|\bjameson\b|\bjack daniel|\bhennessy\b|\bsmirnoff\b|\bheineken\b|\bbud light\b/i,
  ],
  ["doll brand", /\bb[a@4]r\W?b[i1!l]e\b/i],
  [
    "slur",
    /\bn[i1!]+g+(?:a|er|ah|uh)?s?\b|\bf[a@4]+g+(?:s|ot|ots|y)?\b|\bdyke/i,
  ],
  [
    "slur",
    /\bkikes?\b|\bchinks?\b|\bspics?\b|\bwetback|\btrann(?:y|ies)\b|\bretard(?:s|ed)?\b|\bspaz\b|\bgooks?\b|\bbeaners?\b|\bcoons?\b/i,
  ],
];

const DRUG_PATTERN =
  /\b(weed|marijuana|cannabis|joints?|blunts?|edibles?|shrooms?|mushrooms?|molly|cocaine|coke|lsd|acid|pills?|dope|stoned|420|high|trippy|tripping)\b/i;

// Alcohol talk is for 18+ servers; at 13+ it must be tagged `tier: "adult"`.
// The drunk situations never come up at 13+ (buzz cannot rise).
const ALCOHOL_PATTERN =
  /\b(beers?|wines?|cocktails?|whisk(e)?y|vodka|tequila|soju|sake|champagne|prosecco|mojitos?|margaritas?|martinis?|rum|gin|lager|bourbon|spritz|sangria|liquor|alcohol\w*|tipsy|booze|boozy|hangover|sommelier|something strong|nightcap|on tap|spirits|kegs?|cheers to|drinks are on the (?:regulars|house)|drinks come in|dinner, drinks)\b|\bshots? of\b|\b(no more|take a|do a|a) shots?\b/i;
const DRUNK_SITUATIONS = new Set<DialogueSituation>(["state-drunk"]);

function textOf(entry: LineEntry): string {
  return typeof entry === "string" ? entry : entry.text;
}

function entriesOf(
  bank: RoleBank,
): Array<[DialogueSituation, readonly LineEntry[]]> {
  return typedKeys(bank).flatMap((situation) => {
    const entries = bank[situation];
    return entries ? [[situation, entries]] : [];
  });
}

test("every role has a line bank and no extra banks exist", () => {
  assert.deepEqual(Object.keys(LINE_BANKS).sort(), [...ROLE_IDS].sort());
});

for (const role of ROLE_IDS) {
  test(`${role} has the required situations with enough lines each`, () => {
    const bank = LINE_BANKS[role];
    for (const situation of REQUIRED_SITUATIONS) {
      assert.ok(bank[situation], `${role} is missing ${situation}`);
    }
    for (const [situation, entries] of entriesOf(bank)) {
      assert.ok(
        entries.length >= MIN_LINES_PER_SITUATION,
        `${role}/${situation} has ${entries.length} lines`,
      );
    }
  });

  test(`${role} uses only known situations, with no duplicate lines`, () => {
    const seen = new Set<string>();
    for (const [situation, entries] of entriesOf(LINE_BANKS[role])) {
      assert.ok(
        isOneOf(SITUATION_IDS, situation),
        `${role} has unknown ${situation}`,
      );
      for (const entry of entries) {
        const text = textOf(entry);
        assert.ok(
          text.trim().length > 0,
          `${role}/${situation} has an empty line`,
        );
        assert.ok(
          text.length <= 140,
          `${role}/${situation} line too long: ${text}`,
        );
        assert.equal(seen.has(text), false, `${role} repeats: ${text}`);
        seen.add(text);
      }
    }
  });

  test(`${role} uses only allowed placeholders and no stray braces`, () => {
    for (const [situation, entries] of entriesOf(LINE_BANKS[role])) {
      for (const entry of entries) {
        const text = textOf(entry);
        for (const match of text.matchAll(/\{([^}]*)\}/g)) {
          assert.ok(
            ALLOWED_PLACEHOLDERS.has(match[1]),
            `${role}/${situation} has {${match[1]}}`,
          );
        }
        const withoutPlaceholders = text.replace(
          /\{(name|item|place|drink|theme)\}/g,
          "",
        );
        assert.doesNotMatch(
          withoutPlaceholders,
          /[{}]/,
          `${role}/${situation}: ${text}`,
        );
      }
    }
  });

  test(`${role} avoids banned brands, slurs and drug words outside the drug state situations`, () => {
    for (const [situation, entries] of entriesOf(LINE_BANKS[role])) {
      for (const entry of entries) {
        const text = textOf(entry);
        for (const [label, pattern] of BANNED_PATTERNS) {
          assert.doesNotMatch(
            text,
            pattern,
            `${role}/${situation} has a ${label}: ${text}`,
          );
        }
        // 18+ lines may talk about weed (the Green Haze lounger does)
        const adult = typeof entry !== "string" && entry.when?.tier === "adult";
        if (!DRUG_SITUATIONS.has(situation) && !adult) {
          assert.doesNotMatch(
            text,
            DRUG_PATTERN,
            `${role}/${situation} has a drug word: ${text}`,
          );
        }
      }
    }
  });
}

for (const role of ROLE_IDS) {
  test(`${role} has no alcohol talk at 13+ and enough lines left`, () => {
    const offenders: string[] = [];
    for (const [situation, entries] of entriesOf(LINE_BANKS[role])) {
      const teen = entries.filter(
        (e) => typeof e === "string" || e.when?.tier !== "adult",
      );
      assert.ok(
        teen.length >= MIN_LINES_PER_SITUATION,
        `${role}/${situation} has ${teen.length} 13+ lines`,
      );
      if (DRUNK_SITUATIONS.has(situation)) continue;
      for (const entry of teen) {
        if (ALCOHOL_PATTERN.test(textOf(entry)))
          offenders.push(`${role}/${situation}: ${textOf(entry)}`);
      }
    }
    assert.deepEqual(offenders, []);
  });
}

test("the bank meets the target size", () => {
  const total = ROLE_IDS.reduce(
    (sum, role) =>
      sum +
      entriesOf(LINE_BANKS[role]).reduce(
        (count, [, entries]) => count + entries.length,
        0,
      ),
    0,
  );
  assert.ok(total >= MIN_TOTAL_LINES, `only ${total} lines`);
});

test("the pit crew has at least 10 lines for a finished race", () => {
  assert.ok((pitCrewBank["event-ride-ended"] ?? []).length >= 10);
});

test("street vendors have ten usable lines per situation without venue context", () => {
  for (const situation of REQUIRED_SITUATIONS) {
    const seen = new Set<string>();
    for (let i = 0; i < 10; i++) {
      seen.add(
        pickLine({
          role: "street-food-vendor",
          situation,
          bank: LINE_BANKS["street-food-vendor"],
          rng: () => i / 10,
          tier: "teen",
        }).text,
      );
    }
    assert.equal(seen.size, 10, situation);
  }
});

test("the Precinct desk sergeant has ten venue lines per situation", () => {
  for (const situation of [
    "greeting-first",
    "tapped",
    "idle",
    "goodbye",
  ] as const) {
    const seen = new Set<string>();
    for (let i = 0; i < 40; i++) {
      const line = pickLine({
        role: "police",
        situation,
        bank: LINE_BANKS.police,
        context: { venue: "precinct", name: "Mango" },
        rng: () => i / 40,
        tier: "teen",
      });
      if (line.text.length > 0) seen.add(line.text);
    }
    const venue = (LINE_BANKS.police[situation] ?? []).filter(
      (l) => typeof l !== "string" && l.when?.venue === "precinct",
    );
    assert.ok(venue.length >= 10, `${situation}: ${venue.length} venue lines`);
    assert.ok(seen.size >= 10, `${situation}: ${seen.size} distinct`);
  }
});

test("fight witnesses use ten distinct reactions without traffic-specific lines", () => {
  const lines = LINE_BANKS["fight-witness"]["action-saw-fight"] ?? [];
  assert.equal(new Set(lines).size, 10);
  for (const line of lines) {
    assert.equal(typeof line, "string");
    assert.doesNotMatch(String(line), /\b(car|road|drive|driver|driving)\b/i);
  }
});

test("the Sunny Acres farmhand has ten venue lines per required situation", () => {
  for (const situation of REQUIRED_SITUATIONS) {
    const venue = (LINE_BANKS.farmhand[situation] ?? []).filter(
      (l) => typeof l !== "string" && l.when?.venue === "farm",
    );
    assert.ok(venue.length >= 10, `${situation}: ${venue.length} venue lines`);
    const seen = new Set<string>();
    for (let i = 0; i < 40; i++) {
      const line = pickLine({
        role: "farmhand",
        situation,
        bank: LINE_BANKS.farmhand,
        context: { venue: "farm", name: "Sam" },
        rng: () => i / 40,
        tier: "teen",
      });
      if (line.text.length > 0 && line.text !== "...") seen.add(line.text);
    }
    assert.ok(seen.size >= 10, `${situation}: ${seen.size} distinct`);
  }
});

test("Sloane has ten Catwalk runway-theme lines, every one naming the theme", () => {
  const lines = (coatCheckBank["runway-theme"] ?? []).map((entry) =>
    typeof entry === "string" ? { text: entry } : entry,
  );
  assert.ok(lines.length >= 10, `${lines.length} lines`);
  for (const line of lines) {
    assert.ok("when" in line && line.when?.venue === "catwalk", line.text);
  }
  // she greets with these, so each one has to say which theme it is
  for (const line of lines) assert.ok(line.text.includes("{theme}"), line.text);
});

test("every time-limited line names a part of the day that some hour maps to", () => {
  const reachable = new Set<string>();
  for (let hour = 0; hour < 24; hour++) reachable.add(timeOfDayAt(hour));
  let timed = 0;
  for (const [role, bank] of Object.entries(LINE_BANKS))
    for (const [situation, lines] of Object.entries(bank))
      for (const line of lines) {
        if (typeof line === "string" || !line.when?.time) continue;
        timed += 1;
        const times = [line.when.time].flat();
        assert.ok(
          times.some((t) => reachable.has(t)),
          `${role}/${situation}: ${line.text}`,
        );
      }
  assert.ok(timed >= 6, `${timed} timed lines`);
});

test("a time of day in the context lets the bouncer's evening line play", async () => {
  await loadDialogue();
  const evening = (bouncerBank.evening ?? []).find(
    (l) => typeof l !== "string" && l.when?.time,
  );
  assert.ok(evening && typeof evening !== "string");
  const said = new Set<string>();
  for (let seed = 0; seed < 300; seed++)
    said.add(
      pickLine({
        role: "bouncer",
        situation: "evening",
        context: { time: timeOfDayAt(18), name: "Mango" },
        rng: seededRng(seed),
      }).text,
    );
  assert.ok(said.has(evening.text.replace("{name}", "Mango")));
});

test("every venue a line is limited to is a real room", () => {
  const unknown: string[] = [];
  for (const [role, bank] of Object.entries(LINE_BANKS))
    for (const [situation, lines] of Object.entries(bank))
      for (const line of lines) {
        if (typeof line === "string") continue;
        const { venue } = line.when ?? {};
        for (const v of typeof venue === "string" ? [venue] : (venue ?? []))
          if (!Object.hasOwn(ROOMS, v))
            unknown.push(`${role}/${situation}: ${v}`);
      }
  assert.deepEqual(unknown, []);
});

test("time-limited lines never leave a situation under 10 lines at any hour", () => {
  const short: string[] = [];
  for (const [role, bank] of Object.entries(LINE_BANKS))
    for (const [situation, lines] of Object.entries(bank)) {
      // only banks that already had 10+ lines count; shorter ones are checked elsewhere
      if (lines.length < 10) continue;
      for (const time of TIME_OF_DAY_IDS) {
        const reachable = lines.filter(
          (line) =>
            typeof line === "string" ||
            !line.when?.time ||
            [line.when.time].flat().includes(time),
        );
        if (reachable.length < 10) short.push(`${role}/${situation}@${time}`);
      }
    }
  assert.deepEqual(short, []);
});

test("extended state-high banks have 10+ lines with zoning-out mid-sentence talk", () => {
  for (const role of [
    "snack-cashier",
    "regular",
    "ride-operator",
    "lifeguard",
    "club-dancer",
  ] as const) {
    const entries = LINE_BANKS[role]["state-high"] ?? [];
    assert.ok(entries.length >= 10, `${role}: ${entries.length} lines`);
    const zoningOut = entries.filter((entry) => textOf(entry).includes("..."));
    assert.ok(
      zoningOut.length >= 3,
      `${role}: only ${zoningOut.length} zoning-out lines`,
    );
  }
});
