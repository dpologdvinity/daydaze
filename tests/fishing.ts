// One cast of a fishing trip (rooms/water/marina/FishingPanel.tsx), driven until its
// catch lands. The session moves on a frame (rooms/water/marina/session.ts's tick),
// and on the software renderer a frame can take seconds, so "Strike!" (a few
// seconds of waiting plus the 0.8 s bite) and the 2.4 s call that names the
// catch can come and go between two of Playwright's looks. The catch count
// stays until the next cast, so tests wait on that instead.

import { expect, type Locator } from "@playwright/test";

/** Casts the trip's first line and waits for its catch: strikes whenever the
 * button offers it (mostly too soon, so the fish is spooked), and presses Cast
 * again if a press made during a long frame was dropped. */
export async function castOnce(panel: Locator, timeout = 180_000) {
  // "1/5" while the first cast is out, "2/5" once its catch has landed
  const count = panel.getByLabel("Catch");
  // the main button between presses reads "…" and is matched by neither
  const main = panel.getByRole("button", { name: /^(Cast|Strike!)$/ });
  await expect(async () => {
    if ((await count.textContent())?.includes("2/5")) return;
    // a click first waits for two animation frames that agree on the
    // button's box, and in the forest a frame can take well over a second;
    // a click that still loses a race with the next frame throws, and toPass
    // simply looks again (a press on a stale label is dropped by the panel)
    if (await main.isVisible()) await main.click({ timeout: 15_000 });
    throw new Error(
      `the first cast's catch hasn't landed: ${await count.textContent()}`,
    );
  }).toPass({ timeout, intervals: [300] });
}
