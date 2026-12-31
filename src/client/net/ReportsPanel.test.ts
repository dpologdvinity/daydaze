// Component tests for ReportsPanel: failed fetch error + retry and reactive
// admin visibility (runs online in a child process via online.harness.test.ts).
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
  const { onlineSession } = await import("./session.ts");
  const { account } = await import("./account.ts");
  const session = onlineSession();
  assert.ok(session);

  describe("ReportsPanel", () => {
    let restoreDom: () => void;
    let render: typeof import("@testing-library/react").render;
    let screen: typeof import("@testing-library/react").screen;
    let fireEvent: typeof import("@testing-library/react").fireEvent;
    let act: typeof import("@testing-library/react").act;
    let cleanup: typeof import("@testing-library/react").cleanup;
    let ReportsPanel: typeof import("./ReportsPanel.tsx").ReportsPanel;

    before(async () => {
      // A computed URL has no .d.ts to resolve, unlike a literal specifier.
      await import(
        new URL("../../../scripts/register-tsx.mjs", import.meta.url).href
      );
      restoreDom = installDom();
      const rtl = await import("@testing-library/react");
      render = rtl.render;
      screen = rtl.screen;
      fireEvent = rtl.fireEvent;
      act = rtl.act;
      cleanup = rtl.cleanup;
      ({ ReportsPanel } = await import("./ReportsPanel.tsx"));
    });

    after(() => {
      cleanup();
      restoreDom();
    });

    test("shows an error and retries when reports() returns null", async () => {
      let calls = 0;
      Object.assign(session, {
        identity: () => ({
          id: "a1",
          name: "Admin",
          isGuest: false,
          isAdmin: true,
        }),
        reports: async () => {
          calls++;
          return calls === 1 ? null : [];
        },
      });
      account.set({
        me: { id: "a1", name: "Admin", isGuest: false, isAdmin: true },
      });

      render(createElement(ReportsPanel));
      const retry = await screen.findByRole("button", { name: "Retry" });
      assert.ok(screen.getByRole("alert"));
      assert.equal(calls, 1);

      fireEvent.click(retry);
      await screen.findByText("No reports.");
      assert.equal(calls, 2);
      cleanup();
    });

    test("reacts when admin identity changes without remounting", async () => {
      Object.assign(session, {
        identity: () => ({
          id: "g1",
          name: "Guest",
          isGuest: true,
          isAdmin: false,
        }),
        reports: async () => [],
      });
      account.set({
        me: { id: "g1", name: "Guest", isGuest: true, isAdmin: false },
      });

      const view = render(createElement(ReportsPanel));
      assert.equal(view.container.innerHTML, "");

      await act(async () => {
        account.set({
          me: { id: "a1", name: "Admin", isGuest: false, isAdmin: true },
        });
      });
      await screen.findByText("No reports.");

      await act(async () => {
        account.set({
          me: { id: "g1", name: "Guest", isGuest: true, isAdmin: false },
        });
      });
      assert.equal(view.container.innerHTML, "");
      cleanup();
    });

    test("shows an error when reports() rejects, and ignores a late reply after unmount", async () => {
      Object.assign(session, {
        reports: () => Promise.reject(new Error("offline")),
      });
      account.set({
        me: { id: "a1", name: "Admin", isGuest: false, isAdmin: true },
      });
      render(createElement(ReportsPanel));
      await screen.findByRole("alert");
      cleanup();

      let resolveLate!: (rows: null) => void;
      Object.assign(session, {
        reports: () =>
          new Promise<null>((r) => {
            resolveLate = r;
          }),
      });
      const view = render(createElement(ReportsPanel));
      view.unmount();
      // The stale null reply must not touch state after unmount.
      await act(async () => {
        resolveLate(null);
      });
      cleanup();
    });

    test("falls back to the session identity when no account is loaded", async () => {
      Object.assign(session, {
        identity: () => ({
          id: "a9",
          name: "Admin",
          isGuest: false,
          isAdmin: true,
        }),
        reports: async () => [],
      });
      account.set({ me: null });
      render(createElement(ReportsPanel));
      await screen.findByText("No reports.");
      cleanup();
    });

    test("clears and refetches when switching between two admin accounts", async () => {
      let resolveFirst!: (rows: []) => void;
      let calls = 0;
      Object.assign(session, {
        reports: () => {
          calls++;
          if (calls === 1)
            return new Promise<[]>((r) => {
              resolveFirst = r;
            });
          return Promise.resolve([]);
        },
      });
      account.set({
        me: { id: "a1", name: "Admin 1", isGuest: false, isAdmin: true },
      });

      render(createElement(ReportsPanel));
      assert.ok(screen.getByText("Loading reports…"));

      await act(async () => {
        account.set({
          me: { id: "a2", name: "Admin 2", isGuest: false, isAdmin: true },
        });
      });
      await screen.findByText("No reports.");
      assert.equal(calls, 2);

      // Resolving the first admin's stale request must not error or throw.
      await act(async () => {
        resolveFirst([]);
      });
      assert.ok(screen.getByText("No reports."));
      cleanup();
    });
  });
}
