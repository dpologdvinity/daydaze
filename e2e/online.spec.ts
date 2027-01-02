// Playwright end-to-end tests for multiplayer rooms: two players, each in a
// browser context of their own (their own cookie, so their own guest), against
// a local Worker with a throwaway D1 (e2e/config/playwright.online.config.ts,
// `npm run test:e2e:online`, about 7 minutes). Covers meeting in the Plaza,
// chat and the strict filter, friends, pair emotes (hug, piggyback), a cook-off
// invite, a karaoke duet, party travel through doors, car rides and a
// Speedway race, apartment visits, signup and login, location in the Friends
// panel (parked, see the fixme), invite links, boxing consent, and the shared
// photo booth.
//
// Two SwiftShader pages share one CPU, so timeouts are minutes, not seconds.
// Waits are on canvas `data-*` attributes (`data-frames`, `data-spot`,
// `data-doing` on peer tags, `data-city-car`, `data-race-phase`,
// `data-walk-in`), role locators and expect timeouts, never waitForTimeout.
// Not in CLIENT_SPECS and no recordTestMap call: this suite has its own config
// with a 20 minute timeout that the retry cap (180 s) would break.
//
// Naming: `tagOnA` is the peer name tag shown on A's screen (that is, B's tag
// as A sees it); `tagOnB` is A's tag as seen on B's screen.
import { dockAction } from "./dock.ts";
import { expect, test, type Browser, type Page } from "@playwright/test";

/** Init script: the first-visit walkthrough would cover the HUD, so mark it done. */
const ONBOARDED = () => {
  const key = "daydaze-save-v1";
  const parsed: unknown = JSON.parse(localStorage.getItem(key) ?? "{}");
  const save: Record<string, unknown> =
    typeof parsed === "object" && parsed !== null
      ? Object.fromEntries(Object.entries(parsed))
      : {};
  if (!("onboarded" in save))
    localStorage.setItem(key, JSON.stringify({ ...save, onboarded: true }));
};

/**
 * A control in the game menu, opening the menu first if it's shut. Same as
 * client-helpers.ts's fromMenu, a local copy (possibly historical: the import would also work).
 */
async function fromMenu(page: Page, name: string | RegExp, timeout = 150_000) {
  const toggle = page.getByRole("button", { name: "Menu", exact: true });
  if ((await toggle.getAttribute("aria-expanded", { timeout })) !== "true")
    await toggle.click();
  return page
    .getByRole("dialog", { name: "Menu" })
    .getByRole("button", { name, exact: typeof name === "string" });
}

/**
 * Opens a fresh player: a new browser context (so a new guest identity) with
 * onboarding skipped, joined online to `roomQuery` (default the Plaza; the
 * least-full copy of the room), with the `?debug=1` room buttons, and waits for
 * the tenth frame. `time` is an extra `&time=HH:MM` style query suffix.
 */
async function player(
  browser: Browser,
  time = "",
  roomQuery = "room=plaza",
): Promise<Page> {
  // a smaller canvas: two SwiftShader pages share the CPU
  const context = await browser.newContext({
    viewport: { width: 900, height: 600 },
  });
  await context.addInitScript(ONBOARDED);
  const page = await context.newPage();
  await page.goto(`/?online=1&quality=low&${roomQuery}&debug=1${time}`);
  await expect(page.locator("canvas")).toHaveAttribute("data-frames", "10", {
    timeout: 480_000,
  });
  return page;
}

// each test opens its own contexts; close them, pass or fail, so their
// SwiftShader canvases don't keep eating the CPU the next test needs
// (retries are deliberately not capped to 180 s: two-player city loads take
// several minutes on SwiftShader)

test.afterEach(async ({ browser }) => {
  for (const context of browser.contexts()) await context.close();
});

/** Page errors show in the test output, for debugging a broken frame loop. */
function logErrors(a: Page, b: Page) {
  for (const [who, page] of [
    ["A", a],
    ["B", b],
  ] as const)
    page.on("pageerror", (e) => console.log(`${who} page error:`, e.message));
}

/**
 * Two players in the Plaza who see each other and are friends (A sends the
 * request through B's name tag, B accepts). Returns both pages and each
 * one's view of the other's name tag; both panels are closed again.
 */
async function friends(browser: Browser) {
  const a = await player(browser);
  const b = await player(browser);
  logErrors(a, b);
  // the test-only debug bar can sit over a name tag at this viewport, so
  // click the tag itself (dispatchEvent) rather than whatever covers its spot
  const tagOnA = a.locator(".peer-tag .nametag");
  const tagOnB = b.locator(".peer-tag .nametag");
  await expect(tagOnA).toHaveCount(1, { timeout: 120_000 });
  await expect(tagOnB).toHaveCount(1, { timeout: 120_000 });
  await tagOnA.dispatchEvent("click");
  await a.getByRole("button", { name: "Add friend" }).click();
  await tagOnB.dispatchEvent("click");
  await b
    .getByRole("button", { name: "Accept friend request" })
    .click({ timeout: 60_000 });
  await expect(b.getByRole("button", { name: "Unfriend" })).toBeVisible();
  await b.getByRole("button", { name: "Close" }).click();
  await a.getByRole("button", { name: "Close" }).click();
  return { a, b, tagOnA, tagOnB };
}

test("two players meet in the Plaza, talk, become friends and play cards", async ({
  browser,
}) => {
  // chat, cards, emotes and a cook-off on two SwiftShader pages
  test.setTimeout(1_800_000);
  const a = await player(browser, "&time=12:00");
  const b = await player(browser, "&time=12:00");
  logErrors(a, b);
  const tagOnA = a.locator(".peer-tag .nametag");
  const tagOnB = b.locator(".peer-tag .nametag");
  await expect(tagOnA).toHaveCount(1, { timeout: 120_000 });
  await expect(tagOnB).toHaveCount(1, { timeout: 120_000 });

  const say = a.getByRole("textbox", { name: "Chat message" });
  await say.fill("hi from the plaza");
  await say.press("Enter");
  await expect(b.locator(".peer-tag .bubble")).toHaveText("hi from the plaza", {
    timeout: 60_000,
  });

  // B shows their pronouns; A sees them on B's card
  await b.getByRole("button", { name: "Dressing room" }).click();
  await b.getByRole("tab", { name: "Body" }).click();
  await b
    .getByRole("radiogroup", { name: "Pronouns" })
    .getByRole("radio", { name: "she/they" })
    .click();
  await b.getByRole("button", { name: "Close dressing room" }).click();
  await tagOnA.dispatchEvent("click");
  await expect(
    a.getByRole("region", { name: /'s card$/ }).getByText("she/they"),
  ).toBeVisible({ timeout: 60_000 });
  await a.getByRole("button", { name: "Add friend" }).click();
  await expect(
    a.getByRole("button", { name: "Friend request sent (take back)" }),
  ).toBeVisible();
  await tagOnB.dispatchEvent("click");
  await b.getByRole("button", { name: "Accept friend request" }).click();
  await expect(b.getByRole("button", { name: "Unfriend" })).toBeVisible();
  await b.getByRole("button", { name: "Close" }).click();
  await (await fromMenu(b, "Friends")).click();
  await expect(b.getByRole("list", { name: "Your friends" })).toContainText(
    "Daydaze Plaza #1",
  );
  // the Friends panel lists this room's copies and who's in each
  await expect(b.getByRole("region", { name: "Room copies" })).toContainText(
    "Daydaze Plaza #1: 2 here",
  );
  // B turns on the strict filter: A's swearing reaches B masked
  await b.getByLabel("Strict chat filter: hide swearing too").check();
  await b.getByRole("button", { name: "Close" }).click();
  await say.fill("well damn that");
  await say.press("Enter");
  await expect(b.locator(".peer-tag .bubble")).toHaveText("well **** that", {
    timeout: 60_000,
  });

  // a hand of Crazy Eights: A deals and goes first
  await tagOnA.dispatchEvent("click");
  await a.getByRole("button", { name: "Play Crazy Eights" }).click();
  const invite = b.getByRole("region", { name: "Card game invite" });
  await invite.getByRole("button", { name: "Play" }).click({ timeout: 60_000 });
  const tableA = a.getByRole("region", { name: "Crazy Eights" });
  const tableB = b.getByRole("region", { name: "Crazy Eights" });
  await expect(tableA.getByRole("status")).toContainText("Your turn", {
    timeout: 60_000,
  });
  await expect(tableB.getByRole("status")).toContainText("'s turn");
  await tableA.getByRole("button", { name: "Draw" }).click();
  await expect(tableB.getByRole("status")).toContainText("Your turn", {
    timeout: 60_000,
  });
  await expect(tableB).toContainText("holds 6");

  // a hug: A asks, B says yes and steps in; each sees the other in the pose
  await tagOnA.dispatchEvent("click");
  await a
    .getByRole("group", { name: "Do something together" })
    .getByRole("button", { name: "Hug" })
    .click();
  const ask = b.getByRole("region", { name: "Emote invite" });
  await ask.getByRole("button", { name: "Yes" }).click({ timeout: 60_000 });
  await expect(a.locator(".peer-tag")).toHaveAttribute(
    "data-doing",
    "pair:hug",
    { timeout: 60_000 },
  );
  await expect(b.locator(".peer-tag")).toHaveAttribute(
    "data-doing",
    "pair:hug",
    { timeout: 60_000 },
  );
  await b
    .getByRole("region", { name: "Together" })
    .getByRole("button", { name: "Stop" })
    .click();
  await expect(a.locator(".peer-tag")).not.toHaveAttribute(
    "data-doing",
    "pair:hug",
    { timeout: 60_000 },
  );

  // a piggyback: B climbs on A's back and is carried as A walks
  await tagOnA.dispatchEvent("click");
  await a
    .getByRole("group", { name: "Do something together" })
    .getByRole("button", { name: "Piggyback" })
    .click();
  await b
    .getByRole("region", { name: "Emote invite" })
    .getByRole("button", { name: "Yes" })
    .click({ timeout: 60_000 });
  for (const page of [a, b])
    await expect(page.locator(".peer-tag")).toHaveAttribute(
      "data-doing",
      "pair:piggyback",
      { timeout: 60_000 },
    );
  const before = await b.locator("canvas").getAttribute("data-spot");
  await a.locator("canvas").focus();
  await a.keyboard.down("ArrowUp");
  await expect
    .poll(() => b.locator("canvas").getAttribute("data-spot"), {
      timeout: 120_000,
    })
    .not.toBe(before);
  await a.keyboard.up("ArrowUp");
  // still on: walking doesn't end a piggyback, Stop does
  await expect(a.locator(".peer-tag")).toHaveAttribute(
    "data-doing",
    "pair:piggyback",
  );
  await b
    .getByRole("region", { name: "Together" })
    .getByRole("button", { name: "Stop" })
    .click();
  await expect(a.locator(".peer-tag")).not.toHaveAttribute(
    "data-doing",
    "pair:piggyback",
    { timeout: 60_000 },
  );

  // a cook-off challenge: B takes it, and both are sent to the kitchen
  await tagOnA.dispatchEvent("click");
  await a.getByRole("button", { name: "Challenge to a cook-off" }).click();
  await b
    .getByRole("region", { name: "Cook-off invite" })
    .getByRole("button", { name: "Cook" })
    .click({ timeout: 60_000 });
  await expect(b.getByText("You're in. Head to Kamayan Hall")).toBeVisible();
  await expect(a.getByText("is in. Head to Kamayan Hall")).toBeVisible({
    timeout: 60_000,
  });

  // a karaoke duet: both go up to the Loft, A asks, B says yes, and they
  // trade lines; each part's score crosses the relay to a shared total
  for (const page of [a, b])
    await page.getByRole("button", { name: "Go to Karaoke Loft" }).click();
  await expect(tagOnA).toHaveCount(1, { timeout: 240_000 });
  // in the Loft, B's name tag can sit under the test-only debug buttons:
  // click the tag itself rather than whatever covers its spot
  await tagOnA.dispatchEvent("click");
  await a.getByRole("button", { name: "Sing a duet" }).click();
  await b
    .getByRole("group", { name: "Duet invite" })
    .getByRole("button", { name: "Sing!" })
    .click({ timeout: 120_000 });
  for (const page of [a, b]) {
    const mic = page.getByRole("region", { name: "Karaoke" });
    await expect(mic).toContainText("duet with", { timeout: 120_000 });
    await expect(mic.getByRole("status")).toContainText("together", {
      timeout: 300_000,
    });
  }
});

test("friends party through doors, ride in a car and race at the Speedway", async ({
  browser,
}) => {
  test.setTimeout(1_800_000);
  const { a, b, tagOnA, tagOnB } = await friends(browser);
  // A invites B (a friend now) to a party; when A goes through to the
  // Velvet Room, B follows into the same copy
  await tagOnA.dispatchEvent("click");
  await a.getByRole("button", { name: "Invite to your party" }).click();
  await b
    .getByRole("region", { name: "Party invite" })
    .getByRole("button", { name: "Join" })
    .click({ timeout: 60_000 });
  await expect(a.getByRole("region", { name: "Party" })).toContainText(
    "Your party:",
    { timeout: 60_000 },
  );
  await a.getByRole("button", { name: "Go to Velvet Room" }).click();
  for (const page of [a, b])
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      "The Velvet Room",
      { timeout: 240_000 },
    );
  await expect(tagOnA).toHaveCount(1, { timeout: 120_000 });
  await expect(tagOnB).toHaveCount(1, { timeout: 120_000 });
  await expect(b.getByRole("region", { name: "Party" })).toContainText(
    "you follow them through doors",
  );

  // the party heads into the city; A gets in the car and gives B a ride.
  // Two SwiftShader pages in the city draw a frame every 1.5 to 5 s, so
  // every step here waits minutes, not seconds
  await a.getByRole("button", { name: "Go to City" }).click();
  for (const page of [a, b])
    await expect(page.locator("canvas")).toHaveAttribute(
      "data-city-car",
      "parked",
      { timeout: 240_000 },
    );
  // both are on the server's clock, so both run the same shared traffic era
  // (an era turns over every 3 minutes: read both again if it did between)
  await expect(async () => {
    const eras = await Promise.all(
      [a, b].map((page) =>
        page.locator("canvas").getAttribute("data-traffic-era"),
      ),
    );
    expect(eras[0]).toMatch(/^\d+$/);
    expect(eras[0]).toBe(eras[1]);
  }).toPass({ timeout: 240_000 });
  await expect(tagOnA).toHaveCount(1, { timeout: 120_000 });
  await (await dockAction(a, "Drive your car")).click();
  await expect(a.locator("canvas")).toHaveAttribute(
    "data-city-car",
    "driving",
    { timeout: 120_000 },
  );
  await tagOnA.dispatchEvent("click");
  await a.getByRole("button", { name: "Offer a ride" }).click();
  await b
    .getByRole("region", { name: "Ride offer" })
    .getByRole("button", { name: "Get in" })
    .click({ timeout: 180_000 });
  await expect(b.getByRole("region", { name: "Ride" })).toContainText(
    "Riding with",
  );
  await expect(a.locator(".peer-tag")).toHaveAttribute("data-doing", "ride", {
    timeout: 180_000,
  });
  // A drives off: B moves with the car without walking a step
  const parkedAt = await b.locator("canvas").getAttribute("data-spot");
  await a.locator("canvas").focus();
  await a.keyboard.down("ArrowUp");
  await expect
    .poll(() => b.locator("canvas").getAttribute("data-spot"), {
      timeout: 180_000,
    })
    .not.toBe(parkedAt);
  await a.keyboard.up("ArrowUp");
  await b.getByRole("button", { name: "Get out" }).click();
  await expect(b.getByRole("region", { name: "Ride" })).toHaveCount(0);
  await expect(a.locator(".peer-tag")).not.toHaveAttribute(
    "data-doing",
    "ride",
    { timeout: 180_000 },
  );

  // the party goes on to the Speedway, and A challenges B to a race: both
  // get the green light together and see each other's kart on the oval
  await a.getByRole("button", { name: "Go to Speedway" }).click();
  for (const page of [a, b])
    await expect(page.locator("canvas")).toHaveAttribute(
      "data-race-phase",
      "walk",
      { timeout: 240_000 },
    );
  await tagOnA.dispatchEvent("click");
  await a.getByRole("button", { name: "Race on the Neon Oval" }).click();
  await b
    .getByRole("region", { name: "Race invite" })
    .getByRole("button", { name: "Race!" })
    .click({ timeout: 120_000 });
  for (const page of [a, b])
    await expect(page.locator("canvas")).toHaveAttribute(
      "data-race-phase",
      "racing",
      { timeout: 180_000 },
    );
  for (const page of [a, b])
    await expect(page.locator(".peer-tag")).toHaveAttribute(
      "data-doing",
      "car:zip-kart",
      { timeout: 180_000 },
    );
});

test("a friend visits your apartment while the door is unlocked", async ({
  browser,
}) => {
  test.setTimeout(1_200_000);
  const { a, b, tagOnA, tagOnB } = await friends(browser);
  // A goes home and unlocks the door; B visits from the Friends panel, and
  // is sent back out when A locks up. A's private album stays on A's device.
  await a.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 1;
    localStorage.setItem(
      "daydaze-album-v1",
      JSON.stringify([
        { src: canvas.toDataURL(), place: "Photo booth", at: Date.now() },
      ]),
    );
  });
  await a.getByRole("button", { name: "Go to Apartment" }).click();
  await a
    .getByRole("button", { name: "Door: locked" })
    .click({ timeout: 240_000 });
  await expect(a.getByRole("button", { name: "Door: unlocked" })).toBeVisible();
  await (await fromMenu(b, "Friends")).click();
  await b
    .getByRole("button", { name: /^Visit .+'s place$/ })
    .first()
    .click();
  await expect(b.getByText(/You're at .+'s place\./)).toBeVisible({
    timeout: 240_000,
  });
  await expect(b.getByRole("heading", { level: 1 })).toHaveText(
    /'s apartment$/,
  );
  await expect(tagOnA).toHaveCount(1, { timeout: 180_000 });
  await expect(tagOnB).toHaveCount(1, { timeout: 180_000 });
  await expect(a.getByRole("img", { name: "3D room view" })).toHaveAttribute(
    "data-apartment-photos",
    "1",
    { timeout: 120_000 },
  );
  await expect(
    b.getByRole("button", { name: "Photo album", exact: true }),
  ).toHaveCount(0);
  await expect(b.locator("canvas[data-apartment-photos]")).toHaveCount(0);
  await a.getByRole("button", { name: "Door: unlocked" }).click();
  await expect(b.getByText(/locked up/)).toBeVisible({ timeout: 180_000 });
  await expect(b.getByRole("heading", { level: 1 })).not.toHaveText(
    /apartment/,
    { timeout: 180_000 },
  );
});

test("a guest signs up, logs out and logs back in, keeping their progress", async ({
  browser,
}) => {
  const b = await player(browser);
  // B signs up (keeping the guest's progress), logs out, and logs back in
  const name = `Tester${Date.now() % 100000}`;
  await (await fromMenu(b, "Friends")).click();
  const acct = b.getByRole("region", { name: "Account" });
  await acct.getByLabel("Name").fill(name);
  await acct.getByLabel("Password").fill("correct horse battery");
  await acct.getByRole("button", { name: "Sign up" }).click();
  await expect(acct).toContainText(`Signed in as ${name}`, { timeout: 60_000 });
  await acct.getByRole("button", { name: "Log out" }).click();
  await expect(acct.getByRole("status")).toContainText("Logged out", {
    timeout: 60_000,
  });
  await acct.getByLabel("Name").fill(name);
  await acct.getByLabel("Password").fill("correct horse battery");
  await acct.getByRole("button", { name: "Log in" }).click();
  await expect(acct.getByRole("status")).toContainText(
    `Welcome back, ${name}`,
    {
      timeout: 60_000,
    },
  );
});

/**
 * Puts her at a point in the city (dev build: `__dd`), as the dev teleport
 * does; the server then sees her walk in from the sidewalk without a
 * reconnect. Unlike the helper in client-helpers.ts it neither clears a walk
 * in flight nor waits for the canvas to report the new position.
 */
async function placeInCity(page: Page, [x, z]: readonly [number, number]) {
  await page.waitForFunction(() => Reflect.get(window, "__dd") !== undefined);
  await page.evaluate(
    ([px, pz]) => {
      const get = (o: unknown, k: string): unknown =>
        typeof o === "object" && o !== null ? Reflect.get(o, k) : undefined;
      const player = get(Reflect.get(window, "__dd"), "player");
      const walk = get(player, "walk");
      const before = get(player, "before");
      const pos = get(player, "pos");
      const set = get(pos, "set");
      if (
        typeof player !== "object" ||
        player === null ||
        typeof walk !== "object" ||
        walk === null ||
        typeof before !== "object" ||
        before === null ||
        typeof set !== "function"
      )
        throw new Error("no dev player");
      Reflect.set(walk, "pos", [px, pz]);
      Reflect.set(before, "pos", [px, pz]);
      Reflect.apply(set, pos, [px, 0, pz]);
      Reflect.set(player, "acc", 0);
    },
    [x, z] as const,
  );
}

// Keep this above the invite-link test: that one leaves Plaza copy 2 open,
// and the least-full join would then split this pair across two copies.
// Root cause of the old flake (#1677): `?at=112,-8` teleports the client after
// the first frames, so the server often took the default spawn (8, 12) as her
// first pose and then refused the 106 m jump as a teleport (MAX_CITY_STEP is
// 100 m): it kept her at the spawn, so her venue never changed. She now starts
// at the spawn and covers the distance in hops the server accepts.
test("a friend's location follows them into a walk-in venue, and Go to lands inside", async ({
  browser,
}) => {
  test.setTimeout(1_200_000);
  const { a, b } = await friends(browser);
  // A leaves the Plaza for the city spawn, then the sidewalk outside the
  // Velvet Room in two hops the server's speed budget allows (98 m, then 8 m).
  // The budget refills 100 m per second of real time since her last accepted
  // pose, so each hop waits 2 s after the previous pose was sent (`data-spot`).
  await a.goto("/?online=1&quality=low&room=city&debug=1");
  const canvasA = a.locator("canvas");
  await expect(canvasA).toHaveAttribute("data-frames", "10", {
    timeout: 480_000,
  });
  const hop = async (x: number, z: number, from: string) => {
    await expect(canvasA).toHaveAttribute("data-spot", from, {
      timeout: 240_000,
    });
    const since = await a.evaluate(() => performance.now());
    await a.waitForFunction((t) => performance.now() - t > 2_000, since);
    await placeInCity(a, [x, z]);
  };
  await hop(104, -8, "8.0,12.0");
  await hop(112, -8, "104.0,-8.0");
  await expect(canvasA).toHaveAttribute("data-spot", "112.0,-8.0", {
    timeout: 240_000,
  });
  // and long enough before the walk in below
  const settled = await a.evaluate(() => performance.now());
  await a.waitForFunction((t) => performance.now() - t > 2_000, settled);
  await (await fromMenu(b, "Friends")).click();
  const list = b.getByRole("list", { name: "Your friends" });
  await expect(list).toContainText("Downtown and Nightlife Row #1", {
    timeout: 120_000,
  });
  // she walks in: the same socket, so no reconnect, yet her venue changes
  await placeInCity(a, [112, -18]);
  await expect(list).toContainText("The Velvet Room #1", { timeout: 120_000 });
  // B goes to her and lands inside the club, not out on the street
  await list.getByRole("button", { name: /^Go to / }).click();
  await expect(b.locator("canvas")).toHaveAttribute(
    "data-walk-in",
    "velvet-room",
    { timeout: 240_000 },
  );
  // and she steps back out: wait for B's city scene to finish booting before opening Menu
  await placeInCity(a, [112, -8]);
  // A's frame loop sends the exit (`data-spot` follows the sent pose), which a
  // starved renderer can delay; waiting here tells a stale Friends list that
  // the server kept apart from one A never sent (#1426)
  await expect(a.locator("canvas")).toHaveAttribute("data-spot", "112.0,-8.0", {
    timeout: 240_000,
  });
  await expect(b.locator("canvas")).toHaveAttribute("data-frames", "10", {
    timeout: 480_000,
  });
  await (await fromMenu(b, "Friends", 240_000)).click();
  await expect(list).toContainText("Downtown and Nightlife Row #1", {
    timeout: 120_000,
  });
});

test("an invite link brings a friend into the same room copy", async ({
  browser,
}) => {
  // A starts in Plaza copy 2, so a plain join (the least-full copy, 1)
  // would put B somewhere else
  const open = async (url: string) => {
    const context = await browser.newContext({
      viewport: { width: 900, height: 600 },
    });
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await context.addInitScript(ONBOARDED);
    const page = await context.newPage();
    await page.goto(url);
    await expect(page.locator("canvas")).toHaveAttribute("data-frames", "10", {
      timeout: 480_000,
    });
    return page;
  };
  const a = await open("/?join=plaza.2&quality=low");
  await (await fromMenu(a, "Copy invite link", 120_000)).click();
  const note = a.getByRole("status").filter({ hasText: "invite link" });
  await expect(note).toContainText("/?join=plaza.2");
  const link = /https?:\/\/\S+/.exec((await note.textContent()) ?? "")?.[0];
  expect(link).toBeTruthy();
  const b = await open(`${link}&quality=low`);
  // each sees the other: the same copy
  await expect(a.locator(".peer-tag .nametag")).toHaveCount(1, {
    timeout: 120_000,
  });
  await expect(b.locator(".peer-tag .nametag")).toHaveCount(1, {
    timeout: 120_000,
  });
  await (await fromMenu(b, "Copy invite link")).click();
  await expect(
    b.getByRole("status").filter({ hasText: "invite link" }),
  ).toContainText("/?join=plaza.2");
});

test("boxing challenges require consent and either fighter can leave", async ({
  browser,
}) => {
  test.setTimeout(720_000);
  // The walk-in route is covered by the client suite; the standalone gym
  // isolates the same combat and relay logic from two simultaneous city renders.
  const a = await player(browser, "", "room=boxing-gym&at=0,3.5");
  const b = await player(browser, "", "room=boxing-gym&at=0,4.4");
  const tag = a.locator(".peer-tag .nametag");
  await expect(tag).toHaveCount(1, { timeout: 120_000 });
  await tag.dispatchEvent("click");
  await a.getByRole("button", { name: "Challenge to a fight" }).click();
  const invite = b.getByRole("region", { name: "Fight challenge" });
  await expect(invite).toBeVisible({ timeout: 60_000 });
  await expect(b.getByRole("region", { name: "Sparring" })).toHaveCount(0);
  await invite.getByRole("button", { name: "Decline" }).click();
  await expect(a.getByRole("region", { name: "Fight challenge" })).toHaveCount(
    0,
  );
  await tag.dispatchEvent("click");
  await a.getByRole("button", { name: "Challenge to a fight" }).click();
  await invite.getByRole("button", { name: "Accept" }).click();
  const boutA = a.getByRole("region", { name: "Sparring" });
  const boutB = b.getByRole("region", { name: "Sparring" });
  await expect(boutA).toBeVisible({ timeout: 60_000 });
  await expect(boutB).toBeVisible();
  const hitsA = boutA.locator("[data-fight-hits]");
  const hitsB = boutB.locator("[data-fight-hits]");
  await boutA.getByRole("button", { name: "2 Jab" }).click();
  await expect(hitsA).toHaveAttribute("data-fight-hits", "0:1", {
    timeout: 60_000,
  });
  await expect(hitsB).toHaveAttribute("data-fight-hits", "1:0");
  await boutB.getByRole("button", { name: "2 Jab" }).click();
  await expect(hitsB).toHaveAttribute("data-fight-hits", "1:1", {
    timeout: 60_000,
  });
  await expect(hitsA).toHaveAttribute("data-fight-hits", "1:1");
  await boutA.getByRole("button", { name: "Walk away", exact: true }).click();
  await expect(boutA).toHaveCount(0);
  await expect(boutB).toHaveCount(0, { timeout: 60_000 });
  await tag.dispatchEvent("click");
  await a.getByRole("button", { name: "Challenge to a fight" }).click();
  await invite.getByRole("button", { name: "Accept" }).click();
  await expect(boutA).toBeVisible({ timeout: 60_000 });
  await expect(boutB).toBeVisible();
  await b.context().close();
  await expect(boutA).toHaveCount(0, { timeout: 60_000 });
});

test("two friends take a photo booth polaroid and both receive it", async ({
  browser,
}) => {
  test.setTimeout(1_800_000);
  const query = "room=amusement-park&at=-7.9,-7.4";
  const a = await player(browser, "", query);
  const b = await player(browser, "", query);
  logErrors(a, b);
  await expect(a.locator(".peer-tag .nametag")).toHaveCount(1, {
    timeout: 120_000,
  });
  await expect(b.locator(".peer-tag .nametag")).toHaveCount(1, {
    timeout: 120_000,
  });
  await a
    .getByRole("button", { name: "Visit photo booth", exact: true })
    .click();
  const boothA = a.getByRole("dialog", { name: "Photo booth" });
  const boothB = b.getByRole("dialog", { name: "Photo booth" });
  // A room snapshot can arrive before the first position update. Walk both
  // participants to the booth and wait until each sees the other nearby.
  await b
    .getByRole("button", { name: "Visit photo booth", exact: true })
    .click();
  try {
    await expect(boothB.getByRole("button", { name: /^Invite / })).toBeVisible({
      timeout: 120_000,
    });
  } catch (error) {
    for (const [label, page] of [
      ["host", a],
      ["guest", b],
    ] as const) {
      const frames = await page.evaluate(() =>
        JSON.stringify(Reflect.get(window, "__ddNet") ?? []),
      );
      await test.info().attach(`booth-${label}-network`, {
        body: frames,
        contentType: "application/json",
      });
    }
    throw error;
  }
  await boothA
    .getByRole("button", { name: /^Invite / })
    .click({ timeout: 120_000 });
  await boothB
    .getByRole("button", { name: "Decline" })
    .click({ timeout: 120_000 });
  await expect(boothB).toBeHidden();
  await boothA
    .getByRole("button", { name: /^Invite / })
    .click({ timeout: 120_000 });
  await boothB
    .getByRole("button", { name: "Accept photo invitation" })
    .click({ timeout: 120_000 });
  await boothA.getByRole("button", { name: "Thinking" }).click();
  await boothB.getByRole("button", { name: "Lean back" }).click();
  await boothA
    .getByRole("button", { name: "Ready for photo" })
    .click({ timeout: 180_000 });
  await expect(boothB.getByText(/is ready\.$/)).toBeVisible({
    timeout: 120_000,
  });
  // Choosing the already selected pose must leave A's consent intact.
  await boothB.getByRole("button", { name: "Lean back" }).click();
  await expect(boothB.getByText(/is ready\.$/)).toBeVisible();
  await boothB
    .getByRole("button", { name: "Ready for photo" })
    .click({ timeout: 180_000 });
  for (const panel of [boothA, boothB]) {
    await expect(
      panel.getByRole("img", { name: "Your instant print" }),
    ).toBeVisible({ timeout: 120_000 });
  }
  for (const page of [a, b]) {
    await expect
      .poll(() =>
        page.evaluate(() =>
          (() => {
            const entries: unknown = JSON.parse(
              localStorage.getItem("daydaze-album-v1") ?? "[]",
            );
            return Array.isArray(entries) ? entries.length : 0;
          })(),
        ),
      )
      .toBe(1);
  }
});

test("rate the fit: players vote on a runway walk and late joiners see no strip", async ({
  browser,
}) => {
  test.setTimeout(720_000);
  const a = await player(browser, "", "room=catwalk&theme=y2k");
  const b = await player(browser, "", "room=catwalk&theme=y2k");
  logErrors(a, b);
  await expect(a.locator(".peer-tag .nametag")).toHaveCount(1, {
    timeout: 120_000,
  });
  await expect(b.locator(".peer-tag .nametag")).toHaveCount(1, {
    timeout: 120_000,
  });

  // Vote before opening the third browser: on CPU SwiftShader a cold player
  // load can outlast the 30 s walk TTL and close the strip before B clicks.
  await a.getByRole("button", { name: "Walk the runway" }).click();
  const stripB = b.getByRole("group", { name: "Rate the fit" });
  await expect(stripB).toBeVisible({ timeout: 60_000 });
  await expect(stripB.getByText(/is walking/)).toBeVisible();
  await stripB.getByRole("button", { name: "Slay" }).click({ timeout: 15_000 });
  await expect(stripB.getByText("Voted")).toBeVisible({ timeout: 30_000 });

  const resultA = a.locator("[data-fit-score]");
  await expect(resultA).toBeVisible({ timeout: 60_000 });
  await expect(resultA).toContainText("1 Slay");
  await expect(resultA).toContainText("Fit ");

  // Late joiner enters after A started a second walk: must not receive a strip.
  await a.getByRole("button", { name: "Go again" }).click();
  await expect(stripB.getByRole("button", { name: "Slay" })).toBeVisible({
    timeout: 60_000,
  });
  const c = await player(browser, "", "room=catwalk&theme=y2k");
  c.on("pageerror", (e) => console.log("C page error:", e.message));
  await expect(c.locator(".peer-tag .nametag")).toHaveCount(2, {
    timeout: 120_000,
  });
  await expect(c.getByRole("group", { name: "Rate the fit" })).toHaveCount(0);
});

/** Walk from the museum sidewalk through its doorway using actual movement
 * keys. The dev camera is read only to choose camera-relative directions. */
async function walkMuseumRoute(
  page: Page,
  destination: readonly [number, number],
  stopAtDoor = false,
) {
  const canvas = page.locator("canvas");
  await expect(canvas).toHaveAttribute("data-player-x", /^-?\d+/, {
    timeout: 90_000,
  });
  for (let step = 0; step < 30; step++) {
    if (stopAtDoor && (await canvas.getAttribute("data-walk-in")) === "museum")
      return;
    const x = Number(await canvas.getAttribute("data-player-x"));
    const z = Number(await canvas.getAttribute("data-player-z"));
    if (Math.hypot(destination[0] - x, destination[1] - z) < 0.55) return;
    const [forwardX, forwardZ] = await page.evaluate(() => {
      const probe: unknown = Reflect.get(window, "__dd");
      if (
        !probe ||
        typeof probe !== "object" ||
        !("get" in probe) ||
        typeof probe.get !== "function"
      )
        throw Error("Camera probe unavailable");
      const state: unknown = Reflect.apply(probe.get, probe, []);
      if (!state || typeof state !== "object" || !("camera" in state))
        throw Error("Camera unavailable");
      const camera = state.camera;
      if (!camera || typeof camera !== "object" || !("matrixWorld" in camera))
        throw Error("Camera matrix unavailable");
      const matrix = camera.matrixWorld;
      if (
        !matrix ||
        typeof matrix !== "object" ||
        !("elements" in matrix) ||
        !Array.isArray(matrix.elements)
      )
        throw Error("Camera basis unavailable");
      const x: unknown = matrix.elements[8],
        z: unknown = matrix.elements[10];
      if (typeof x !== "number" || typeof z !== "number")
        throw Error("Invalid camera basis");
      return [-x, -z];
    });
    const dx = destination[0] - x,
      dz = destination[1] - z;
    const right = -forwardZ * dx + forwardX * dz,
      forward = forwardX * dx + forwardZ * dz;
    const keys: string[] = [];
    if (Math.abs(right) >= Math.abs(forward) * 0.414)
      keys.push(right > 0 ? "KeyD" : "KeyA");
    if (Math.abs(forward) >= Math.abs(right) * 0.414)
      keys.push(forward > 0 ? "KeyW" : "KeyS");
    for (const key of keys) await page.keyboard.down(key);
    try {
      await page.waitForFunction(
        ({ x, z, stopAtDoor, destination }) => {
          const canvas = document.querySelector("canvas");
          if (!canvas) return false;
          return (
            (stopAtDoor && canvas.dataset.walkIn === "museum") ||
            Math.hypot(
              Number(canvas.dataset.playerX) - destination[0],
              Number(canvas.dataset.playerZ) - destination[1],
            ) < 0.55 ||
            Math.hypot(
              Number(canvas.dataset.playerX) - x,
              Number(canvas.dataset.playerZ) - z,
            ) >= 0.7
          );
        },
        { x, z, stopAtDoor, destination },
        { timeout: 90_000 },
      );
    } finally {
      for (const key of keys) await page.keyboard.up(key);
    }
  }
  throw Error("Museum route did not reach its target");
}

test("museum relay visitors choose roles, complete a shared round and rematch", async ({
  browser,
}) => {
  // Both use the same normal city copy and start outside the museum door.
  const a = await player(
    browser,
    "&time=12:00",
    "room=city&at=-262,9&join=city.1",
  );
  const b = await player(
    browser,
    "&time=12:00",
    "room=city&at=-262,9&join=city.1",
  );
  logErrors(a, b);
  await Promise.all([
    walkMuseumRoute(a, [-262, 16.2], true),
    walkMuseumRoute(b, [-262, 16.2], true),
  ]);
  await expect(a.locator("canvas")).toHaveAttribute("data-walk-in", "museum", {
    timeout: 180_000,
  });
  await expect(b.locator("canvas")).toHaveAttribute("data-walk-in", "museum", {
    timeout: 180_000,
  });
  // Stage near (but outside) each checkpoint before the short server clock starts.
  await Promise.all([
    walkMuseumRoute(a, [-259, 18.2]),
    walkMuseumRoute(b, [-265, 18.2]),
  ]);
  await a.getByRole("button", { name: "Museum Relay", exact: true }).click();
  const panelA = a.getByRole("dialog", { name: "Museum Relay" }),
    panelB = b.getByRole("dialog", { name: "Museum Relay" });
  await panelA.getByRole("button", { name: "Open lobby" }).click();
  await expect(panelA.getByRole("button", { name: /^Invite / })).toBeEnabled({
    timeout: 180_000,
  });
  await panelA.getByRole("button", { name: /^Invite / }).click();
  await expect(
    panelB.getByRole("button", { name: "Accept invite" }),
  ).toBeEnabled({ timeout: 90_000 });
  await panelB.getByRole("button", { name: "Accept invite" }).click();
  await expect(panelA.getByText("Lobby full · 2 of 2 visitors")).toBeVisible({
    timeout: 90_000,
  });
  await Promise.all([
    panelA.getByRole("button", { name: "West gallery" }).click(),
    panelB.getByRole("button", { name: "East gallery" }).click(),
  ]);
  await expect(
    panelA.getByRole("button", { name: "West gallery" }),
  ).toHaveAttribute("aria-pressed", "true", { timeout: 90_000 });
  await expect(
    panelB.getByRole("button", { name: "East gallery" }),
  ).toHaveAttribute("aria-pressed", "true", { timeout: 90_000 });
  await Promise.all([
    panelA.getByRole("button", { name: "Ready", exact: true }).click(),
    panelB.getByRole("button", { name: "Ready", exact: true }).click(),
  ]);
  await expect(panelA.getByRole("button", { name: "Start round" })).toBeEnabled(
    { timeout: 90_000 },
  );
  await panelA.getByRole("button", { name: "Start round" }).click();
  const walkA = panelA.getByRole("button", { name: "Walk to checkpoint" }),
    walkB = panelB.getByRole("button", { name: "Walk to checkpoint" });
  await Promise.all([
    expect(walkA).toBeEnabled({ timeout: 30_000 }),
    expect(walkB).toBeEnabled({ timeout: 30_000 }),
  ]);
  await Promise.all([walkA.click(), walkB.click()]);
  await Promise.all([
    expect(
      panelA.getByText("Relay completed! Both checkpoints reached."),
    ).toBeVisible({ timeout: 60_000 }),
    expect(
      panelB.getByText("Relay completed! Both checkpoints reached."),
    ).toBeVisible({ timeout: 60_000 }),
  ]);
  await panelA.getByRole("button", { name: "Rematch" }).click();
  await Promise.all([
    expect(panelA.getByText("Round 2 · Lobby")).toBeVisible({
      timeout: 90_000,
    }),
    expect(panelB.getByText("Round 2 · Lobby")).toBeVisible({
      timeout: 90_000,
    }),
  ]);
  await expect(
    panelA.getByRole("button", { name: "Start round" }),
  ).toBeDisabled();
  await b.context().close();
  await expect(panelA.getByRole("button", { name: "Open lobby" })).toBeVisible({
    timeout: 120_000,
  });
});
