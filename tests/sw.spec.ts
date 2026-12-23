// The service worker (public/sw.js) against a production build: a second
// visit takes the game's code, models and textures from its cache.

import { expect, test } from "@playwright/test";

const ROOM = "/?quality=low&still=1&room=velvet-room";

test("a second visit loads the game's files from the service worker", async ({
  page,
}) => {
  await page.goto(ROOM);
  // the first visit installs the worker, which takes over the page
  await page.waitForFunction(
    () => navigator.serviceWorker?.controller !== null,
  );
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
  await page.waitForFunction(
    () => navigator.serviceWorker?.controller !== null,
  );
  // the page says it runs a different build than the worker's cache holds
  const cached = await page.evaluate(async () => {
    navigator.serviceWorker.controller?.postMessage({
      type: "hello",
      build: "some-other-build",
    });
    await new Promise((r) => setTimeout(r, 200));
    const url = "/models/doll/hair-afro-lo.glb";
    await fetch(url);
    for (const name of await caches.keys())
      if (await (await caches.open(name)).match(url)) return true;
    return false;
  });
  expect(cached).toBe(false);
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
