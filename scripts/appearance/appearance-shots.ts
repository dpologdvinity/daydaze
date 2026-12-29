// Capture one character gallery shard from the local Vite doll lab.
// Run by appearance-gallery.yml against a dev server:
//   node scripts/appearance/appearance-shots.ts
// Environment: BASE_URL (default http://localhost:5173), APPEARANCE_SHARD_INDEX /
// APPEARANCE_SHARD_COUNT (this shard, default 0 of 1), APPEARANCE_CASES
// (comma-separated case IDs to capture), APPEARANCE_OUTPUT (default
// test-results/appearance). Writes `<id>.png` per case and a manifest.json of
// captured IDs, which appearance-gallery.ts later assembles.
import { mkdir, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { chromium, type BrowserContext } from "@playwright/test";
import {
  appearanceCases,
  type AppearanceCase,
} from "../../src/client/avatar/appearanceCases.ts";

import { setActiveTier } from "../../src/game/core/age.ts";

const TIMEOUT = 90_000;

/** This shard's slice (round-robin by index) of the cases, optionally filtered to `only`; throws on a bad shard or unknown ID. */
export function selectCases(
  cases: readonly AppearanceCase[],
  index: number,
  count: number,
  only?: readonly string[],
): AppearanceCase[] {
  if (
    !Number.isInteger(index) ||
    !Number.isInteger(count) ||
    index < 0 ||
    index >= count
  )
    throw new Error(`Invalid gallery shard ${index}/${count}`);
  const wanted = only ? new Set(only) : null;
  const selection = wanted
    ? cases.filter((entry) => wanted.has(entry.id))
    : cases;
  if ((wanted && wanted.size !== selection.length) || !selection.length)
    throw new Error("Unknown or empty gallery case selection");
  return selection.filter((_, i) => i % count === index);
}

/** Loads one case in the lineup page and saves its settled WebGL canvas as a PNG; any page error fails the case. */
async function capture(
  context: BrowserContext,
  entry: AppearanceCase,
  base: string,
  out: string,
) {
  const page = await context.newPage();
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  page.on("response", (response) => {
    if (response.status() >= 400)
      errors.push(`${response.status()} ${response.url()}`);
  });
  // cspell:ignore requestfailed
  page.on("requestfailed", (request) => {
    errors.push(
      `${request.failure()?.errorText ?? "Request failed"} ${request.url()}`,
    );
  });
  try {
    const url = new URL("/src/client/avatar/lineup.html", base);
    url.searchParams.set("appearance", entry.id);
    url.searchParams.set("adult", "1");
    url.searchParams.set("quality", "ultra");
    await page.goto(url.href, { timeout: TIMEOUT });
    await page.waitForFunction(
      (id) => document.body.dataset.appearanceReady === id,
      entry.id,
      { timeout: TIMEOUT },
    );
    // The lab preserves its buffer, so this reads the settled WebGL frame.
    const data = await page.locator("canvas").evaluate(
      (canvas) => {
        if (!(canvas instanceof HTMLCanvasElement))
          throw new Error("Missing gallery canvas");
        return canvas.toDataURL("image/png");
      },
      undefined,
      { timeout: TIMEOUT },
    );
    if (errors.length) throw new Error(errors.join("\n"));
    const prefix = "data:image/png;base64,";
    if (!data.startsWith(prefix))
      throw new Error("Gallery canvas produced no PNG");
    await writeFile(
      join(out, `${entry.id}.png`),
      Buffer.from(data.slice(prefix.length), "base64"),
    );
  } catch (error) {
    await page
      .screenshot({ path: join(out, `${entry.id}.failed.png`), timeout: 5_000 })
      .catch(() => {});
    throw new Error([`${entry.id}: ${String(error)}`, ...errors].join("\n"), {
      cause: error,
    });
  } finally {
    await page.close();
  }
}

async function main() {
  setActiveTier("adult");
  const index = Number(process.env.APPEARANCE_SHARD_INDEX ?? 0);
  const count = Number(process.env.APPEARANCE_SHARD_COUNT ?? 1);
  const only = process.env.APPEARANCE_CASES?.split(",");
  const cases = selectCases(appearanceCases(), index, count, only);
  const out = process.env.APPEARANCE_OUTPUT ?? "test-results/appearance";
  await mkdir(out, { recursive: true });
  const manifest = join(out, "manifest.json");
  await rm(manifest, { force: true });
  const browser = await chromium.launch({
    args: [
      "--use-gl=angle",
      "--use-angle=swiftshader",
      "--enable-unsafe-swiftshader",
    ],
  });
  const captured: string[] = [];
  try {
    const context = await browser.newContext({
      viewport: { width: 600, height: 640 },
    });
    for (const entry of cases) {
      await capture(
        context,
        entry,
        process.env.BASE_URL ?? "http://localhost:5173",
        out,
      );
      captured.push(entry.id);
      console.log(entry.id);
    }
    await writeFile(manifest, JSON.stringify(captured));
  } finally {
    await browser.close();
  }
}

if (import.meta.main) await main();
