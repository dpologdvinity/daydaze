// The screenshot token language: registry names, raw queries, presets, turns,
// viewport sizes, the hard error on bad tokens, sharding and the gallery README.
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { ADULT_ROOMS } from "../../src/game/core/age.ts";
import { BUILDINGS } from "../../src/game/city/layout.ts";
import { spotFor } from "../../src/game/city/spots.ts";
import {
  LOW_CALL_BUDGET,
  LOW_TRI_BUDGET,
  expandShots,
  galleryMarkdown,
  parseStats,
  runGallery,
  shard,
  spotIds,
} from "./shot-plan.ts";

const known = (n: string) => n === "yacht" || n === "club-pulse";

test("registry names pass through; unknown names fail loudly", () => {
  assert.deepEqual(expandShots(["yacht"], known), [
    { name: "yacht", token: "yacht" },
  ]);
  assert.throws(() => expandShots(["yacht", "nope"], known), /nope/);
});

test("a raw query is named by its slug and keeps its flags", () => {
  const [shot] = expandShots(
    ["room=city&at=10,5&yaw=1.57&view=full&time=21:00"],
    known,
  );
  assert.equal(shot?.name, "room-city-at-10-5-yaw-1-57-view-full-time-21-00");
  assert.equal(shot?.query, "room=city&at=10,5&yaw=1.57&view=full&time=21:00");
});

test("camera overrides dist, pitch, fov, height pass through query", () => {
  const [shot] = expandShots(
    ["spot=pulse&dist=12&pitch=15&fov=45&height=2.5"],
    known,
  );
  assert.equal(shot?.query, "spot=pulse&dist=12&pitch=15&fov=45&height=2.5");
});

test("heist and heistend pass through query", () => {
  const [shot] = expandShots(
    ["room=city&heist=30&heistend=caught&at=-170,9"],
    known,
  );
  assert.equal(shot?.query, "room=city&heist=30&heistend=caught&at=-170,9");
});

test("lineup=1 sets lineup flag, strips it from query, and preserves it in token", () => {
  const [shot] = expandShots(
    [
      "name=item-top-baby-tee-front&lineup=1&shot=body&wears=baby-tee~d8d4e0&studio=1&cam=0,1.15,2.1&target=0,1.10,0",
    ],
    known,
  );
  assert.equal(shot?.lineup, true);
  assert.equal(
    shot?.query,
    "shot=body&wears=baby-tee~d8d4e0&studio=1&cam=0,1.15,2.1&target=0,1.10,0",
  );
  assert.deepEqual(expandShots([shot?.token ?? ""], known), [shot]);
  assert.throws(
    () => expandShots(["name=bad&lineup=2&shot=body"], known),
    /lineup must be 1/,
  );
});

test("chase passes through query", () => {
  const [shot] = expandShots(["room=city&chase=32&at=55,10"], known);
  assert.equal(shot?.query, "room=city&chase=32&at=55,10");
});

test("a bad query is rejected before any browser starts", () => {
  for (const bad of [
    "room=city;rm",
    "room=city&x=$(id)",
    "room=City",
    "name=Bad&room=city",
    "room=club&turn=4",
    "room=city&at=0,0&turn=0",
    "room=city&w=1920",
    "room=city&w=99999&h=1080",
    "name=x",
    "room=city&&view=full",
    "spot=nowhere",
  ])
    assert.throws(() => expandShots([bad], known), /bad shots/, bad);
});

test("a query key may contain digits after its first letter (eye2=...)", () => {
  const [shot] = expandShots(["shot=face&eye2=3f7a4a&lineup=1"], known);
  assert.equal(shot?.query, "shot=face&eye2=3f7a4a");
});

test("an unknown spot id lists close building ids", () => {
  const [id] = spotIds();
  assert.ok(id);
  const part = id.slice(0, 4);
  assert.throws(() => expandShots([`spot=${part}`], known), /did you mean/);
  assert.throws(
    () => expandShots([`spot=${id}zz`], known),
    (e: Error) =>
      e.message.split("did you mean: ")[1]?.split(", ").includes(id) === true ||
      e.message.includes(`${id}?`),
  );
  assert.throws(() => expandShots(["spot=qqqq"], known), /--list-spots/);
});

test("turn=N gives N evenly spaced headings named -NN", () => {
  const shots = expandShots(["name=sq&room=city&at=0,0&turn=4"], known);
  assert.deepEqual(
    shots.map((s) => s.name),
    ["sq-00", "sq-01", "sq-02", "sq-03"],
  );
  assert.deepEqual(
    shots.map((s) => new URLSearchParams(s.query).get("yaw")),
    ["0.000", "1.571", "3.142", "4.712"],
  );
  // the canonical token expands back to the same one shot
  for (const s of shots) assert.deepEqual(expandShots([s.token], known), [s]);
});

test("a spot's turn starts from the spot's own heading", () => {
  const [first] = expandShots(["spot=pulse&turn=4"], known);
  assert.equal(
    new URLSearchParams(first?.query).get("yaw"),
    spotFor("pulse")?.yaw.toFixed(3),
  );
});

test("w and h set the viewport and stay out of the page's query", () => {
  const [shot] = expandShots(
    ["name=hero&room=pulse&quality=high&w=1920&h=1080"],
    known,
  );
  assert.deepEqual(shot?.viewport, { width: 1920, height: 1080 });
  assert.equal(shot?.query, "room=pulse&quality=high");
});

test("tour is every all-ages room and every door, with no repeats", () => {
  const tour = expandShots(["tour", "all-rooms"], known);
  const rooms = tour.filter((s) => s.name.startsWith("tour-room-"));
  const spots = tour.filter((s) => s.name.startsWith("tour-spot-"));
  assert.equal(spots.length, BUILDINGS.filter((b) => b.door).length);
  assert.equal(rooms.length + spots.length, tour.length);
  for (const id of ADULT_ROOMS)
    assert.ok(!rooms.some((s) => s.name === `tour-room-${id}`), id);
  assert.ok(rooms.some((s) => s.query === "room=city"));
});

test("tour also shoots the registry names a PR can attach", () => {
  const tour = expandShots(["tour"], known, ["yacht", "club-pulse"]);
  assert.ok(tour.some((s) => s.name === "club-pulse"));
  assert.equal(
    expandShots(["all-rooms"], known, ["yacht"]).some(
      (s) => s.name === "yacht",
    ),
    false,
  );
});

test("shards deal round-robin and never come out empty", () => {
  const shots = expandShots(["all-rooms"], known);
  const chunks = shard(shots, 6);
  assert.equal(chunks.length, 6);
  assert.equal(chunks.flat().length, shots.length);
  assert.deepEqual(shard(shots.slice(0, 2), 6).length, 2);
  assert.deepEqual(shard(shots.slice(0, 2), Number.NaN).length, 1);
});

test("the gallery groups images and shows their numbers", () => {
  const md = galleryMarkdown(
    ["tour-room-city.jpg", "yacht.png", "stats.jsonl", "tour-spot-pulse.jpg"],
    parseStats(
      '{"name":"yacht","frames":9,"calls":120,"triangles":45678,"seconds":40}\n{"broken\n',
    ),
    { ref: "main", sha: "abcdef0123", repo: "o/r", time: "2026-11-18T00:00Z" },
  );
  assert.match(md, /^# Screenshots: main/);
  assert.match(
    md,
    /## Rooms \(1\)[\s\S]*## City spots \(1\)[\s\S]*## Other shots \(1\)/,
  );
  assert.match(md, /120 calls, 46k triangles/);
  assert.match(md, /`city`/);
  // shards append stats; a killed one leaves a half line, which is skipped
  assert.equal(parseStats('{"name":"a"}\nnot json\n').length, 0);
  assert.doesNotMatch(md, /stats\.jsonl/);
  assert.match(md, /<a href="yacht\.png"><img src="yacht\.png"/);
  // a base URL makes the grid render away from the files: in a run summary or PR comment
  const remote = galleryMarkdown(["yacht.png"], [], {
    ref: "main",
    sha: "abcdef0123",
    repo: "o/r",
    time: "2026-11-18T00:00Z",
    base: "https://x.test/r/",
  });
  assert.match(
    remote,
    /<a href="https:\/\/x\.test\/r\/yacht\.png"><img src="https:\/\/x\.test\/r\/yacht\.png"/,
  );
  // HTML special characters in filenames and base URLs are escaped without breaking links
  const escaped = galleryMarkdown(['a&b"c<d>.png'], [], {
    ref: "main",
    sha: "abcdef0123",
    repo: "o/r",
    time: "2026-11-18T00:00Z",
    base: "https://x.test/r?x=1&y=2/",
  });
  assert.match(
    escaped,
    /<a href="https:\/\/x\.test\/r\?x=1&amp;y=2\/a&amp;b&quot;c&lt;d&gt;\.png"><img src="https:\/\/x\.test\/r\?x=1&amp;y=2\/a&amp;b&quot;c&lt;d&gt;\.png" alt="a&amp;b&quot;c&lt;d&gt;">/,
  );
  // normal low-tier shot gets no warning
  assert.doesNotMatch(md, /⚠️/);
});

test("gallery flags over-budget and 0-frame low-tier shots but skips quality-high/ultra budgets", () => {
  const meta = {
    ref: "feat/test",
    sha: "abcdef0123",
    repo: "o/r",
    time: "2026-11-18T00:00Z",
  };
  const md = galleryMarkdown(
    [
      "ok-room.png",
      "heavy-calls.png",
      "heavy-tris.png",
      "zero-frames.png",
      "city-quality-high.png",
      "city-quality-ultra.png",
    ],
    [
      {
        name: "ok-room",
        frames: 10,
        calls: 120,
        triangles: 46_000,
        seconds: 5,
      },
      {
        name: "heavy-calls",
        frames: 10,
        calls: LOW_CALL_BUDGET,
        triangles: 50_000,
        seconds: 5,
      },
      {
        name: "heavy-tris",
        frames: 10,
        calls: 100,
        triangles: LOW_TRI_BUDGET,
        seconds: 5,
      },
      {
        name: "zero-frames",
        frames: 0,
        calls: 10,
        triangles: 1000,
        seconds: 2,
      },
      {
        name: "city-quality-high",
        frames: 10,
        calls: 420,
        triangles: 800_000,
        seconds: 9,
      },
      {
        name: "city-quality-ultra",
        frames: 10,
        calls: 600,
        triangles: 1_200_000,
        seconds: 12,
      },
    ],
    meta,
  );

  // header summary lists only the 3 flagged shots before the image sections
  const header = md.split("\n## ")[0] ?? "";
  assert.match(header, /⚠️ \*\*Warnings \(3\):\*\*/);
  assert.match(header, /`heavy-calls` \(250 calls \(>=250\)\)/);
  assert.match(header, /`heavy-tris` \(600k tris \(>=600k\)\)/);
  assert.match(header, /`zero-frames` \(0 frames\)/);
  assert.doesNotMatch(header, /ok-room|quality-high|quality-ultra/);

  // cells show badges only for the flagged shots
  assert.match(md, /`ok-room`<br>120 calls, 46k triangles \|/);
  assert.match(
    md,
    /`heavy-calls`<br>250 calls, 50k triangles ⚠️ 250 calls \(&gt;=250\)/,
  );
  assert.match(
    md,
    /`heavy-tris`<br>100 calls, 600k triangles ⚠️ 600k tris \(&gt;=600k\)/,
  );
  assert.match(md, /`zero-frames`<br>10 calls, 1k triangles ⚠️ 0 frames/);
  assert.match(md, /`city-quality-high`<br>420 calls, 800k triangles \|/);
  assert.match(md, /`city-quality-ultra`<br>600 calls, 1200k triangles \|/);
});

test("requested quality overrides names and duplicate formats count once", () => {
  const md = galleryMarkdown(
    ["hero.png", "hero.jpg", "quality-high.png"],
    [
      {
        name: "hero",
        quality: "high",
        frames: 10,
        calls: 500,
        triangles: 900000,
        seconds: 2,
      },
      {
        name: "quality-high",
        quality: "low",
        frames: 10,
        calls: 500,
        triangles: 900000,
        seconds: 2,
      },
    ],
    { ref: "main", sha: "1234567", repo: "o/r", time: "now" },
  );
  assert.match(md, /Warnings \(1\)/);
  assert.doesNotMatch(md.split("\n## ")[0] ?? "", /`hero`/);
  const duplicate = galleryMarkdown(
    ["hero.png", "hero.jpg"],
    [
      {
        name: "hero",
        quality: "low",
        frames: 0,
        calls: 0,
        triangles: 0,
        seconds: 2,
      },
    ],
    { ref: "main", sha: "1234567", repo: "o/r", time: "now" },
  );
  assert.match(duplicate, /Warnings \(1\)/);
  assert.equal(
    parseStats(
      '{"name":"hero","quality":"ultra","frames":1,"calls":500,"triangles":900000,"seconds":1}',
    )[0]?.quality,
    "ultra",
  );
});

test("galleryMarkdown hides unchanged shots and labels changed/new ones when diff is set", () => {
  const md = galleryMarkdown(["changed.png", "same.png", "fresh.png"], [], {
    ref: "fix/test",
    sha: "abcdef1234567",
    repo: "dpologdvinity/daydaze",
    time: "2026-12-22T00:00:00Z",
    diff: {
      changed: { changed: 12.5 },
      unchanged: ["same"],
      added: ["fresh"],
    },
  });
  assert.ok(md.includes("2 changed/new of 3 captured (1 unchanged, hidden)"));
  assert.ok(md.includes('src="changed.png"'));
  assert.ok(md.includes("12.5% changed"));
  assert.ok(md.includes('src="fresh.png"'));
  assert.ok(md.includes("new"));
  assert.ok(!md.includes('src="same.png"'));
  assert.ok(md.includes("Unchanged (identical to `main`, hidden): `same`."));

  const allSame = galleryMarkdown(["same.png"], [], {
    ref: "fix/test",
    sha: "abcdef1234567",
    repo: "dpologdvinity/daydaze",
    time: "2026-12-22T00:00:00Z",
    diff: { changed: {}, unchanged: ["same"], added: [] },
  });
  assert.ok(!allSame.includes("<img "));
  assert.ok(allSame.includes("No visual change detected versus `main`."));

  const paired = galleryMarkdown(["changed.png"], [], {
    ref: "fix/test",
    sha: "abcdef1234567",
    repo: "dpologdvinity/daydaze",
    time: "2026-12-22T00:00:00Z",
    diff: {
      changed: { changed: 8.2 },
      unchanged: [],
      added: [],
      baselines: { changed: "tour-room-changed.jpg" },
    },
  });
  assert.ok(paired.includes("| Before (`main`) | After (PR) |"));
  assert.ok(
    paired.includes(
      "https://raw.githubusercontent.com/dpologdvinity/daydaze/screenshots/main/tour-room-changed.jpg",
    ),
  );
});

test("the gallery command reads visual diffs and falls back to all images if unavailable", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "daydaze-gallery-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  for (const name of ["changed", "same", "fresh"]) {
    writeFileSync(join(dir, name + ".png"), "");
  }
  const diffFile = join(dir, "diff.json");
  const args = ["--gallery", dir, "fix/test", "abcdef123", "--diff", diffFile];
  const readGallery = () => readFileSync(join(dir, "README.md"), "utf8");

  writeFileSync(
    diffFile,
    JSON.stringify({
      changed: { changed: 8.2, fresh: "invalid" },
      unchanged: ["same", null],
      added: ["fresh", false],
      baselines: { changed: "tour-room-changed.jpg", fresh: 1 },
    }),
  );
  runGallery(args);
  const markdown = readGallery();
  assert.ok(markdown.includes("| Before (`main`) | After (PR) |"));
  assert.match(markdown, /tour-room-changed\.jpg/);
  assert.match(markdown, /8\.2% changed/);
  assert.match(markdown, /\*\(new shot\)\*.*fresh\.png/);
  assert.doesNotMatch(markdown, /src="same\.png"/);

  for (const diff of ["{", "[]", undefined]) {
    if (diff === undefined) rmSync(diffFile);
    else writeFileSync(diffFile, diff);
    runGallery(args);
    assert.match(readGallery(), /3 images/);
    assert.match(readGallery(), /src="same\.png"/);
  }
});
