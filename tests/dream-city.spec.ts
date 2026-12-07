// The architectural replacement must actually load and render in every
// region, without shader errors or losing the existing venue entrances.
// cspell:words requestfinished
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

test("dream city: architecture loads across distinct streets", async ({
  page,
}) => {
  test.setTimeout(360_000);
  const errors = await prepareCityPage(page);
  const copperMaps = new Set<string>();
  page.on("response", (response) => {
    const path = new URL(response.url()).pathname;
    if (path.startsWith("/textures/city_copper/") && response.ok())
      copperMaps.add(path.split("/").at(-1) ?? "");
  });
  const canvas = page.getByRole("img", { name: "3D room view" });
  const views = [
    { at: "8,12", time: "12:00", cam: "-16,14,43,16,10,-25" },
    { at: "31,38", time: "15:00", cam: "-10,10,30,32,18,72" },
    { at: "-300,-8", time: "12:00", cam: "-309,8,-7,-275,10,-25" },
    { at: "280,9", time: "22:00", cam: "263,9,5,306,13,-22" },
    { at: "-12,263", time: "16:00", cam: "-45,9,262,20,11,240" },
  ];
  const signatures = new Set<string>();
  for (const { at, time, cam } of views) {
    await page.goto(
      `/?room=city&view=room&quality=low&still=1&at=${at}&time=${time}&cam=${cam}`,
    );
    await expect(canvas).toHaveAttribute("data-architecture", "ready");
    await expect(canvas).toHaveAttribute("data-architecture-metal", "ready");
    await expect
      .poll(async () => Number(await canvas.getAttribute("data-frames")))
      .toBeGreaterThanOrEqual(10);
    const landmarks = (
      (await canvas.getAttribute("data-landmark-expected")) ?? ""
    )
      .split(",")
      .filter(Boolean);
    if (at === "8,12") {
      expect(landmarks).toContain("manor");
      expect(landmarks).toContain("clocktower");
    }
    if (at === "31,38") expect(landmarks).toContain("palace");
    for (const landmark of landmarks)
      await expect(canvas).toHaveAttribute(
        `data-landmark-${landmark}`,
        "ready",
      );
    signatures.add(
      (await canvas.getAttribute("data-architecture-families")) ?? "",
    );
    expect(Number(await canvas.getAttribute("data-calls"))).toBeLessThan(250);
    expect(Number(await canvas.getAttribute("data-triangles"))).toBeLessThan(
      300_000,
    );
  }
  expect(signatures.size).toBeGreaterThan(1);
  expect([...copperMaps].sort()).toEqual([
    "diff.webp",
    "nor.webp",
    "surface.webp",
  ]);
  expect(errors).toEqual([]);
});

test("dream city: walking through the Pulse door enters the club", async ({
  page,
}) => {
  const errors = await prepareCityPage(page);
  const canvas = page.getByRole("img", { name: "3D room view" });
  const heading = page.getByRole("heading", { level: 1 });
  await page.goto("/?room=city&view=full&quality=low&at=113,9&time=12:00");
  await expect(canvas).toHaveAttribute("data-architecture", "ready");
  await expect(canvas).toHaveAttribute("data-frames", "10");
  await expect(heading).toHaveText("Nightlife Row");

  // Walk through the facade so the city portal handles the transition.
  await page.keyboard.down("KeyS");
  try {
    await expect(heading).toHaveText("Pulse");
  } finally {
    await page.keyboard.up("KeyS");
  }
  expect(errors).toEqual([]);
});

test("dream city: Realistic loads scanned occlusion and daytime glass reflections", async ({
  page,
}) => {
  const errors: string[] = [];
  // Keep the software renderer's pixel workload down while this test runs
  // alongside another city scene.
  await page.setViewportSize({ width: 900, height: 600 });
  const detail = new Set<string>();
  const paths = [
    "/textures/asphalt_02/ao.jpg",
    "/textures/asphalt_02/nor.webp",
    "/textures/asphalt_02/rough.webp",
    "/textures/brick_wall_02/ao.jpg",
    "/textures/painted_plaster_wall/ao.jpg",
    "/textures/concrete_wall_008/ao.jpg",
    "/textures/corrugated_iron/ao.jpg",
    "/textures/stone_tile_wall/ao.jpg",
    "/textures/worn_asphalt/diff.jpg",
    "/textures/asphalt_damage/diff.webp",
    "/textures/wall_leaking/diff.webp",
    "/textures/graffiti/tag.png",
    "/hdri/wide_street_01.hdr",
  ];
  page.on("requestfinished", (request) => {
    const path = new URL(request.url()).pathname;
    if (paths.includes(path) && request.existingResponse()?.ok())
      detail.add(path);
  });
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.text().includes("THREE.WebGLProgram"))
      errors.push(message.text());
  });
  await page.addInitScript(() => {
    localStorage.setItem(
      "daydaze-save-v1",
      JSON.stringify({
        version: 1,
        onboarded: true,
        settings: { graphics: { preset: "performance" } },
      }),
    );
  });
  const canvas = page.getByRole("img", { name: "3D room view" });
  await page.goto("/?room=city&view=full&at=8,12&time=12:00");
  await expect(canvas).toHaveAttribute("data-architecture", "ready");
  await expect(canvas).toHaveAttribute("data-frames", "10");
  expect(detail.size).toBe(0);
  expect(Number(await canvas.getAttribute("data-calls"))).toBeLessThan(250);
  expect(Number(await canvas.getAttribute("data-triangles"))).toBeLessThan(
    300_000,
  );

  await page.getByRole("button", { name: "Menu", exact: true }).click();
  await page.getByRole("button", { name: "Graphics", exact: true }).click();
  const graphics = page.getByRole("dialog", { name: "Graphics" });
  await expect(
    graphics.getByRole("radio", { name: "Performance" }),
  ).toBeChecked();
  await graphics.getByRole("radio", { name: "Realistic" }).click();
  await expect
    .poll(() => [...detail].sort(), { timeout: 60_000 })
    .toEqual([...paths].sort());
  await expect(canvas).toHaveAttribute("data-architecture", "ready");

  // The initial frame count caps at ten. Use the dev renderer to wait for
  // a fresh draw once the daytime environment has been installed.
  const reflectedFrame = (previous: number) => {
    const get = (object: unknown, key: string): unknown =>
      typeof object === "object" && object !== null
        ? Reflect.get(object, key)
        : undefined;
    const probe: unknown = Reflect.get(window, "__dd");
    if (!get(get(probe, "scene"), "environment")) return 0;
    const frame = get(get(get(get(probe, "gl"), "info"), "render"), "frame");
    return typeof frame === "number" && frame > previous ? frame : 0;
  };
  const installed = await page.waitForFunction(reflectedFrame, 0);
  await page.waitForFunction(reflectedFrame, await installed.jsonValue());
  expect(errors).toEqual([]);
});

test("dream city: renders when the daytime reflection asset fails", async ({
  page,
}) => {
  // Keep the full Realistic render loop within the SwiftShader budget while
  // another browser test is running on the same worker machine.
  await page.setViewportSize({ width: 800, height: 500 });
  await page.addInitScript(() => {
    localStorage.setItem(
      "daydaze-save-v1",
      JSON.stringify({ onboarded: true }),
    );
  });
  await page.route("**/hdri/wide_street_01.hdr", (route) => route.abort());
  const fallback = page.waitForEvent("console", {
    predicate: (message) =>
      message.type() === "warning" &&
      message.text().startsWith("an asset could not be loaded") &&
      message.text().includes("wide_street_01.hdr"),
    timeout: 120_000,
  });
  await Promise.all([
    fallback,
    page.goto("/?room=city&view=full&quality=ultra&at=8,12&time=12:00"),
  ]);

  const canvas = page.getByRole("img", { name: "3D room view" });
  await expect(canvas).toHaveAttribute("data-architecture", "ready");
  await expect(canvas).toHaveAttribute("data-frames", "10");
});
