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
 * reconnect. Prepare the new position by clearing a walk in flight, then
 * wait for the actual online frame loop to send that pose.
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
      Reflect.set(walk, "target", null);
      Reflect.set(before, "pos", [px, pz]);
      Reflect.apply(set, pos, [px, 0, pz]);
      Reflect.set(player, "acc", 0);
    },
    [x, z] as const,
  );
  await expect(page.locator("canvas")).toHaveAttribute(
    "data-spot",
    `${x.toFixed(1)},${z.toFixed(1)}`,
    { timeout: 240_000 },
  );
}

/** Wait for actual outgoing pose traffic to settle before a test-only hop.
 * `data-spot` tracks the requested client pose; the transport may send it
 * later or send an intervening action update that resets server move credit. */
async function waitForCityMoveCredit(page: Page) {
  await page.waitForFunction(
    () => {
      const frames: unknown = Reflect.get(window, "__ddNet");
      if (!Array.isArray(frames)) return false;
      // Inspect the existing development frame ring without requiring a
      // newer array API than the browser test's TypeScript target.
      let last: number | null = null;
      for (const frame of frames) {
        const value: unknown = frame;
        if (typeof value !== "object" || value === null) continue;
        const at: unknown = Reflect.get(value, "at");
        if (
          Reflect.get(value, "dir") === "out" &&
          Reflect.get(value, "type") === "update" &&
          typeof at === "number"
        )
          last = at;
      }
      return last !== null && Date.now() - last > 2_000;
    },
    null,
    { timeout: 120_000 },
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
  // A leaves the Plaza for the city spawn, then follows clear sidewalk/road
  // segments to the Velvet Room. Keep each hop well below the server's
  // 100 m cap so queued poses and renderer jitter have ample budget. Every
  // point is separately verified by RoomCore's browser route test.
  await a.goto("/?online=1&quality=low&room=city&debug=1");
  const canvasA = a.locator("canvas");
  await expect(canvasA).toHaveAttribute("data-frames", "10", {
    timeout: 480_000,
  });
  const hop = async (x: number, z: number, from: string) => {
    await expect(canvasA).toHaveAttribute("data-spot", from, {
      timeout: 240_000,
    });
    await waitForCityMoveCredit(a);
    await placeInCity(a, [x, z]);
  };
  await hop(8, -8, "8.0,12.0");
  await hop(56, -8, "8.0,-8.0");
  await hop(104, -8, "56.0,-8.0");
  await hop(112, -8, "104.0,-8.0");
  await expect(canvasA).toHaveAttribute("data-spot", "112.0,-8.0", {
    timeout: 240_000,
  });
  // and long enough before the walk in below
  await waitForCityMoveCredit(a);
  await (await fromMenu(b, "Friends")).click();
  const list = b.getByRole("list", { name: "Your friends" });
  await expect(list).toContainText("Downtown and Nightlife Row #1", {
    timeout: 120_000,
  });
  // she walks in: the same socket, so no reconnect, yet her venue changes
  await waitForCityMoveCredit(a);
  await placeInCity(a, [112, -18]);
  await expect(canvasA).toHaveAttribute("data-walk-in", "velvet-room", {
    timeout: 240_000,
  });
  await expect(list).toContainText("The Velvet Room #1", { timeout: 120_000 });
  // B goes to her and lands inside the club, not out on the street
  await list.getByRole("button", { name: /^Go to / }).click();
  await expect(b.locator("canvas")).toHaveAttribute(
    "data-walk-in",
    "velvet-room",
    { timeout: 240_000 },
  );
  // and she steps back out: wait for B's city scene to finish booting before opening Menu
  await waitForCityMoveCredit(a);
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

test("friends walking into the Karaoke Loft can start and finish a duet", async ({
  browser,
}) => {
  test.setTimeout(1_800_000);
  const { a, b } = await friends(browser);
  const moveTo = async (
    page: Page,
    [x, z]: readonly [number, number],
    from: string,
  ) => {
    const canvas = page.locator("canvas");
    await expect(canvas).toHaveAttribute("data-spot", from, {
      timeout: 240_000,
    });
    await waitForCityMoveCredit(page);
    await placeInCity(page, [x, z]);
  };
  // Both enter the city transport room and hop within the server's speed budget
  // to the sidewalk outside the Karaoke Loft ([128, 66]).
  for (const page of [a, b]) {
    await page.goto("/?online=1&quality=low&room=city&debug=1");
    await expect(page.locator("canvas")).toHaveAttribute("data-frames", "10", {
      timeout: 480_000,
    });
    await moveTo(page, [80, 48], "8.0,12.0");
    // Follow the clear streets around the Loft, rather than jumping
    // diagonally through its wall (the server rejects that move).
    await moveTo(page, [80, 44], "80.0,48.0");
    await moveTo(page, [128, 44], "80.0,44.0");
    await moveTo(page, [128, 66], "128.0,44.0");
    await expect(page.locator("canvas")).toHaveAttribute(
      "data-spot",
      "128.0,66.0",
      { timeout: 240_000 },
    );
    await waitForCityMoveCredit(page);
  }
  const tagOnA = a.locator(".peer-tag .nametag");
  await expect(tagOnA).toHaveCount(1, { timeout: 120_000 });

  // Only A steps inside the Karaoke Loft; B stays on the sidewalk.
  await placeInCity(a, [124.1, 66]);
  await expect(a.locator("canvas")).toHaveAttribute("data-walk-in", "karaoke", {
    timeout: 240_000,
  });
  await expect(a.locator("canvas")).toHaveAttribute("data-spot", "124.1,66.0", {
    timeout: 240_000,
  });
  await tagOnA.dispatchEvent("click");
  await expect(a.getByRole("region", { name: /'s card$/ })).toBeVisible();
  await expect(a.getByRole("button", { name: "Sing a duet" })).toHaveCount(0);
  await expect(a.getByRole("button", { name: "Offer a ride" })).toHaveCount(0);
  await a.getByRole("button", { name: "Close" }).click();

  // Now B steps inside too; both stay in the city transport room.
  await placeInCity(b, [124.1, 66]);
  await expect(b.locator("canvas")).toHaveAttribute("data-walk-in", "karaoke", {
    timeout: 240_000,
  });
  await expect(b.locator("canvas")).toHaveAttribute("data-spot", "124.1,66.0", {
    timeout: 240_000,
  });
  await tagOnA.dispatchEvent("click");
  await expect(a.getByRole("button", { name: "Sing a duet" })).toBeVisible({
    timeout: 60_000,
  });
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
  const a = await player(browser, "", "room=catwalk&join=catwalk.1&theme=y2k");
  const b = await player(browser, "", "room=catwalk&join=catwalk.1&theme=y2k");
  logErrors(a, b);
  await expect(a.locator(".peer-tag .nametag")).toHaveCount(1, {
    timeout: 120_000,
  });
  await expect(b.locator(".peer-tag .nametag")).toHaveCount(1, {
    timeout: 120_000,
  });

  // Prepare the late joiner's scene in another copy before opening the
  // 18-second walk. Cold SwiftShader loading can take several minutes.
  const c = await player(browser, "", "room=catwalk&join=catwalk.2&theme=y2k");
  c.on("pageerror", (e) => console.log("C page error:", e.message));
  await (await fromMenu(c, "Friends")).click();
  const copiesC = c.getByRole("region", { name: "Room copies" });
  await expect(copiesC).toContainText("You're in The Catwalk #2");
  const joinC = copiesC.getByRole("button", { name: "Go to #1" });
  await expect(joinC).toBeEnabled();

  await a.getByRole("button", { name: "Walk the runway" }).click();
  const stripB = b.getByRole("group", { name: "Rate the fit" });
  await expect(stripB.getByText(/is walking/)).toBeVisible({ timeout: 60_000 });

  // Join and vote while the same real walk is open. Switching a room copy
  // keeps the rendered venue mounted and sends a new server join immediately.
  await Promise.all([
    joinC.click(),
    stripB.getByRole("button", { name: "Slay" }).click(),
  ]);
  await expect(copiesC).toContainText("You're in The Catwalk #1");
  await expect(stripB.getByText("Voted")).toBeVisible({ timeout: 30_000 });
  await c.getByRole("button", { name: "Close" }).click();
  await expect(c.getByRole("group", { name: "Rate the fit" })).toHaveCount(0);
  await expect(c.locator(".peer-tag .nametag")).toHaveCount(2, {
    timeout: 120_000,
  });

  const resultA = a.locator("[data-fit-score]");
  await expect(resultA).toBeVisible({ timeout: 60_000 });
  await expect(resultA).toContainText("1 Slay");
  await expect(resultA).toContainText("Fit ");

  // The late joiner is eligible for subsequent walks, once already present.
  await a.getByRole("button", { name: "Go again" }).click();
  await expect(
    c
      .getByRole("group", { name: "Rate the fit" })
      .getByRole("button", { name: "Slay" }),
  ).toBeVisible({ timeout: 60_000 });
});
