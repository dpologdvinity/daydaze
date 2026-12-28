// Component test for InjuryHud: clicking Treatment hides the button right away
// even when the 1-second clock interval has not ticked yet.
import assert from "node:assert/strict";
import { after, afterEach, before, describe, test } from "node:test";
import {
  TREATMENT_COST,
  TREATMENT_MS,
  treatInjury,
  type Injury,
} from "../../../game/social/injury.ts";
import { installDom } from "../../test-dom.ts";

type Rtl = typeof import("@testing-library/react");
type HudModule = typeof import("./InjuryHud.tsx");

// A suite, not top-level hooks: with test isolation off, root hooks wrap every
// file in the run and would leave the DOM globals set for the other tests.
describe("InjuryHud", () => {
  let restoreDom: () => void;
  let rtl: Rtl;
  let hud: HudModule;
  let h: typeof import("react").createElement;
  let useState: typeof import("react").useState;

  before(async () => {
    restoreDom = installDom();
    const react = await import("react");
    h = react.createElement;
    useState = react.useState;
    rtl = await import("@testing-library/react");
    hud = await import("./InjuryHud.tsx");
  });
  after(() => restoreDom());
  afterEach(() => rtl.cleanup());

  test("hides the Treatment button immediately after clicking it", () => {
    const realNow = Date.now;
    let clock = 1_000_000;
    Date.now = () => clock;
    try {
      function Harness() {
        const [injury, setInjury] = useState<Injury>({
          endsAt: clock + 180_000,
        });
        const [coins, setCoins] = useState(100);
        return h(hud.InjuryHud, {
          injury,
          hospital: true,
          coins,
          onTreat: () => {
            const treatedAt = Date.now();
            const result = treatInjury(injury, treatedAt, coins);
            if (result) {
              setInjury(result.injury);
              setCoins(result.coins);
            }
          },
        });
      }

      // Query the render container, not `rtl.screen`: under
      // `--test-isolation=none`, `screen` stays bound to the first test file's
      // jsdom document.body.
      const view = rtl.render(h(Harness));
      const button = view.getByRole("button", {
        name: `Treatment (${TREATMENT_COST} coins)`,
      });
      // Advance wall time without ticking the 1-second interval, mimicking a
      // player clicking Treatment between ticks (or under a paused clock).
      clock += 500;
      rtl.fireEvent.click(button);

      assert.equal(view.queryByRole("button", { name: /Treatment/ }), null);
      assert.match(
        view.getByRole("timer").textContent ?? "",
        new RegExp(`Recovering: ${TREATMENT_MS / 1000} seconds remaining`),
      );
    } finally {
      Date.now = realNow;
    }
  });
});
