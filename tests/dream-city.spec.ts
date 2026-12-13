// The real city's facades must build and render on distinct streets without
// shader or console errors, and a storefront's doorway must lead inside
// without a cut: the walk-in venues (src/game/city/walkIns.ts) replace the
// old door portals for the clubs and food shops.
import { expect, test, type Page } from "@playwright/test";
import { recordTestMap } from "./test-map.ts";

// on main, record which files each test loads (scripts/select-tests.ts)
recordTestMap(test);

async function prepareCityPage(page: Page): Promise<string[]> {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (
      message.type() === "error" &&
      !message.text().includes("error from the audio device")
    )
      errors.push(message.text());
  });
  await page.addInitScript(() => {
    localStorage.setItem(
      "daydaze-save-v1",
      JSON.stringify({ onboarded: true }),
    );
  });
  return errors;
}

test("real city: facades build across distinct streets", async ({ page }) => {
  test.setTimeout(420_000);
  const errors = await prepareCityPage(page);
  const canvas = page.getByRole("img", { name: "3D room view" });
  // downtown by the spawn, Nightlife Row and Little Manila's walk-in row
  for (const at of ["8,12", "113,9", "-316,60"]) {
    await page.goto(
      `/?room=city&view=full&quality=low&at=${at}&time=12:00&still=1`,
    );
    await expect(canvas).toHaveAttribute("data-architecture", "ready", {
      timeout: 150_000,
    });
    await expect(canvas).toHaveAttribute("data-architecture-metal", "ready");
    await expect(canvas).toHaveAttribute("data-frames", "10", {
      timeout: 150_000,
    });
  }
  expect(errors).toEqual([]);
});

test("real city: walking through the Pulse door enters the club without a cut", async ({
  page,
}) => {
  test.setTimeout(360_000);
  const errors = await prepareCityPage(page);
  const canvas = page.getByRole("img", { name: "3D room view" });
  const heading = page.getByRole("heading", { level: 1 });
  await page.goto("/?room=city&view=full&quality=low&at=113,9&time=12:00");
  await expect(canvas).toHaveAttribute("data-architecture", "ready", {
    timeout: 150_000,
  });
  await expect(canvas).toHaveAttribute("data-frames", "10", {
    timeout: 150_000,
  });
  await expect(heading).toHaveText("Nightlife Row");
  await expect(canvas).toHaveAttribute("data-walk-in", "");

  // walk south through the doorway: the club's room stands inside its
  // storefront, so the district heading stays and the walk-in venue changes
  await page.keyboard.down("KeyS");
  try {
    await expect(canvas).toHaveAttribute("data-walk-in", "pulse", {
      timeout: 90_000,
    });
  } finally {
    await page.keyboard.up("KeyS");
  }
  await expect(heading).toHaveText("Nightlife Row");
  expect(errors).toEqual([]);
});
