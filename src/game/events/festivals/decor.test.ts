// Festival decor eligibility, channel arbitration, safe placement and range.
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  FESTIVALS,
  type FestivalDefinition,
  type FestivalId,
} from "./registry.ts";
import {
  festivalDecor,
  festivalSound,
  visibleFestivalSites,
  FESTIVAL_SITES,
  type DecorClock,
} from "./decor.ts";
import { fixturePieces } from "./fixturePieces.ts";

function enabled(id: FestivalId): FestivalDefinition {
  const definition = FESTIVALS.find((f) => f.id === id);
  assert.ok(definition);
  return { ...definition, status: "enabled" };
}
const lunar = enabled("lunar-new-year");
const at: DecorClock = { nowMs: Date.UTC(2027, 1, 10, 12), source: "live" };
const market = {
  kind: "neighborhood",
  neighborhood: "chinatown-koreatown",
} as const;

test("live, public preview and dev use their respective eligibility and clear at rollover", () => {
  assert.deepEqual(festivalDecor(at, "teen", market), []);
  assert.deepEqual(
    festivalDecor({ ...at, source: "url-preview" }, "teen", market),
    [],
  );
  assert.equal(
    festivalDecor({ ...at, source: "dev-preview" }, "teen", market).length,
    4,
  );
  assert.equal(festivalDecor(at, "teen", market, [lunar]).length, 4);
  assert.deepEqual(
    festivalDecor({ ...at, nowMs: Date.UTC(2027, 1, 21, 5) }, "teen", market, [
      lunar,
    ]),
    [],
  );
  assert.deepEqual(
    festivalDecor(at, "teen", { kind: "room", room: "ice-rink" }, [lunar]),
    [],
  );
});

test("each eligible channel has one priority winner with stable IDs and nested tier filtering", () => {
  const other: FestivalDefinition = {
    ...lunar,
    id: "valentine-masquerade",
    decor: [
      { channel: "facade", priority: 1000, minimumTier: "adult" },
      { channel: "stall", priority: 1000, minimumTier: "teen" },
      ...lunar.decor.filter((d) => d.channel === "ambience"),
    ],
  };
  const teen = festivalDecor(at, "teen", market, [other, lunar]);
  assert.equal(teen.find((d) => d.channel === "facade")?.festival, lunar.id);
  assert.equal(teen.find((d) => d.channel === "stall")?.festival, other.id);
  assert.equal(teen.find((d) => d.channel === "ambience")?.festival, lunar.id);
  assert.deepEqual(teen, festivalDecor(at, "teen", market, [lunar, other]));
  assert.equal(
    festivalDecor(at, "adult", market, [other, lunar]).find(
      (d) => d.channel === "facade",
    )?.festival,
    other.id,
  );
  assert.deepEqual(
    festivalDecor(at, "teen", market, [{ ...lunar, minimumTier: "adult" }]),
    [],
  );
});

test("stage decor is limited to a reserved session, with preview and live boundaries", () => {
  const gala = enabled("halloween-night");
  const club = { kind: "room", room: "velvet-room" } as const;
  for (const [nowMs, expected] of [
    [Date.UTC(2027, 9, 31, 22, 59), false],
    [Date.UTC(2027, 9, 31, 23), true],
    [Date.UTC(2027, 10, 1, 3), false],
  ] as const) {
    assert.equal(
      festivalDecor({ nowMs, source: "live" }, "teen", club, [gala]).some(
        (d) => d.channel === "stage",
      ),
      expected,
    );
  }
  assert.equal(
    festivalDecor(
      { nowMs: Date.UTC(2027, 9, 31, 23), source: "dev-preview" },
      "teen",
      club,
    ).some((d) => d.channel === "stage"),
    true,
  );
});

test("streaming ranges and room matching only return explicitly registered winning sites", () => {
  const winners = festivalDecor(at, "teen", market, [lunar]);
  const site = FESTIVAL_SITES.find((s) => s.location.kind === "neighborhood");
  assert.ok(site);
  assert.ok(
    visibleFestivalSites(winners, market, "low", [site.at[0], site.at[2]])
      .length > 0,
  );
  assert.deepEqual(visibleFestivalSites(winners, market, "high", [0, 0]), []);
  assert.deepEqual(
    visibleFestivalSites([], market, "low", [site.at[0], site.at[2]]),
    [],
  );
  assert.deepEqual(visibleFestivalSites(winners, market, "low"), []);
  const ramen = { kind: "room", room: "ramen-shop" } as const;
  const roomWinners = festivalDecor(at, "teen", ramen, [lunar]);
  assert.ok(visibleFestivalSites(roomWinners, ramen, "low").length > 0);
});

test("fixture kits remain overhead, deterministic, and bounded in low detail", () => {
  for (const site of FESTIVAL_SITES) {
    const low = fixturePieces(site, "low");
    const high = fixturePieces(site, "high");
    assert.ok(
      low.length > 0 && low.length <= high.length && high.length < 120,
      site.id,
    );
    if (site.kit !== "stall") assert.ok(high.length > low.length, site.id);
    assert.deepEqual(low, fixturePieces(site, "low"));
    for (const p of high) {
      assert.ok(
        site.at[1] +
          p.at[1] -
          (Math.abs(Math.sin(p.tilt)) * p.size[0] +
            Math.abs(Math.cos(p.tilt)) * p.size[1]) /
            2 >=
          2.15,
        `${site.id} ${p.kind}`,
      );
      assert.ok(p.size.every((n) => n > 0 && Number.isFinite(n)));
    }
  }
});

test("ambience follows its own winner and nearest site, independent of fixture channels", () => {
  const winners = festivalDecor(at, "teen", market, [lunar]);
  assert.equal(festivalSound(winners, market, [280, 46.3]), "market");
  assert.equal(festivalSound(winners, market, [325, 46.3]), undefined);
  assert.equal(festivalSound(winners, market), undefined);
  assert.equal(
    festivalSound(
      winners.filter((w) => w.channel !== "ambience"),
      market,
      [280, 46.3],
    ),
    undefined,
  );
  const fair = { kind: "room", room: "amusement-park" } as const;
  const july = { nowMs: Date.UTC(2027, 6, 15), source: "live" } as const;
  const fairWinners = festivalDecor(july, "teen", fair, [
    enabled("boardwalk-fair"),
  ]);
  assert.equal(festivalSound(fairWinners, fair), "fair");
  assert.deepEqual(
    visibleFestivalSites(fairWinners, fair, "low", [0, -55]),
    [],
  );
  assert.equal(
    visibleFestivalSites(fairWinners, fair, "high", [0, -55]).length,
    1,
  );
  assert.equal(festivalSound(fairWinners, fair, [0, -55]), undefined);
});

test("overlapping stage sessions use reservation priority then stable session ID", () => {
  const gala = enabled("halloween-night");
  const room = { kind: "room", room: "velvet-room" } as const;
  const clock = {
    nowMs: Date.UTC(2027, 9, 31, 23, 30),
    source: "live",
  } as const;
  const session = gala.sessions[0];
  assert.ok(session);
  const stronger = {
    ...session,
    id: "stronger",
    priority: session.priority + 2,
  };
  const extra = {
    ...gala,
    id: "valentine-masquerade" as const,
    sessions: [session, stronger],
  };
  assert.equal(
    festivalDecor(clock, "teen", room, [gala, extra]).find(
      (d) => d.channel === "stage",
    )?.festival,
    extra.id,
  );
  // The longer occurrence sorts first, while the gala has the smaller stable
  // session ID. First-wins arbitration would incorrectly keep the longer one.
  const tie = {
    ...extra,
    rule: {
      start: { kind: "fixed", month: 10, day: 30 },
      end: { kind: "fixed", month: 10, day: 31 },
    },
    sessions: [session, { ...session, id: "zzz" }],
  } satisfies FestivalDefinition;
  assert.equal(
    festivalDecor(clock, "teen", room, [tie, gala]).find(
      (d) => d.channel === "stage",
    )?.festival,
    gala.id,
  );
});

test("the themed crest is optional and independent of the stall roof", () => {
  const roof = FESTIVAL_SITES.find((s) => s.id === "lunar-market-roof");
  assert.ok(roof);
  const { ornament: _, ...plain } = roof;
  const base = fixturePieces(plain, "low"),
    decorated = fixturePieces(roof, "low");
  assert.equal(decorated.length - base.length, 10);
  assert.deepEqual(decorated.slice(10), base);
});
