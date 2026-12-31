// The service worker (public/sw.js) against a production build: a second
// visit takes the game's code, models and textures from its cache, a page from
// another build is never served this worker's art, and the production bundle
// mounts and renders without console or page errors.
//
// Runs only through e2e/config/playwright.sw.config.ts (`npm run test:e2e:sw`),
// against `vite preview` of a fresh build, because the worker registers only
// in production builds. It is not in CLIENT_SPECS and does not call
// recordTestMap: the test map records dev-server module requests, which a
// production build does not make. Waits are on the worker taking control, the
// loading veil leaving, and the canvas's `data-frames` reaching 10.

import { expect, test } from "@playwright/test";

/** A small interior on the low tier, still: loads fast on the CPU renderer. */
const ROOM = "/?quality=low&still=1&room=velvet-room";

/** A browser without the service worker API is never controlled. */
function hasController(
  source: Partial<Pick<Navigator, "serviceWorker">> = navigator,
) {
  return Boolean(source.serviceWorker?.controller);
}

test("the controller wait rejects an unavailable service worker API", () => {
  expect(hasController({})).toBe(false);
});

test("a second visit loads the game's files from the service worker", async ({
  page,
}) => {
  await page.goto(ROOM);
  // the first visit installs the worker, which takes over the page
  await page.waitForFunction(hasController, undefined);
  await expect(page.locator(".loading-veil")).toHaveCount(0);
  const files: { url: string; fromWorker: boolean }[] = [];
  page.on("response", (r) => {
    const path = new URL(r.url()).pathname;
    if (/^\/(assets|models|textures)\//.test(path))
      files.push({ url: path, fromWorker: r.fromServiceWorker() });
  });
  await page.reload();
  await expect(page.locator(".loading-veil")).toHaveCount(0);
  expect(files.length).toBeGreaterThan(0);
  // every one of them came out of the worker's cache, none from the network
  expect(files.filter((f) => !f.fromWorker)).toEqual([]);
  // and the worker answered from its cache: each one is stored there
  // (poll briefly because cache.put can finish just after the response resolves)
  await expect
    .poll(
      async () => {
        const urls = await page.evaluate(async () => {
          const out: string[] = [];
          for (const name of await caches.keys())
            for (const r of await (await caches.open(name)).keys())
              out.push(new URL(r.url).pathname);
          return out;
        });
        const stored = new Set(urls);
        return files.filter((f) => !stored.has(f.url));
      },
      { timeout: 15_000 },
    )
    .toEqual([]);
  const cached = await page.evaluate(async () => {
    const urls: string[] = [];
    for (const name of await caches.keys())
      for (const r of await (await caches.open(name)).keys()) urls.push(r.url);
    return urls;
  });
  expect(cached.some((u) => u.includes("/assets/"))).toBe(true);
  expect(cached.filter((u) => /\/(api|ws)\//.test(u))).toEqual([]);
});

test("a page from another build never gets this worker's cached art", async ({
  page,
}) => {
  await page.goto(ROOM);
  await page.waitForFunction(hasController, undefined);
  const controller = await page.evaluate(() => {
    const script = navigator.serviceWorker.controller?.scriptURL;
    if (!script) throw new Error("Missing controlling worker");
    return new URL(script).searchParams.get("v") ?? "dev";
  });
  const mismatchedBuild = `${controller}-different`;
  const asset = "/models/doll/hair-afro-lo.glb";
  // Unique URLs keep startup's warm message or normal art requests out of
  // both probes. Send each build and wait for its persisted handshake.
  async function tellWorker(build: string) {
    await page.evaluate((buildId) => {
      navigator.serviceWorker.controller?.postMessage({
        type: "hello",
        build: buildId,
      });
    }, build);
    await expect
      .poll(() =>
        page.evaluate(async () => {
          const cache = await caches.open("daydaze-builds");
          const keys = await cache.keys();
          return Promise.all(
            keys.map(async (key) => (await cache.match(key))?.text()),
          );
        }),
      )
      .toContain(build);
  }
  async function fetchArt(url: string) {
    expect(
      await page.evaluate(async (path) => (await fetch(path)).status, url),
    ).toBe(200);
  }
  async function stored(url: string) {
    return page.evaluate(
      async (path) => Boolean(await caches.match(path)),
      url,
    );
  }

  await tellWorker(mismatchedBuild);
  const mismatchUrl = `${asset}?sw-test=mismatch`;
  await fetchArt(mismatchUrl);

  await tellWorker(controller);
  const controlUrl = `${asset}?sw-test=control`;
  await fetchArt(controlUrl);
  await expect.poll(() => stored(controlUrl)).toBe(true);
  expect(await stored(mismatchUrl)).toBe(false);
});

test("production build mounts and renders with no console or page errors", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
  page.on("console", (m) => {
    if (m.text().includes("error from the audio device")) return;
    if (m.type() === "error") errors.push(`console: ${m.text()}`);
  });
  await page.goto(ROOM);
  const canvas = page.getByRole("img", { name: "3D room view" });
  await expect(canvas).toHaveAttribute("data-frames", "10", {
    timeout: 240_000,
  });
  await expect(page.locator(".loading-veil")).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("production build mounts and renders the city with no console or page errors", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
  page.on("console", (m) => {
    if (m.text().includes("error from the audio device")) return;
    if (m.type() === "error") errors.push(`console: ${m.text()}`);
  });
  await page.goto("/?room=city&quality=low&still=1");
  const canvas = page.getByRole("img", { name: "3D room view" });
  await expect(canvas).toHaveAttribute("data-frames", "10", {
    timeout: 240_000,
  });
  await expect(page.locator(".loading-veil")).toHaveCount(0);
  expect(errors).toEqual([]);
});
