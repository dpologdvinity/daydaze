// Dev preview mounts planned festival decor in the streamed city and clears
// it when the city date changes. A URL pin alone cannot mount planned decor.
import { expect, test, type Page } from "@playwright/test";
import { canvasOf, LOW, collectErrors } from "./client-helpers.ts";
import { recordTestMap } from "./test-map.ts";
recordTestMap(test);

async function waitForSite(page: Page, name: string, present: boolean) {
  await page.waitForFunction(
    ({ name, present }) => {
      const probe: unknown = Reflect.get(window, "__dd");
      if (typeof probe !== "object" || !probe) return false;
      const scene: unknown = Reflect.get(probe, "scene");
      if (typeof scene !== "object" || !scene) return false;
      const find: unknown = Reflect.get(scene, "getObjectByName");
      if (typeof find !== "function") return false;
      return (
        Boolean(Reflect.apply(find, scene, [`festival-site-${name}`])) ===
        present
      );
    },
    { name, present },
    { timeout: 180_000 },
  );
}

test("festival decor follows dev preview and rolls over on low tier", async ({
  page,
}) => {
  test.setTimeout(420_000);
  const errors = collectErrors(page);
  await page.goto(`${LOW}&room=city&at=282,50&date=2027-02-10&time=21:00`);
  await expect(canvasOf(page)).toHaveAttribute("data-furniture", "ready", {
    timeout: 180_000,
  });
  await waitForSite(page, "lunar-market-roof", false);
  await page.evaluate(
    "import('/src/client/city/weather/season.ts').then(m=>m.setDevDate('2027-02-10'))",
  );
  await waitForSite(page, "lunar-market-roof", true);
  await waitForSite(page, "lunar-market-lights", true);
  await page.evaluate(
    "import('/src/client/city/weather/season.ts').then(m=>m.setDevDate('2027-02-21'))",
  );
  await waitForSite(page, "lunar-market-roof", false);
  await waitForSite(page, "lunar-market-lights", false);
  await page.evaluate(
    "import('/src/client/city/weather/season.ts').then(m=>m.setDevDate(null))",
  );
  await waitForSite(page, "lunar-market-roof", false);
  expect(errors).toEqual([]);
});
