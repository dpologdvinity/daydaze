// Measures each walk-in venue's real low-tier frame in the city (#1091): draw
// calls, triangles and which rooms mounted, at the pinned standing points
// (3 m inside and half a meter out from the door), and prints them next to
// the model's `PINNED_CEILING` row in src/game/city/interiorBudget.ts.
// Starts no dev server itself; see docs/guides/dev-tools.md.
//
// Usage:
//   npm run dev -- --port 5199 &
//   node --experimental-strip-types scripts/walkin-cost.ts [--port 5199] [venue ...]
// Set CHROME_PATH to use a specific Chromium binary instead of the channel.
import { chromium, type Page } from "@playwright/test";
import { PINNED_CEILING } from "../src/game/city/buildings/interiorBudget.ts";
import { WALK_INS, pointOutFrom } from "../src/game/city/buildings/walkIns.ts";

/** The pinned standing points: meters out from the door (negative: inside). */
const RUNS = [
  { out: -3, bare: false },
  { out: 0.5, bare: false },
  // the same doorway with `?interiors=0`: the city and shells alone, so the
  // room's own cost is the difference
  { out: 0.5, bare: true },
] as const;

/** One measurement: renderer draw calls and triangles, and the rooms mounted at the time. */
interface Sample {
  calls: number;
  triangles: number;
  interiors: string;
}

/** The rooms the streamer has mounted, from the canvas's data-interiors. */
async function mountedRooms(page: Page): Promise<string> {
  return page.evaluate(
    () =>
      document
        .querySelector("[data-interiors]")
        ?.getAttribute("data-interiors") ?? "",
  );
}

/** Pauses for `ms` milliseconds. */
const sleep = (ms: number): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Draws `n` more frames of a still scene. The streamer picks rooms every 12th
 * frame, and a frame of the city takes seconds on the software renderer, so a
 * room mounts only after minutes unless the scene keeps drawing.
 */
async function draw(page: Page, n: number): Promise<void> {
  await page.evaluate((count) => {
    const probe: unknown = Reflect.get(window, "__dd");
    const get: unknown =
      typeof probe === "object" && probe ? Reflect.get(probe, "get") : null;
    const state: unknown =
      typeof get === "function" ? Reflect.apply(get, probe, []) : null;
    const invalidate: unknown =
      typeof state === "object" && state
        ? Reflect.get(state, "invalidate")
        : null;
    if (typeof invalidate === "function")
      Reflect.apply(invalidate, state, [count]);
  }, n);
}

/** Draws two on-demand frames and returns the second's paired stats. */
async function sample(page: Page): Promise<Sample> {
  const canvas = page.getByRole("img", { name: "3D room view" });
  return canvas.evaluate((element) => {
    return new Promise<Sample>((resolve) => {
      let samples = 0;
      const observer = new MutationObserver(() => {
        if (++samples < 2) return;
        observer.disconnect();
        resolve({
          calls: Number(element.getAttribute("data-calls")),
          triangles: Number(element.getAttribute("data-triangles")),
          interiors:
            document
              .querySelector("[data-interiors]")
              ?.getAttribute("data-interiors") ?? "",
        });
      });
      observer.observe(element, {
        attributes: true,
        attributeFilter: ["data-triangles"],
      });
      const probe: unknown = Reflect.get(window, "__dd");
      const get: unknown =
        typeof probe === "object" && probe ? Reflect.get(probe, "get") : null;
      const state: unknown =
        typeof get === "function" ? Reflect.apply(get, probe, []) : null;
      const invalidate: unknown =
        typeof state === "object" && state
          ? Reflect.get(state, "invalidate")
          : null;
      if (typeof invalidate !== "function") throw new Error("No scene to draw");
      Reflect.apply(invalidate, state, [2]);
    });
  });
}

/** For each walk-in venue (or those named on the command line) and each standing point,
 * loads the city, waits for the venue's room to mount and prints the settled cost. */
async function main(): Promise<void> {
  const args = process.argv.slice(2);
  let port = 5199;
  const only: string[] = [];
  for (let i = 0; i < args.length; i++) {
    const arg = args[i] ?? "";
    if (arg === "--port") port = Number(args[++i]);
    else only.push(arg);
  }
  const browser = await chromium.launch({
    ...(process.env.CHROME_PATH
      ? { executablePath: process.env.CHROME_PATH }
      : { channel: "chromium" }),
    args: [
      "--use-gl=angle",
      "--use-angle=swiftshader",
      "--enable-unsafe-swiftshader",
    ],
  });
  try {
    for (const w of WALK_INS) {
      if (only.length > 0 && !only.includes(w.venue)) continue;
      for (const { out, bare } of RUNS) {
        const [x, z] = pointOutFrom(w, out);
        // a small viewport: calls and triangles do not depend on it, and
        // software rendering gets much faster
        const ctx = await browser.newContext({
          viewport: { width: 480, height: 270 },
        });
        const page = await ctx.newPage();
        try {
          await page.goto(
            `http://localhost:${port}/?room=city&quality=low&still=1&adult=1&debug=1&at=${x.toFixed(2)},${z.toFixed(2)}&time=14:00${bare ? "&interiors=0" : ""}`,
          );
          const canvas = page.getByRole("img", { name: "3D room view" });
          await canvas.waitFor({ timeout: 200_000 });
          await page.waitForFunction(
            () =>
              document
                .querySelector("[data-frames]")
                ?.getAttribute("data-frames") === "10",
            undefined,
            { timeout: 200_000 },
          );
          await page.waitForFunction(
            () => Reflect.get(window, "__dd") !== undefined,
            undefined,
            { timeout: 200_000 },
          );
          // wait for the streamer to mount the venue's room; one that never
          // appears is itself the finding (#1091)
          let mounted = false;
          for (let i = 0; i < 8 && !mounted && !bare; i++) {
            mounted = (await mountedRooms(page)).includes(w.venue);
            if (!mounted) await draw(page, 15).then(() => sleep(2_000));
          }
          // the room's props stream in after it mounts: sample until two
          // frames in a row agree
          let s = await sample(page);
          for (let i = 0; i < 10; i++) {
            const next = await sample(page);
            const same =
              next.calls === s.calls && next.triangles === s.triangles;
            s = next;
            if (same) break;
          }
          const ceiling = PINNED_CEILING[w.venue];
          console.log(
            `${w.venue.padEnd(16)} out=${String(out).padStart(4)}${bare ? " bare" : "     "}  calls ${String(s.calls).padStart(4)}  tris ${String(s.triangles).padStart(7)}  mounted ${bare ? "-  " : mounted ? "yes" : "NO "} interiors [${s.interiors}]  model ceiling ${ceiling?.drawCalls ?? "?"}/${ceiling?.triangles ?? "?"}`,
          );
        } catch (err) {
          console.log(
            `${w.venue.padEnd(16)} out=${String(out).padStart(4)}  FAILED ${err instanceof Error ? err.message.split("\n")[0] : String(err)}`,
          );
        } finally {
          await ctx.close();
        }
      }
    }
  } finally {
    await browser.close();
  }
}

await main();
