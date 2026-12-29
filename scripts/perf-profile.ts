// Frame-time profile per area: loads each area cold (fresh context), waits for
// data-frames=10, then samples SAMPLE_MS standing and (city areas) walking.
// SwiftShader renders on the CPU, so absolute numbers are only a relative
// measure; the useful ones are JS script time per frame, long tasks and heap.
// Usage (against `npm run preview` on 4173):
//   BASE_URL=http://localhost:4173 node --experimental-strip-types scripts/perf-profile.ts [area...]
// Areas: spawn nightlife park beachside pulse walk-in (default: all).
// `walk-in` starts on the sidewalk facing Steam Ladle's door, walks in and
// backs out: its links and max frame time show a mount or shader stall at the
// threshold (#666).
// Env: BASE_URL (default http://localhost:4173), SAMPLE_MS (window length, default
// 6000), FRAME_TIMEOUT (ms to reach 10 frames), PROFILE=<path prefix> (also writes a
// V8 .cpuprofile per window and a programs-<area>.json). Prints, per area, load
// time, asset bytes, per-phase frame stats and shader link counts; run by profile.yml.
import { chromium } from "@playwright/test";

const BASE = process.env.BASE_URL ?? "http://localhost:4173";
/** Area name to the client URL query that starts in it (all pinned to a fixed hour). */
const AREAS: Record<string, string> = {
  spawn: "room=city&time=14:00&at=45,11",
  nightlife: "room=city&time=23:00&at=120,10",
  park: "room=city&time=14:00&at=254,-280",
  beachside: "room=city&time=14:00&at=-100,262",
  pulse: "room=pulse",
  "walk-in": "room=city&time=14:00&at=64,106.8&yaw=-1.571",
};
// Areas named on the command line, else all of them; sampling window length in ms.
const wanted = process.argv.slice(2);
const names = wanted.length ? wanted : Object.keys(AREAS);
const SAMPLE_MS = Number(process.env.SAMPLE_MS ?? 6000);
const browser = await chromium.launch({
  args: [
    "--use-gl=angle",
    "--use-angle=swiftshader",
    "--enable-unsafe-swiftshader",
  ],
});
/** One linked shader program, as the client's `programs` console line lists it. */
type Program = { name: string; key: string; uses: number; defines: string };
/** Type guard for one entry of the client's `programs` console JSON. */
function isProgram(p: unknown): p is Program {
  return (
    typeof p === "object" &&
    p !== null &&
    "name" in p &&
    typeof p.name === "string" &&
    "key" in p &&
    typeof p.key === "string" &&
    "uses" in p &&
    typeof p.uses === "number" &&
    "defines" in p &&
    typeof p.defines === "string"
  );
}

// The page-side buffers the init script below fills (read back by evaluate).
declare global {
  interface Window {
    __long: number[];
    __ft: number[];
    __links: string[];
    __all: { flags: string; src: string }[];
  }
}
// One cold browser context per area, so earlier areas never warm the caches.
for (const name of names) {
  const query = AREAS[name];
  if (!query) continue;
  const ctx = await browser.newContext({
    viewport: { width: 640, height: 400 },
  });
  const page = await ctx.newPage();
  await page.addInitScript(() => {
    // the default resource timing buffer holds 250 entries, which capped the
    // assets line at "250 requests" and hid everything after them
    performance.setResourceTimingBufferSize(5000);
    localStorage.setItem(
      "daydaze-save-v1",
      JSON.stringify({ onboarded: true }),
    );
    const w = window;
    w.__long = [];
    w.__ft = [];
    w.__links = [];
    w.__all = [];
    // every shader program linked, named by its feature defines: a link in
    // the sampling window is a compile stall the warm-up missed
    const gl2 = WebGL2RenderingContext.prototype;
    const sources = new WeakMap<WebGLShader, string>();
    const shadersOf = new WeakMap<WebGLProgram, WebGLShader[]>();
    const shaderSource = gl2.shaderSource;
    gl2.shaderSource = function (shader, src) {
      sources.set(shader, src);
      shaderSource.call(this, shader, src);
    };
    const attachShader = gl2.attachShader;
    gl2.attachShader = function (program, shader) {
      const list = shadersOf.get(program) ?? [];
      list.push(shader);
      shadersOf.set(program, list);
      attachShader.call(this, program, shader);
    };
    const linkProgram = gl2.linkProgram;
    gl2.linkProgram = function (program) {
      const vertex = sources.get(shadersOf.get(program)?.[0] ?? program) ?? "";
      const flags = [
        ...vertex.matchAll(
          /^#define (USE_\w+|SKINNING|NUM_\w+ \d+|MORPH\w+|DOUBLE_SIDED|FLAT_SHADED)/gm,
        ),
      ]
        .map((m) => m[1])
        .join(" ");
      w.__links.push(flags.slice(0, 160));
      // the whole session, with the full source text of both stages, so
      // programs that differ only in patched code or constants can be told
      // from ones that differ in defines
      const shaders = shadersOf.get(program) ?? [];
      w.__all.push({
        flags: flags.slice(0, 160),
        src: shaders.map((x) => sources.get(x) ?? "").join("\n//--\n"),
      });
      linkProgram.call(this, program);
    };
    new PerformanceObserver((l) => {
      for (const e of l.getEntries()) w.__long.push(e.duration);
    }).observe({ type: "longtask", buffered: true });
    let last = 0;
    const tick = (t: number) => {
      if (last) w.__ft.push(t - last);
      last = t;
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
  const cdp = await ctx.newCDPSession(page);
  await cdp.send("Performance.enable");
  const t0 = Date.now();
  page.on("console", async (m) => {
    // the client lists its linked programs when asked (`programs`, World.tsx)
    const t = m.text();
    if (!t.startsWith("programs ")) return;
    const parsed: unknown = JSON.parse(t.slice(9));
    if (!Array.isArray(parsed)) return;
    const list: Program[] = parsed.filter(isProgram);
    const dir = process.env.PROFILE?.split("/").slice(0, -1).join("/");
    if (dir) {
      const { writeFileSync } = await import("node:fs");
      writeFileSync(`${dir}/programs-${name}.json`, JSON.stringify(list));
    }
    console.log(`  program list (${list.length}):`);
    for (const p of list)
      console.log(
        `      ${p.name || "-"} x${p.uses} | ${p.defines} | ${p.key.split(",").slice(-3).join(",").slice(-60)}`,
      );
  });
  await page.goto(`${BASE}/?quality=low&programs=1&${query}`);
  await page.waitForFunction(
    () => Number(document.querySelector("canvas")?.dataset.frames ?? 0) >= 10,
    undefined,
    { timeout: Number(process.env.FRAME_TIMEOUT ?? 300_000), polling: 100 },
  );
  const ten = Date.now() - t0;
  // what the first ten frames needed over the network: requests, bytes and the
  // heaviest files (transferSize is 0 for cached files, so decodedBodySize too)
  const assets = await page.evaluate(() => {
    const list = performance
      .getEntriesByType("resource")
      .filter(
        (e): e is PerformanceResourceTiming =>
          e instanceof PerformanceResourceTiming,
      )
      .map((e) => ({
        name: new URL(e.name).pathname,
        bytes: e.encodedBodySize,
      }))
      .sort((a, b) => b.bytes - a.bytes);
    return {
      n: list.length,
      total: list.reduce((n, e) => n + e.bytes, 0),
      top: list.slice(0, 8),
      js: list.filter((e) => e.name.endsWith(".js") && e.bytes > 15_000),
      // bytes per folder (the two path segments before the file name)
      folders: Object.entries(
        list.reduce<Record<string, number>>((acc, e) => {
          const k = e.name.split("/").slice(-3, -1).join("/");
          acc[k] = (acc[k] ?? 0) + e.bytes;
          return acc;
        }, {}),
      )
        .sort((a, b) => b[1] - a[1])
        .slice(0, 14),
    };
  });
  // Chrome DevTools Protocol counters (script/task time, heap) as a name->value map.
  const metrics = async () =>
    Object.fromEntries(
      (await cdp.send("Performance.getMetrics")).metrics.map((x) => [
        x.name,
        x.value,
      ]),
    );
  // Count, mean, 95th percentile and max of a list of durations (ms).
  const stats = (a: number[]) => {
    const s = [...a].sort((x, y) => x - y);
    const q = (p: number) =>
      s[Math.min(s.length - 1, Math.floor(s.length * p))] ?? 0;
    return {
      n: s.length,
      mean: a.reduce((x, y) => x + y, 0) / Math.max(1, a.length),
      p95: q(0.95),
      max: s[s.length - 1] ?? 0,
    };
  };
  // Sampling phases: arrive (just loaded), stand, walk (hold W) and back (hold S, walk-in only).
  const phases =
    name === "pulse"
      ? ["arrive", "stand"]
      : name === "walk-in"
        ? ["arrive", "stand", "walk", "back"]
        : ["arrive", "stand", "walk"];
  const rows: string[] = [];
  for (const phase of phases) {
    await page.evaluate(() => {
      const w = window;
      w.__long = [];
      w.__ft = [];
      w.__links = [];
    });
    // `walk` goes forward (in through the door); `back` reverses out of it
    const key = phase === "walk" ? "w" : phase === "back" ? "s" : null;
    if (key) await page.keyboard.down(key);
    const a = await metrics();
    // PROFILE=<prefix> also writes a V8 CPU profile of each sampling window
    // (summarize with scripts/cpuprofile-top.ts)
    if (process.env.PROFILE) {
      await cdp.send("Profiler.enable");
      await cdp.send("Profiler.setSamplingInterval", { interval: 1000 });
      await cdp.send("Profiler.start");
    }
    // a fixed window is the point here: it measures a span of real frames, not a state
    await page.waitForTimeout(SAMPLE_MS);
    const b = await metrics();
    if (process.env.PROFILE) {
      const { profile } = await cdp.send("Profiler.stop");
      const { writeFileSync } = await import("node:fs");
      writeFileSync(
        `${process.env.PROFILE}-${name}-${phase}.cpuprofile`,
        JSON.stringify(profile),
      );
    }
    if (key) await page.keyboard.up(key);
    const { long, ft, calls, tris, links } = await page.evaluate(() => {
      const w = window;
      const c = document.querySelector("canvas")?.dataset;
      return {
        long: w.__long,
        ft: w.__ft,
        calls: c?.calls,
        tris: c?.triangles,
        links: w.__links,
      };
    });
    const f = stats(ft);
    const l = stats(long);
    const script =
      ((b.ScriptDuration - a.ScriptDuration) * 1000) / Math.max(1, f.n);
    const task = ((b.TaskDuration - a.TaskDuration) * 1000) / Math.max(1, f.n);
    const gc = (b.JSHeapUsedSize - a.JSHeapUsedSize) / 1e6;
    rows.push(
      `  ${phase}: frames ${f.n} mean ${f.mean.toFixed(0)} p95 ${f.p95.toFixed(0)} max ${f.max.toFixed(0)} ms | script/frame ${script.toFixed(1)} ms task/frame ${task.toFixed(1)} ms | long ${l.n} sum ${long.reduce((x, y) => x + y, 0).toFixed(0)} ms | heap ${(b.JSHeapUsedSize / 1e6).toFixed(0)} MB (d ${gc.toFixed(1)}) | calls ${calls} tris ${tris} | links ${links.length}`,
    );
    const seen = new Map<string, number>();
    for (const k of links) seen.set(k, (seen.get(k) ?? 0) + 1);
    for (const [k, n] of [...seen].sort((x, y) => y[1] - x[1]).slice(0, 5))
      rows.push(`      ${n}x ${k}`);
  }
  console.log(`${name}: ten-frames ${ten} ms`);
  console.log(
    `  assets: ${assets.n} requests, ${(assets.total / 1e6).toFixed(2)} MB; heaviest: ${assets.top.map((e) => `${e.name.split("/").slice(-2).join("/")} ${(e.bytes / 1e3).toFixed(0)}k`).join(", ")}`,
  );
  console.log(
    `  js: ${assets.js.length} chunks, ${(assets.js.reduce((n, e) => n + e.bytes, 0) / 1e3).toFixed(0)}k: ${assets.js.map((e) => `${e.name.split("/").pop()} ${(e.bytes / 1e3).toFixed(0)}k`).join(", ")}`,
  );
  console.log(
    `  folders: ${assets.folders.map(([k, v]) => `${k} ${(v / 1e3).toFixed(0)}k`).join(", ")}`,
  );
  for (const r of rows) console.log(r);
  const all = await page.evaluate(() => {
    const w = window;
    return w.__all;
  });
  const flagGroups = new Map<string, Set<string>>();
  for (const l of all) {
    const set = flagGroups.get(l.flags) ?? new Set<string>();
    set.add(l.src);
    flagGroups.set(l.flags, set);
  }
  const counts = new Map<string, number>();
  for (const l of all) counts.set(l.flags, (counts.get(l.flags) ?? 0) + 1);
  console.log(
    `  programs: ${all.length} links in the session, ${flagGroups.size} distinct define sets, ${new Set(all.map((l) => l.src)).size} distinct sources`,
  );
  for (const [k, n] of [...counts].sort((x, y) => y[1] - x[1]).slice(0, 14))
    console.log(
      `      ${n}x (${flagGroups.get(k)?.size} sources) ${k || "(no defines)"}`,
    );
  await ctx.close();
}
await browser.close();
