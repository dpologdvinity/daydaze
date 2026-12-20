// Measures what each walk-in venue's streamed room costs the low tier (#666).
// For every venue in WALK_INS it loads the city at the doorway, facing in,
// twice: with the room (`quality=low`) and without it (`interiors=0`), and
// reads the renderer's draw calls and triangles from the canvas's
// `data-calls` and `data-triangles`. The difference is the room's contents.
// With `--write` it saves the table to src/game/city/walkInCosts.generated.ts,
// which budget.test.ts prices every standing point with.
// SwiftShader renders slowly, so a load takes a while; run it in the
// background and check the log.
// Usage (against `npm run dev` or `npm run preview`):
//   BASE_URL=http://localhost:5173 node --experimental-strip-types \
//     scripts/walk-in-costs.ts [--write] [venue...]
import { writeFileSync } from "node:fs";
import { chromium } from "@playwright/test";
import { WALK_INS, type WalkIn } from "../src/game/city/walkIns.ts";

const BASE = process.env.BASE_URL ?? "http://localhost:5173";
/** Seconds to let the streamer mount the room and the counters refresh. */
const SETTLE_S = Number(process.env.SETTLE_S ?? 25);
const args = process.argv.slice(2);
const write = args.includes("--write");
const wanted = args.filter((a) => !a.startsWith("--"));

/** The doorway, a half meter out, facing in: the camera sees the whole room. */
function doorway(w: WalkIn): string {
  const [nx, nz] = w.aperture.normal;
  const x = w.aperture.center[0] + nx * 0.5;
  const z = w.aperture.center[1] + nz * 0.5;
  // yaw 0 faces -z; she faces into the building, against the outward normal
  const yaw = Math.atan2(nx, nz);
  return `room=city&quality=low&time=14:00&at=${x.toFixed(2)},${z.toFixed(2)}&yaw=${yaw.toFixed(3)}`;
}

type Reading = { calls: number; triangles: number };

const browser = await chromium.launch({
  channel: "chromium",
  args: [
    "--use-gl=angle",
    "--use-angle=swiftshader",
    "--enable-unsafe-swiftshader",
  ],
});

/** One load's last draw calls and triangles after SETTLE_S seconds. */
async function read(query: string): Promise<Reading> {
  const ctx = await browser.newContext({
    viewport: { width: 640, height: 400 },
  });
  const page = await ctx.newPage();
  await page.addInitScript(() => {
    localStorage.setItem(
      "daydaze-save-v1",
      JSON.stringify({ onboarded: true }),
    );
  });
  await page.goto(`${BASE}/?${query}`, {
    waitUntil: "commit",
    timeout: 240_000,
  });
  const canvas = page.locator("canvas[data-frames]").first();
  await canvas.waitFor({ timeout: 240_000 });
  await page.waitForFunction(
    () =>
      document
        .querySelector("canvas[data-frames]")
        ?.getAttribute("data-frames") === "10",
    undefined,
    { timeout: 240_000 },
  );
  // the counters refresh every 30th frame; the streamer picks every 12th
  await new Promise((done) => setTimeout(done, SETTLE_S * 1000));
  const calls = Number(await canvas.getAttribute("data-calls"));
  const triangles = Number(await canvas.getAttribute("data-triangles"));
  await ctx.close();
  return { calls, triangles };
}

const table: Record<string, { drawCalls: number; triangles: number }> = {};
for (const w of WALK_INS) {
  if (wanted.length && !wanted.includes(w.venue)) continue;
  const query = doorway(w);
  const withRoom = await read(query);
  const without = await read(`${query}&interiors=0`);
  const drawCalls = Math.max(0, withRoom.calls - without.calls);
  const triangles = Math.max(0, withRoom.triangles - without.triangles);
  table[w.venue] = { drawCalls, triangles };
  console.log(
    `${w.venue}: +${drawCalls} calls, +${triangles} tris ` +
      `(with ${withRoom.calls}/${withRoom.triangles}, without ${without.calls}/${without.triangles})`,
  );
}
await browser.close();

if (write) {
  const rows = Object.entries(table)
    .map(
      ([venue, c]) =>
        `  "${venue}": { drawCalls: ${c.drawCalls}, triangles: ${c.triangles} },`,
    )
    .join("\n");
  writeFileSync(
    new URL("../src/game/city/walkInCosts.generated.ts", import.meta.url),
    `// Written by scripts/walk-in-costs.ts; do not edit by hand. What each walk-in
// venue's streamed room adds to the low tier's frame, measured at its doorway
// (renderer draw calls and triangles with the room minus without it).
export const WALK_IN_CONTENT_COST: Readonly<
  Record<string, { drawCalls: number; triangles: number }>
> = {
${rows}
};
`,
  );
}
