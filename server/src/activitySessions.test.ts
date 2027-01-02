// Tests for the server-owned small-group activity lifecycle before wiring its room messages.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { ActivitySessions } from "./activitySessions.ts";

const mode = {
  id: "relay",
  roles: ["runner", "spotter", "guide"],
  minimumPlayers: 2,
  durationMs: 10_000,
};
function setup() {
  const denied = new Set<string>();
  let now = 0;
  const sessions = new ActivitySessions(
    [mode],
    () => now,
    (a, b) => !denied.has([a, b].sort().join(":")),
  );
  const advance = (ms: number) => {
    now += ms;
    sessions.tick();
  };
  return { sessions, denied, advance };
}
function lobby(sessions: ActivitySessions) {
  const opened = sessions.open("a", "relay");
  assert.ok(opened);
  assert.equal(sessions.invite("a", opened.id, 1, "b"), true);
  assert.equal(sessions.join("b", opened.id, 1), true);
  return opened.id;
}
function ready(sessions: ActivitySessions, id: number) {
  assert.equal(sessions.selectRole("a", id, 1, "runner"), true);
  assert.equal(sessions.selectRole("b", id, 1, "spotter"), true);
  assert.equal(sessions.setReady("a", id, 1, true), true);
  assert.equal(sessions.setReady("b", id, 1, true), true);
}
describe("activity sessions", () => {
  it("rejects invalid mode catalogs and bounds pending invitations", () => {
    const invalid = [
      { ...mode, id: "" },
      { ...mode, minimumPlayers: 1 },
      { ...mode, minimumPlayers: 2.5 },
      { ...mode, minimumPlayers: 4 },
      { ...mode, roles: Array.from({ length: 9 }, (_, n) => String(n)) },
      { ...mode, roles: ["runner", "runner"] },
      { ...mode, roles: ["runner", ""] },
      { ...mode, durationMs: 0 },
      { ...mode, durationMs: 1.5 },
    ];
    for (const candidate of invalid)
      assert.throws(
        () =>
          new ActivitySessions(
            [candidate],
            () => 0,
            () => true,
          ),
      );
    assert.throws(
      () =>
        new ActivitySessions(
          [mode, mode],
          () => 0,
          () => true,
        ),
    );

    const { sessions, denied } = setup();
    assert.equal(sessions.open("", "relay"), null);
    const opened = sessions.open("a", "relay");
    assert.ok(opened);
    const { id } = opened;
    assert.equal(sessions.invite("a", id, 1, ""), false);
    assert.equal(sessions.invite("a", id, 1, "b"), true);
    assert.equal(sessions.invite("a", id, 1, "b"), true);
    assert.equal(sessions.invite("a", id, 1, "c"), true);
    assert.equal(sessions.invite("a", id, 1, "d"), false);
    denied.add("a:b");
    assert.equal(sessions.join("b", id, 1), false);
    assert.equal(sessions.invite("a", id, 1, "d"), true);
    assert.equal(sessions.join("c", id, 1), true);
    assert.equal(sessions.setReady("c", id, 1, true), false);
    assert.equal(sessions.selectRole("d", id, 1, "guide"), false);
    assert.equal(sessions.setReady("d", id, 1, true), false);
    sessions.depart("d");
    assert.equal(sessions.join("d", id, 1), false);
  });
  it("requires consent and exclusive roles, shares server results, and rematches", () => {
    const { sessions } = setup();
    const id = lobby(sessions);
    assert.equal(sessions.open("a", "relay"), null);
    assert.equal(sessions.join("c", id, 1), false);
    assert.equal(sessions.start("a", id, 1), false);
    assert.equal(sessions.selectRole("a", id, 1, "runner"), true);
    assert.equal(sessions.selectRole("b", id, 1, "runner"), false);
    assert.equal(sessions.selectRole("b", id, 1, "unknown"), false);
    ready(sessions, id);
    assert.equal(sessions.start("b", id, 1), false);
    assert.equal(sessions.start("a", id, 1), true);
    assert.equal(sessions.start("a", id, 1), false);
    assert.equal(sessions.invite("a", id, 1, "c"), false);
    assert.equal(sessions.selectRole("b", id, 1, "guide"), false);
    assert.equal(sessions.completeObjective("b", id, 1, "runner"), false);
    assert.equal(sessions.completeObjective("c", id, 1, "runner"), false);
    assert.equal(sessions.completeObjective("a", id, 1, "runner"), true);
    assert.equal(sessions.completeObjective("a", id, 1, "runner"), false);
    assert.equal(sessions.completeObjective("b", id, 1, "spotter"), true);
    assert.deepEqual(sessions.view("a"), sessions.view("b"));
    assert.equal(sessions.view("a")?.phase, "finished");
    assert.equal(sessions.view("a")?.result, "completed");
    assert.equal(
      sessions.view("a")?.members.filter((m) => m.completed).length,
      2,
    );
    assert.equal(sessions.view("c"), null);
    assert.equal(sessions.rematch("b", id, 1), false);
    assert.equal(sessions.rematch("a", id, 1), true);
    assert.equal(sessions.rematch("a", id, 1), false);
    assert.equal(sessions.view("a")?.round, 2);
    assert.equal(sessions.view("a")?.phase, "lobby");
    assert.equal(
      sessions.view("b")?.members.every((m) => !m.ready && !m.completed),
      true,
    );
    assert.equal(sessions.completeObjective("a", id, 1, "runner"), false);
  });
  it("expires invitations and rounds using the server clock", () => {
    const { sessions, advance } = setup();
    const opened = sessions.open("a", "relay");
    assert.ok(opened);
    assert.equal(sessions.invite("a", opened.id, 1, "b"), true);
    advance(30_001);
    assert.equal(sessions.join("b", opened.id, 1), false);
    assert.equal(sessions.invite("a", opened.id, 1, "b"), true);
    assert.equal(sessions.join("b", opened.id, 1), true);
    ready(sessions, opened.id);
    assert.equal(sessions.start("a", opened.id, 1), true);
    advance(10_000);
    assert.equal(sessions.view("b")?.result, "timed-out");
    assert.equal(
      sessions.completeObjective("a", opened.id, 1, "runner"),
      false,
    );
    advance(60_001);
    assert.equal(sessions.view("a"), null);
    assert.ok(sessions.open("a", "relay"));
    advance(120_001);
    assert.equal(sessions.view("a"), null);
  });
  it("cancels on departure or newly denied peer access and releases all members", () => {
    const { sessions, denied } = setup();
    const id = lobby(sessions);
    ready(sessions, id);
    denied.add("a:b");
    sessions.tick();
    assert.equal(sessions.view("a"), null);
    assert.equal(sessions.view("b"), null);
    assert.equal(sessions.start("a", id, 1), false);
    denied.clear();
    const next = lobby(sessions);
    ready(sessions, next);
    assert.equal(sessions.start("a", next, 1), true);
    sessions.depart("b");
    assert.equal(sessions.view("a"), null);
    assert.ok(sessions.open("b", "relay"));
    assert.equal(sessions.cancel("b", next, 1), false);
  });
  it("checks pairwise access, capacity, host consent, and snapshot isolation", () => {
    const { sessions, denied } = setup();
    assert.equal(sessions.open("a", "bad"), null);
    const id = lobby(sessions);
    denied.add("b:c");
    assert.equal(sessions.invite("a", id, 1, "c"), false);
    denied.clear();
    assert.equal(sessions.invite("b", id, 1, "c"), false);
    assert.equal(sessions.invite("a", id, 1, "c"), true);
    assert.equal(sessions.join("c", id, 1), true);
    assert.equal(sessions.invite("a", id, 1, "d"), false);
    const view = sessions.view("a");
    assert.ok(view);
    const member = view.members[0];
    assert.ok(member);
    member.ready = true;
    assert.equal(sessions.view("a")?.members[0]?.ready, false);
    assert.equal(sessions.cancel("b", id, 1), true);
    assert.equal(sessions.cancel("a", id, 1), false);
  });
});

it("keeps one pending invitation per recipient and rejects stale decline or ready", () => {
  const { sessions } = setup();
  const a = sessions.open("a", "relay");
  const b = sessions.open("b", "relay");
  assert.ok(a && b);
  assert.equal(sessions.invite("a", a.id, 1, "c"), true);
  assert.equal(sessions.invite("b", b.id, 1, "c"), false);
  assert.equal(sessions.decline("c", a.id, 2), false);
  assert.equal(sessions.setReady("a", a.id, 2, true), false);
  assert.equal(sessions.decline("c", a.id, 1), true);
  assert.equal(sessions.invite("b", b.id, 1, "c"), true);
  assert.equal(sessions.inviteFor("c")?.from, "b");
});
