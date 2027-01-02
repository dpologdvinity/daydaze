// Online discovery component tests use the real session singleton in the
// isolated online harness, substituting only directory replies and copy joins.
import assert from "node:assert/strict";
import { after, afterEach, before, describe, test } from "node:test";
import type { RoomId, Spawn } from "../../../game/rooms.ts";
import type { ApiResult, HotspotsListing } from "../../../net/client/api.ts";
import { walkInArrival } from "../../../game/city/buildings/walkIns.ts";
import {
  IN_ONLINE_CHILD,
  pretendOnline,
  runOnlineChild,
} from "../../net/online.harness.test.ts";
import { installDom } from "../../test-dom.ts";

runOnlineChild(import.meta.url);

if (IN_ONLINE_CHILD) {
  pretendOnline();
  const { onlineSession, takeJoinCopy } = await import("../../net/session.ts");
  const session = onlineSession();
  assert.ok(session);

  describe("online Happening now", () => {
    let restore: () => void;
    let rtl: typeof import("@testing-library/react");
    let h: typeof import("react").createElement;
    let panel: typeof import("./HappeningNowPanel.tsx");
    let store: typeof import("../state/happeningNow.ts");

    before(async () => {
      restore = installDom();
      h = (await import("react")).createElement;
      rtl = await import("@testing-library/react");
      panel = await import("./HappeningNowPanel.tsx");
      store = await import("../state/happeningNow.ts");
    });
    after(() => restore());
    afterEach(() => {
      rtl.cleanup();
      store.closeHappeningNow();
      takeJoinCopy("city");
    });

    function listing(count = 2): HotspotsListing {
      return {
        updatedAt: Date.now(),
        total: count + 60,
        venues: [
          { roomId: "karaoke", hostRoom: "city", count, copy: 2, full: false },
          {
            roomId: "bowling",
            hostRoom: "bowling",
            count: 60,
            copy: 1,
            full: true,
          },
        ],
      };
    }
    function mount(room: RoomId = "plaza") {
      const trips: { room: RoomId; spawn?: Spawn }[] = [];
      const props = (currentRoom: RoomId) => ({
        currentRoom,
        onGo: (target: RoomId, spawn?: Spawn) =>
          trips.push({ room: target, ...(spawn && { spawn }) }),
        onPlayGame: () => {},
      });
      store.openHappeningNow();
      const view = rtl.render(h(panel.HappeningNowPanel, props(room)));
      return {
        view,
        trips,
        q: rtl.within(view.container),
        rerender: (room: RoomId) =>
          view.rerender(h(panel.HappeningNowPanel, props(room))),
      };
    }

    test("loading, error, retry, full copy and real walk-in travel", async (t) => {
      let finish: (result: ApiResult<HotspotsListing>) => void = () => {
        throw new Error("No pending reply");
      };
      let calls = 0;
      t.mock.method(
        session,
        "hotspots",
        (): Promise<ApiResult<HotspotsListing>> => {
          calls++;
          if (calls === 1)
            return new Promise((resolve) => {
              finish = resolve;
            });
          return Promise.resolve({ ok: true, value: listing() });
        },
      );
      t.mock.method(session, "room", () => null);
      const m = mount();
      assert.match(m.q.getByRole("status").textContent ?? "", /Checking/);
      await rtl.act(async () => {
        finish({ ok: false, status: 0, error: "network" });
      });
      assert.match(m.q.getByRole("status").textContent ?? "", /unavailable/);
      // The mock resolves immediately. Flush the click and its async state
      // update together so a busy test host cannot run the query before React.
      await rtl.act(async () => {
        rtl.fireEvent.click(m.q.getByRole("button", { name: "Refresh" }));
      });
      assert.ok(m.q.getByText("Karaoke Loft"));
      assert.match(
        m.q.getByRole("status").textContent ?? "",
        /Live public counts/,
      );
      const rows = rtl
        .within(m.q.getByRole("region", { name: "Active public venues" }))
        .getAllByRole("listitem");
      const full = rows.find((row) => row.textContent?.includes("Glow Bowl"));
      assert.ok(full);
      assert.equal(
        rtl
          .within(full)
          .getByRole("button", { name: "Go" })
          .hasAttribute("disabled"),
        true,
      );
      const karaoke = rows.find((row) =>
        row.textContent?.includes("Karaoke Loft"),
      );
      assert.ok(karaoke);
      rtl.fireEvent.click(
        rtl.within(karaoke).getByRole("button", { name: "Go" }),
      );
      assert.deepEqual(m.trips, [
        { room: "city", spawn: walkInArrival("city", "karaoke") },
      ]);
      assert.equal(takeJoinCopy("city"), 2);
      assert.equal(store.happeningNow.get().open, false);
    });

    test("same city copy is switched before arrival; a failed switch never travels", async (t) => {
      t.mock.method(
        session,
        "hotspots",
        async (): Promise<ApiResult<HotspotsListing>> => ({
          ok: true,
          value: listing(),
        }),
      );
      t.mock.method(session, "room", () => ({
        roomId: "city" as const,
        copy: 1,
        copies: [],
      }));
      let allowed = false;
      const switchCopy = t.mock.method(
        session,
        "switchCopy",
        async (copy: number) =>
          allowed
            ? { ok: true as const, copy }
            : { ok: false as const, reason: "offline" as const },
      );
      const m = mount("city");
      let karaoke = await m.q.findByText("Karaoke Loft");
      const go = () =>
        rtl
          .within(karaoke.closest("li") ?? karaoke)
          .getByRole("button", { name: "Go" });
      await rtl.act(async () => {
        rtl.fireEvent.click(go());
      });
      assert.deepEqual(m.trips, []);
      assert.equal(switchCopy.mock.callCount(), 1);
      allowed = true;
      rtl.act(() => store.openHappeningNow());
      karaoke = await m.q.findByText("Karaoke Loft");
      await rtl.act(async () => {
        rtl.fireEvent.click(go());
      });
      assert.deepEqual(m.trips, [
        { room: "city", spawn: walkInArrival("city", "karaoke") },
      ]);
      assert.equal(switchCopy.mock.calls[1]?.arguments[0], 2);
    });

    test("room change refreshes and an older reply cannot overwrite the current snapshot", async (t) => {
      let finish: (result: ApiResult<HotspotsListing>) => void = () => {
        throw new Error("No pending reply");
      };
      let calls = 0;
      t.mock.method(
        session,
        "hotspots",
        (): Promise<ApiResult<HotspotsListing>> => {
          calls++;
          if (calls === 1)
            return new Promise((resolve) => {
              finish = resolve;
            });
          return Promise.resolve({ ok: true, value: listing(7) });
        },
      );
      const m = mount();
      m.rerender("city");
      await m.q.findByText(/7 here/);
      await rtl.act(async () => {
        finish({ ok: true, value: listing(2) });
      });
      assert.ok(m.q.getByText(/7 here/));
      assert.equal(m.q.queryByText(/2 here/), null);
      assert.equal(calls, 2);
    });

    test("failed refresh marks cached counts stale, then an empty response removes the list", async (t) => {
      let calls = 0;
      t.mock.method(
        session,
        "hotspots",
        async (): Promise<ApiResult<HotspotsListing>> => {
          calls++;
          if (calls === 1) return { ok: true, value: listing() };
          if (calls === 2)
            return { ok: false, status: 503, error: "unavailable" };
          return {
            ok: true,
            value: { updatedAt: Date.now(), total: 0, venues: [] },
          };
        },
      );
      const m = mount();
      await m.q.findByText("Karaoke Loft");
      rtl.fireEvent.click(m.q.getByRole("button", { name: "Refresh" }));
      await m.q.findByText(/may be out of date/);
      assert.ok(m.q.getByText("Karaoke Loft"));
      rtl.fireEvent.click(m.q.getByRole("button", { name: "Refresh" }));
      await m.q.findByText(/no occupied public venues/);
      assert.equal(
        m.q.queryByRole("region", { name: "Active public venues" }),
        null,
      );
    });
    test("polling and real session status transitions refresh only while open", async (t) => {
      let poll: () => void = () => {
        throw new Error("No poll registered");
      };
      let calls = 0;
      const clear = t.mock.method(
        window,
        "clearInterval",
        (_id?: number) => {},
      );
      t.mock.method(window, "setInterval", (handler: TimerHandler) => {
        if (typeof handler !== "function")
          throw new Error("Expected a timer callback");
        poll = () => {
          Reflect.apply(handler, undefined, []);
        };
        return 7;
      });
      t.mock.method(
        session,
        "hotspots",
        async (): Promise<ApiResult<HotspotsListing>> => ({
          ok: true,
          value: listing(++calls),
        }),
      );
      t.mock.method(globalThis, "fetch", async () =>
        Response.json({
          id: "guest",
          name: "Guest",
          isGuest: true,
          isAdmin: false,
        }),
      );
      const m = mount();
      await m.q.findByText(/1 here/);
      await rtl.act(async () => {
        poll();
      });
      assert.ok(m.q.getByText(/2 here/));
      await rtl.act(async () => {
        await session.start();
      });
      assert.ok(m.q.getByText(/3 here/));
      rtl.fireEvent.click(
        m.q.getByRole("button", { name: "Close Happening now" }),
      );
      assert.equal(clear.mock.calls[0]?.arguments[0], 7);
      assert.equal(calls, 3);
    });

    test("switching copies of the same standalone room stays in that room", async (t) => {
      t.mock.method(session, "room", () => ({
        roomId: "plaza" as const,
        copy: 1,
        copies: [],
      }));
      t.mock.method(
        session,
        "hotspots",
        async (): Promise<ApiResult<HotspotsListing>> => ({
          ok: true,
          value: {
            updatedAt: Date.now(),
            total: 3,
            venues: [
              {
                roomId: "plaza",
                hostRoom: "plaza",
                count: 3,
                copy: 2,
                full: false,
              },
            ],
          },
        }),
      );
      const switched = t.mock.method(
        session,
        "switchCopy",
        async (copy: number) => ({ ok: true as const, copy }),
      );
      const m = mount("plaza");
      await m.q.findByText(/3 here/);
      await rtl.act(async () => {
        rtl.fireEvent.click(m.q.getByRole("button", { name: "Go" }));
      });
      assert.equal(switched.mock.calls[0]?.arguments[0], 2);
      assert.deepEqual(m.trips, []);
      assert.equal(store.happeningNow.get().open, false);
    });
    test("a session with no joined copy uses normal travel even from the same venue", async (t) => {
      t.mock.method(session, "room", () => null);
      t.mock.method(
        session,
        "hotspots",
        async (): Promise<ApiResult<HotspotsListing>> => ({
          ok: true,
          value: {
            updatedAt: Date.now(),
            total: 3,
            venues: [
              {
                roomId: "plaza",
                hostRoom: "plaza",
                count: 3,
                copy: 2,
                full: false,
              },
            ],
          },
        }),
      );
      const switched = t.mock.method(
        session,
        "switchCopy",
        async (copy: number) => ({ ok: true as const, copy }),
      );
      const m = mount("plaza");
      await m.q.findByText(/3 here/);
      rtl.fireEvent.click(m.q.getByRole("button", { name: "Go" }));
      assert.equal(switched.mock.callCount(), 0);
      assert.deepEqual(m.trips, [{ room: "plaza" }]);
      assert.equal(takeJoinCopy("plaza"), 2);
    });
  });
}
