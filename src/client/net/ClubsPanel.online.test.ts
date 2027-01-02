// The Friends panel club entry follows account switches and admin access.
import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";
import { createElement } from "react";
import { installDom } from "../test-dom.ts";
import {
  IN_ONLINE_CHILD,
  pretendOnline,
  runOnlineChild,
} from "./online.harness.test.ts";

runOnlineChild(import.meta.url);
if (IN_ONLINE_CHILD) {
  pretendOnline();
  const { account } = await import("./account.ts");
  const { onlineSession } = await import("./session.ts");
  const session = onlineSession();
  assert.ok(session);
  describe("Account club entry", () => {
    let restore: () => void;
    let rtl: typeof import("@testing-library/react");
    let ClubsPanel: typeof import("./ClubsPanel.tsx").ClubsPanel;
    before(async () => {
      await import(
        new URL("../../../scripts/register-tsx.mjs", import.meta.url).href
      );
      restore = installDom();
      rtl = await import("@testing-library/react");
      ({ ClubsPanel } = await import("./ClubsPanel.tsx"));
    });
    after(() => {
      rtl.cleanup();
      restore();
    });
    test("guests and busy accounts cannot access clubs; switching accounts clears open directory", async () => {
      Object.assign(session, {
        clubs: async () => ({ ok: true, value: { clubs: [] } }),
        clubReports: async () => ({ ok: true, value: [] }),
      });
      account.set({ me: null, busy: false });
      const view = rtl.render(createElement(ClubsPanel));
      assert.ok(view.getByText("Sign in to create or join interest clubs."));
      const guest = {
        id: "guest",
        name: "Mango",
        isGuest: true,
        isAdmin: false,
      };
      await rtl.act(async () => account.set({ me: guest }));
      assert.ok(view.getByText("Sign in to create or join interest clubs."));
      const player = {
        id: "owner",
        name: "Mango",
        isGuest: false,
        isAdmin: false,
      };
      await rtl.act(async () => account.set({ me: player, busy: true }));
      assert.ok(view.getByText("Sign in to create or join interest clubs."));
      await rtl.act(async () => account.set({ busy: false }));
      rtl.fireEvent.click(
        view.getByRole("button", { name: "Open club directory" }),
      );
      await view.findByText("No clubs listed yet.");
      await rtl.act(async () =>
        account.set({ me: { ...player, id: "admin", isAdmin: true } }),
      );
      assert.ok(view.getByRole("button", { name: "Open club directory" }));
      assert.equal(view.queryByText("No clubs listed yet."), null);
      rtl.fireEvent.click(
        view.getByRole("button", { name: "Load club reports" }),
      );
      await view.findByText("No club reports.");
    });
  });
}
