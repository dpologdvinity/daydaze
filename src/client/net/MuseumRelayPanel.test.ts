// Real React lobby surfaces backed by a controlled authoritative session.
// No client scores or simulated wins; only the fixture sends result snapshots.
import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";
import { installDom } from "../test-dom.ts";
import type {
  ActivityCommand,
  ActivitySnapshot,
  ActivityState,
} from "../../net/activityProtocol.ts";
import type { SessionStatus } from "../../net/client/OnlineSession.ts";
import type { RoomId } from "../../game/core/roomTypes.ts";
import { WALK_INS, cityPoint } from "../../game/city/buildings/walkIns.ts";
import type { RelayConnection, RelayEvents } from "./MuseumRelayPanel.tsx";
import {
  openMuseumRelay,
  closeMuseumRelay,
  relayScene,
} from "./museumRelay.ts";
import { peerCard } from "./peerCard.ts";

class Connection implements RelayConnection {
  current: ActivityState | null = null;
  connected: SessionStatus = "open";
  copy: { roomId: RoomId; copy: number } | null = { roomId: "city", copy: 1 };
  accepted = true;
  sent: ActivityCommand[] = [];
  remotePlayers: RelayConnection["remotePlayers"];
  private events: {
    [K in keyof RelayEvents]: Set<(value: RelayEvents[K]) => void>;
  } = { activity: new Set(), status: new Set(), snapshot: new Set() };
  constructor() {
    const museum = WALK_INS.find((w) => w.venue === "museum");
    assert.ok(museum);
    const [x, z] = cityPoint(museum.floor, [0, 0]);
    this.remotePlayers = new Map([
      ["g_peer", { id: "g_peer", name: "Sam", next: { x, z } }],
      [
        "g_outside",
        { id: "g_outside", name: "Elsewhere", next: { x: 0, z: 0 } },
      ],
    ]);
  }
  status() {
    return this.connected;
  }
  room() {
    return this.copy;
  }
  identity() {
    return { id: "g_self" };
  }
  activity() {
    return this.current;
  }
  sendActivity(c: ActivityCommand) {
    this.sent.push(c);
    return this.accepted;
  }
  on<K extends keyof RelayEvents>(
    event: K,
    listener: (value: RelayEvents[K]) => void,
  ) {
    const set = this.events[event];
    set.add(listener);
    return () => {
      set.delete(listener);
    };
  }
  publish(s: ActivityState) {
    this.current = s.session || s.invite ? s : null;
    for (const listener of this.events.activity) listener(s);
  }
  change(status: SessionStatus) {
    this.connected = status;
    for (const listener of this.events.status) listener(status);
  }
  snapshot() {
    for (const listener of this.events.snapshot)
      listener({ roomId: "city", copy: 1 });
  }
}
const ref = { epoch: "epoch", id: 1, round: 1 };
function lobby(): ActivitySnapshot {
  return {
    id: 1,
    round: 1,
    mode: "museum-relay",
    host: "g_self",
    phase: "lobby",
    deadline: Date.now() + 120_000,
    members: [{ id: "g_self", role: null, ready: false, completed: false }],
    result: null,
  };
}
const state = (session: ActivitySnapshot | null): ActivityState => ({
  epoch: "epoch",
  session,
  invite: null,
});
const pair = () => ({
  ...lobby(),
  members: [
    { id: "g_self", role: "west-gallery", ready: true, completed: false },
    { id: "g_peer", role: "east-gallery", ready: true, completed: false },
  ],
});

describe("Museum Relay lobby", () => {
  let restore: () => void,
    rtl: typeof import("@testing-library/react"),
    h: typeof import("react").createElement,
    Panel: typeof import("./MuseumRelayPanel.tsx").MuseumRelayPanel;
  before(async () => {
    restore = installDom();
    rtl = await import("@testing-library/react");
    h = (await import("react")).createElement;
    ({ MuseumRelayPanel: Panel } = await import("./MuseumRelayPanel.tsx"));
  });
  after(() => restore());
  function mount(c: Connection, venue: RoomId = "museum") {
    const oldMutes = peerCard.get().mutes;
    peerCard.set({ mutes: [] });
    closeMuseumRelay();
    const rendered = rtl.render(h(Panel, { session: c, venue }));
    return {
      q: rtl.within(rendered.container),
      rerender: (venue: RoomId) =>
        rendered.rerender(h(Panel, { session: c, venue })),
      dispose: () => {
        rendered.unmount();
        closeMuseumRelay();
        peerCard.set({ mutes: oldMutes });
        relayScene.set({ role: null, completed: false, walk: null });
      },
    };
  }
  const publish = async (c: Connection, s: ActivityState) =>
    rtl.act(async () => c.publish(s));
  test("host opens, invites a visible museum peer, picks a role, readies and starts; the result and rematch use only server state", async (t) => {
    const c = new Connection();
    const m = mount(c);
    t.after(m.dispose);
    assert.equal(m.q.queryByRole("dialog"), null);
    await rtl.act(async () => openMuseumRelay("g_peer"));
    const button = (name: string) =>
      m.q.getByRole("button", { name, exact: true });
    rtl.fireEvent.click(button("Open lobby"));
    assert.deepEqual(c.sent.at(-1), { action: "open", mode: "museum-relay" });
    await publish(c, state(lobby()));
    assert.equal(m.q.queryByRole("button", { name: "Invite Elsewhere" }), null);
    rtl.fireEvent.click(button("Invite Sam"));
    assert.deepEqual(c.sent.at(-1), { ...ref, action: "invite", to: "g_peer" });
    await publish(c, state(lobby()));
    assert.match(
      m.q.getByText(/Invite request sent/).textContent ?? "",
      /request sent/,
    );
    rtl.fireEvent.click(button("West gallery"));
    assert.deepEqual(c.sent.at(-1), {
      ...ref,
      action: "role",
      role: "west-gallery",
    });
    const solo = {
      ...lobby(),
      members: [{ ...lobby().members[0], role: "west-gallery" }],
    };
    await publish(c, state(solo));
    rtl.fireEvent.click(button("Ready"));
    assert.deepEqual(c.sent.at(-1), { ...ref, action: "ready", ready: true });
    await publish(c, state(pair()));
    rtl.fireEvent.click(button("Start round"));
    assert.deepEqual(c.sent.at(-1), { ...ref, action: "start" });
    const running = { ...pair(), phase: "running" as const };
    await publish(c, state(running));
    assert.equal(relayScene.get().role, "west-gallery");
    let walked = 0;
    await rtl.act(async () =>
      relayScene.set({
        walk: () => {
          walked++;
        },
      }),
    );
    rtl.fireEvent.click(button("Walk to checkpoint"));
    assert.equal(walked, 1);
    assert.deepEqual(c.sent.at(-1), { ...ref, action: "start" });
    const complete = {
      ...running,
      members: running.members.map((m) => ({ ...m, completed: true })),
    };
    await publish(c, state(complete));
    assert.ok(m.q.getByText(/Checkpoint reached. Wait/));
    assert.ok(relayScene.get().completed);
    await publish(
      c,
      state({ ...complete, phase: "finished", result: "completed" }),
    );
    assert.ok(m.q.getByText("Relay completed! Both checkpoints reached."));
    assert.equal(relayScene.get().role, null);
    rtl.fireEvent.click(button("Rematch"));
    assert.deepEqual(c.sent.at(-1), { ...ref, action: "rematch" });
    await publish(
      c,
      state({
        ...pair(),
        round: 2,
        members: pair().members.map((m) => ({ ...m, ready: false })),
      }),
    );
    assert.ok(button("Start round").hasAttribute("disabled"));
    rtl.fireEvent.click(button("Leave relay"));
    assert.deepEqual(c.sent.at(-1), { ...ref, round: 2, action: "cancel" });
    await publish(c, state(null));
    assert.ok(m.q.getByText(/relay or invitation ended/));
    rtl.fireEvent.click(button("Close Museum Relay"));
    assert.equal(m.q.queryByRole("dialog"), null);
  });
  test("incoming invite consent, mute, timeout, failure, and disconnect reset the lobby", async (t) => {
    const c = new Connection(),
      m = mount(c);
    t.after(m.dispose);
    const invite: ActivityState = {
      epoch: "epoch",
      session: null,
      invite: {
        id: 1,
        round: 1,
        mode: "museum-relay",
        from: "g_peer",
        expires: Date.now() + 30_000,
      },
    };
    await publish(c, invite);
    assert.ok(m.q.getByText(/Sam/));
    rtl.fireEvent.click(
      m.q.getByRole("button", { name: "Decline", exact: true }),
    );
    assert.deepEqual(c.sent.at(-1), { ...ref, action: "decline" });
    await publish(c, state(null));
    await publish(c, invite);
    rtl.fireEvent.click(m.q.getByRole("button", { name: "Accept invite" }));
    assert.deepEqual(c.sent.at(-1), { ...ref, action: "join" });
    await publish(c, state({ ...pair(), host: "g_peer", phase: "running" }));
    await publish(
      c,
      state({
        ...pair(),
        host: "g_peer",
        phase: "finished",
        result: "timed-out",
      }),
    );
    assert.ok(m.q.getByText(/Time expired/));
    assert.equal(m.q.queryByRole("button", { name: "Rematch" }), null);
    await rtl.act(async () => c.change("reconnecting"));
    assert.ok(m.q.getByText(/Connect online/));
    assert.equal(relayScene.get().role, null);
    await rtl.act(async () => c.change("open"));
    c.accepted = false;
    rtl.fireEvent.click(m.q.getByRole("button", { name: "Open lobby" }));
    assert.ok(m.q.getByText(/Connection unavailable/));
    c.accepted = true;
    assert.ok(invite.invite);
    await publish(c, {
      ...invite,
      invite: { ...invite.invite, expires: Date.now() - 1000 },
    });
    assert.ok(
      m.q
        .getByRole("button", { name: "Accept invite" })
        .hasAttribute("disabled"),
    );
    await rtl.act(async () => peerCard.set({ mutes: ["g_peer"] }));
    assert.deepEqual(c.sent.at(-1), { ...ref, action: "decline" });
    await publish(c, invite);
    assert.deepEqual(c.sent.at(-1), { ...ref, action: "decline" });
    await rtl.act(async () => m.rerender("city"));
    assert.equal(m.q.queryByRole("dialog"), null);
  });
  test("a late-mounted lobby can recover an unanswered command and close by keyboard", async (t) => {
    const c = new Connection();
    c.current = state(lobby());
    const m = mount(c);
    t.after(m.dispose);
    const button = (name: string) =>
      m.q.getByRole("button", { name, exact: true });
    assert.ok(m.q.getByText("Round 1 · Lobby"));
    c.remotePlayers = new Map();
    c.current = state(lobby());
    await rtl.act(async () => c.snapshot());
    assert.ok(m.q.getByText(/No eligible visitors nearby/));
    const visitor = new Connection().remotePlayers.get("g_peer");
    assert.ok(visitor);
    c.remotePlayers = new Map([
      ["g_peer", visitor],
      ["g_second", { ...visitor, id: "g_second", name: "Ada" }],
    ]);
    await rtl.act(async () => openMuseumRelay("g_peer"));
    const choices = m.q.getAllByRole("button", { name: /^Invite / });
    assert.equal(choices[0].textContent, "Invite Sam");
    t.mock.timers.enable({
      apis: ["setTimeout", "setInterval", "Date"],
      now: Date.now(),
    });
    rtl.fireEvent.click(button("Refresh lobby"));
    assert.deepEqual(c.sent.at(-1), { action: "sync" });
    assert.ok(m.q.getByText("Waiting for server…"));
    await rtl.act(async () => t.mock.timers.tick(5001));
    assert.ok(m.q.getByText(/No reply yet/));
    rtl.fireEvent.click(button("East gallery"));
    assert.ok(c.current);
    await publish(c, c.current);
    assert.ok(m.q.getByText(/request was not accepted/));
    const selected = {
      ...lobby(),
      members: [
        { ...lobby().members[0], role: "east-gallery" as const, ready: true },
      ],
    };
    await publish(c, state(selected));
    rtl.fireEvent.click(button("Not ready"));
    assert.deepEqual(c.sent.at(-1), { ...ref, action: "ready", ready: false });
    await publish(c, state({ ...selected, deadline: Date.now() - 1000 }));
    assert.ok(m.q.getByText(/Lobby expired/));
    rtl.fireEvent.keyDown(m.q.getByRole("dialog"), { key: "Escape" });
    assert.deepEqual(c.sent.at(-1), { ...ref, action: "cancel" });
    await publish(c, state(null));
    assert.ok(button("Open lobby"));
    rtl.fireEvent.keyDown(m.q.getByRole("dialog"), { key: "Escape" });
    assert.equal(m.q.queryByRole("dialog"), null);
    t.mock.timers.reset();
  });
});
