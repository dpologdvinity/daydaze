// Component tests for the first-night guide: the plan card, its arrival
// controls, switching and dismissing, and the one-time "what next" card with
// its online-only option.
import assert from "node:assert/strict";
import { after, afterEach, before, describe, test } from "node:test";
import { installDom } from "../../test-dom.ts";
import type { FirstNight as Night } from "../../../game/firstNight.ts";
import type { RoomId } from "../../../game/core/roomTypes.ts";
import type { Ladder } from "../../../game/progression/progression.ts";
import { NIGHT_PATHS } from "../../../game/firstNight.ts";
import { VENUE_PLACES } from "../../../game/city/places.ts";
import {
  walkInArrival,
  walkInVenueAt,
} from "../../../game/city/buildings/walkIns.ts";
import { DEFAULT_LOOK } from "../../../game/avatar/look.ts";
import { createApi } from "../../../net/client/api.ts";
import { OnlineSession } from "../../../net/client/OnlineSession.ts";
import { FakeSocket, FakeTimers } from "../../../net/client/fakes.ts";
import { WebSocketTransport } from "../../../net/client/WebSocketTransport.ts";
import { encodeServerMessage } from "../../../net/networkProtocol.ts";

type Rtl = typeof import("@testing-library/react");
type Mod = typeof import("./FirstNight.tsx");

describe("FirstNight", () => {
  let restoreDom: () => void;
  let rtl: Rtl;
  let mod: Mod;
  let h: typeof import("react").createElement;
  let here: typeof import("../../city/here.ts");
  let map: typeof import("../state/cityMapRequest.ts");

  before(async () => {
    restoreDom = installDom();
    h = (await import("react")).createElement;
    rtl = await import("@testing-library/react");
    mod = await import("./FirstNight.tsx");
    here = await import("../../city/here.ts");
    map = await import("../state/cityMapRequest.ts");
  });
  after(() => restoreDom());
  afterEach(() => {
    rtl.cleanup();
    here.setWalkInVenue(null);
    map.clearCityMapRequest();
    FakeSocket.instances = [];
  });

  /** Renders with recorders; `night` can be swapped with `rerender`. */
  function mount(
    night: Night | undefined,
    room: RoomId = "city",
    online = false,
  ) {
    const picks: (Ladder | null)[] = [];
    const go: string[] = [];
    const calls = { picks, go, friends: 0 };
    const props = (n: Night | undefined, at: RoomId, connected: boolean) => ({
      night: n,
      room: at,
      online: connected,
      onPick: (l: Ladder | null) => calls.picks.push(l),
      onGo: (p: { room: string }) => calls.go.push(p.room),
      onFriends: () => (calls.friends += 1),
    });
    const view = rtl.render(h(mod.FirstNight, props(night, room, online)));
    return {
      calls,
      view,
      rerender: (n: Night | undefined, at = room, connected = online) =>
        view.rerender(h(mod.FirstNight, props(n, at, connected))),
    };
  }

  const text = (v: { view: { container: HTMLElement } }) =>
    v.view.container.textContent ?? "";

  test("shows nothing without a chosen path, or after it is done", () => {
    assert.equal(text(mount(undefined)), "");
    assert.equal(text(mount({ path: null, done: false })), "");
    assert.equal(text(mount({ path: "fame", done: true })), "");
  });

  test("away from the venue it offers travel, and travel asks for that venue", () => {
    const m = mount({ path: "fame", done: false });
    assert.match(text(m), /Karaoke Loft/);
    rtl.fireEvent.click(
      rtl.within(m.view.container).getByText("Take me there"),
    );
    assert.deepEqual(m.calls.go, ["karaoke"]);
  });

  test("at the venue it names the button and controls instead", () => {
    const m = mount({ path: "fame", done: false }, "karaoke");
    assert.match(text(m), /Sing a song/);
    assert.match(text(m), /J, K or L/);
    assert.equal(
      rtl.within(m.view.container).queryByText("Take me there"),
      null,
    );
  });

  test("switching picks another ladder; closing dismisses with null", () => {
    const m = mount({ path: "fame", done: false });
    rtl.fireEvent.click(
      rtl.within(m.view.container).getByText("Street: Splat City"),
    );
    rtl.fireEvent.click(
      rtl.within(m.view.container).getByLabelText("Hide tonight's plan"),
    );
    assert.deepEqual(m.calls.picks, ["street", null]);
  });

  test("finishing during the session shows what next; online adds Meet people", () => {
    const m = mount({ path: "fame", done: false }, "karaoke", true);
    m.rerender({ path: "fame", done: true });
    const q = rtl.within(m.view.container);
    assert.match(text(m), /What next|night out/);
    rtl.fireEvent.click(q.getByText("Hustle: Belt Sushi Yard"));
    assert.deepEqual(m.calls.go, ["sushi-bar"]);
  });

  test("what next hides Meet people offline and never returns on reload", () => {
    const m = mount({ path: "street", done: false });
    m.rerender({ path: "street", done: true });
    assert.equal(rtl.within(m.view.container).queryByText("Meet people"), null);
    rtl.fireEvent.click(
      rtl.within(m.view.container).getByText("Keep exploring"),
    );
    assert.equal(text(m), "");
    // a save that is already done at mount shows nothing
    rtl.cleanup();
    assert.equal(text(mount({ path: "street", done: true })), "");
  });

  test("Meet people opens the friends list", () => {
    const m = mount({ path: "hustle", done: false }, "city", true);
    m.rerender({ path: "hustle", done: true });
    rtl.fireEvent.click(rtl.within(m.view.container).getByText("Meet people"));
    assert.equal(m.calls.friends, 1);
  });

  test("the city-map button issues the same request as the map board", () => {
    const plan = mount({ path: "street", done: false });
    const request = rtl.renderHook(() => map.useCityMapRequest());
    assert.equal(request.result.current, false);
    rtl.fireEvent.click(
      rtl.within(plan.view.container).getByRole("button", { name: "City map" }),
    );
    assert.equal(request.result.current, true);
    rtl.act(() => map.clearCityMapRequest());
    assert.equal(request.result.current, false);
    plan.rerender({ path: "street", done: false }, "karaoke");
    assert.equal(rtl.within(plan.view.container).queryByText("City map"), null);
    assert.ok(rtl.within(plan.view.container).getByText("Take me there"));
  });

  test("walking past the actual Karaoke Loft doorway shows controls until the player leaves", () => {
    const landing = VENUE_PLACES.find((place) => place.room === "karaoke");
    const arrival = walkInArrival("city", "karaoke");
    assert.ok(landing && arrival);
    const night = { path: "fame", done: false } as const;
    function VenueGuide() {
      return h(mod.FirstNight, {
        night,
        room: here.useVenue("city"),
        online: false,
        onPick: () => {},
        onGo: () => {},
        onFriends: () => {},
      });
    }
    const view = rtl.render(h(VenueGuide));
    const q = rtl.within(view.container);
    // The city renderer publishes this exact geometry-derived room as the player moves.
    const standAt = (position: readonly [number, number]) => {
      rtl.act(() => here.setWalkInVenue(walkInVenueAt(...position)));
    };
    standAt(landing.spawn.position);
    assert.ok(q.getByRole("button", { name: "Take me there" }));
    assert.equal(q.queryByText("Sing a song"), null);
    standAt(arrival.position);
    assert.ok(q.getByText("Sing a song"));
    assert.equal(q.queryByText("Take me there"), null);
    standAt(landing.spawn.position);
    assert.ok(q.getByText("Take me there"));
  });

  test("all three paths show their own real activity instructions, and an interruption reopens travel", () => {
    for (const path of NIGHT_PATHS) {
      const night = { path: path.ladder, done: false };
      const m = mount(night, path.room);
      const q = rtl.within(m.view.container);
      assert.ok(q.getByText(path.action));
      assert.match(text(m), new RegExp(path.title));
      m.rerender(night, "city");
      assert.ok(q.getByText("Take me there"));
      m.rerender({ path: null, done: false }, "city");
      assert.equal(text(m), "");
      m.view.unmount();
    }
  });

  test("closing What next keeps it hidden even when the player travels or reconnects", () => {
    const done = { path: "hustle", done: true } as const;
    const m = mount({ path: "hustle", done: false }, "sushi-bar");
    m.rerender(done);
    const q = rtl.within(m.view.container);
    assert.ok(q.getByRole("region", { name: "What next" }));
    assert.equal(q.queryByText("Hustle: Belt Sushi Yard"), null);
    rtl.fireEvent.click(q.getByLabelText("Close what next"));
    assert.equal(text(m), "");
    m.rerender(done, "city", true);
    assert.equal(text(m), "");
  });

  test("Meet people follows a real session's connection, including loss of connection", async () => {
    const { useOnlineConnection } =
      await import("../../net/useOnlineConnection.ts");
    const timers = new FakeTimers();
    const createSession = (reachable: boolean) =>
      new OnlineSession({
        api: createApi({
          fetch: async (url) => {
            if (!reachable) throw new TypeError("offline");
            if (url === "/api/me")
              return Response.json({
                id: "guest",
                name: "Guest",
                isGuest: true,
                isAdmin: false,
              });
            return Response.json({
              copies: [{ copy: 1, count: 0, full: false }],
              pick: 1,
            });
          },
        }),
        wsBaseUrl: "ws://game",
        openTransport: (url) =>
          new WebSocketTransport({
            url,
            WebSocket: FakeSocket,
            schedule: timers.schedule,
            random: () => 0.5,
          }),
        now: () => timers.now,
        schedule: timers.schedule,
      });
    const session = createSession(true);
    const unavailable = createSession(false);
    const picked = { path: "fame", done: false } as const;
    let friends = 0;
    function ConnectedGuide({
      night,
      net,
    }: {
      night: Night;
      net: OnlineSession | null;
    }) {
      return h(mod.FirstNight, {
        night,
        room: "karaoke",
        online: useOnlineConnection(net),
        onPick: () => {},
        onGo: () => {},
        onFriends: () => {
          friends += 1;
        },
      });
    }
    const view = rtl.render(h(ConnectedGuide, { night: picked, net: null }));
    const q = rtl.within(view.container);
    const done = { ...picked, done: true };
    view.rerender(h(ConnectedGuide, { night: done, net: null }));
    assert.equal(q.queryByText("Meet people"), null);
    view.rerender(h(ConnectedGuide, { night: done, net: unavailable }));
    await rtl.act(async () => {
      await unavailable.start();
    });
    assert.equal(unavailable.status(), "offline");
    assert.equal(q.queryByText("Meet people"), null);
    view.rerender(h(ConnectedGuide, { night: done, net: session }));
    await rtl.act(async () => {
      await session.start();
    });
    assert.equal(session.status(), "ready");
    assert.equal(q.queryByText("Meet people"), null);
    const join = session.joinRoom("karaoke", DEFAULT_LOOK);
    await rtl.act(async () => {
      await new Promise((resolve) => setImmediate(resolve));
    });
    assert.equal(session.status(), "connecting");
    assert.equal(q.queryByText("Meet people"), null);
    const socket = FakeSocket.latest();
    await rtl.act(async () => {
      socket.open();
      socket.receive(
        encodeServerMessage({
          type: "snapshot",
          roomId: "karaoke",
          entities: [],
        }),
      );
      assert.deepEqual(await join, { ok: true, copy: 1 });
    });
    assert.ok(q.getByText("Meet people"));
    rtl.act(() => socket.drop(1006));
    assert.equal(session.status(), "reconnecting");
    assert.equal(q.queryByText("Meet people"), null);
    assert.equal(friends, 0);
    rtl.act(() => timers.advance(1000));
    const next = FakeSocket.latest();
    assert.notEqual(next, socket);
    rtl.act(() => {
      next.open();
      next.receive(
        encodeServerMessage({
          type: "snapshot",
          roomId: "karaoke",
          entities: [],
        }),
      );
    });
    rtl.fireEvent.click(q.getByText("Meet people"));
    assert.equal(friends, 1);
    rtl.act(() => session.leaveRoom());
    assert.equal(q.queryByText("Meet people"), null);
  });
});
