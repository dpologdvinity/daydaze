// Museum Relay view and command guards: authority, locality, consent, roles,
// expiry and retry. The client never sends an objective or a score.
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  ACTIVITY_MODE,
  type ActivityState,
  type ActivitySnapshot,
} from "./activityProtocol.ts";
import { WALK_INS, cityPoint } from "../game/city/buildings/walkIns.ts";
import {
  relayView,
  relayCommand,
  relayPeers,
  relaySoundCue,
  type RelayContext,
} from "./museumRelay.ts";

const self = "g_self",
  peer = "g_peer";
const context: RelayContext = {
  transport: "city",
  venue: "museum",
  connected: true,
  self,
  now: 1000,
};
const snapshot: ActivitySnapshot = {
  id: 1,
  round: 1,
  mode: ACTIVITY_MODE,
  host: self,
  phase: "lobby",
  deadline: 2000,
  members: [{ id: self, role: null, ready: false, completed: false }],
  result: null,
};
const state = (session: ActivitySnapshot | null): ActivityState => ({
  epoch: "epoch",
  session,
  invite: null,
});
const pair: ActivitySnapshot = {
  ...snapshot,
  members: [
    { id: self, role: "west-gallery", ready: true, completed: false },
    { id: peer, role: "east-gallery", ready: true, completed: false },
  ],
};
const ref = { epoch: "epoch", id: 1, round: 1 };
const view = (s: ActivityState | null, c = context) => relayView(c, s);

test("only a connected museum walker in a city copy can form a lobby", () => {
  assert.deepEqual(relayCommand(view(null), { action: "open" }, []), {
    action: "open",
    mode: ACTIVITY_MODE,
  });
  for (const c of [
    { ...context, connected: false },
    { ...context, venue: "city" },
    { ...context, transport: "museum" },
    { ...context, self: null },
  ] as const) {
    assert.equal(view(state(pair), c).kind, "unavailable");
    assert.equal(relayCommand(view(null, c), { action: "open" }, []), null);
  }
  assert.equal(
    view(
      state({
        ...snapshot,
        members: [{ ...snapshot.members[0], id: peer }],
        host: peer,
      }),
    ).kind,
    "idle",
  );
});

test("invite expiry and explicit accept/decline use the exact epoch and round", () => {
  const invite: ActivityState = {
    epoch: "epoch",
    session: null,
    invite: { id: 1, round: 1, mode: ACTIVITY_MODE, from: peer, expires: 2000 },
  };
  assert.deepEqual(relayCommand(view(invite), { action: "join" }, []), {
    ...ref,
    action: "join",
  });
  assert.deepEqual(relayCommand(view(invite), { action: "decline" }, []), {
    ...ref,
    action: "decline",
  });
  assert.equal(
    relayCommand(
      view(invite, { ...context, now: 2000 }),
      { action: "join" },
      [],
    ),
    null,
  );
  assert.equal(relayCommand(view(invite), { action: "open" }, []), null);
  assert.equal(view(invite).kind, "invite");
});

test("host invites one eligible peer, unique roles, readiness and start are guarded", () => {
  const lobby = view(state(snapshot));
  assert.deepEqual(
    relayCommand(lobby, { action: "invite", to: peer }, [peer]),
    { ...ref, action: "invite", to: peer },
  );
  assert.equal(relayCommand(lobby, { action: "invite", to: peer }, []), null);
  assert.equal(
    relayCommand(lobby, { action: "invite", to: self }, [self]),
    null,
  );
  assert.deepEqual(
    relayCommand(lobby, { action: "role", role: "west-gallery" }, []),
    { ...ref, action: "role", role: "west-gallery" },
  );
  assert.equal(relayCommand(lobby, { action: "ready", ready: true }, []), null);
  assert.equal(relayCommand(lobby, { action: "start" }, []), null);
  assert.equal(relayCommand(lobby, { action: "rematch" }, []), null);
  const full = view(state(pair));
  assert.equal(
    relayCommand(full, { action: "invite", to: "g_other" }, ["g_other"]),
    null,
  );
  assert.equal(
    relayCommand(full, { action: "role", role: "east-gallery" }, []),
    null,
  );
  assert.deepEqual(relayCommand(full, { action: "ready", ready: false }, []), {
    ...ref,
    action: "ready",
    ready: false,
  });
  assert.deepEqual(relayCommand(full, { action: "start" }, []), {
    ...ref,
    action: "start",
  });
  assert.equal(
    relayCommand(
      view(state(pair), { ...context, self: peer }),
      { action: "start" },
      [],
    ),
    null,
  );
  assert.equal(
    relayCommand(
      view(state(pair), { ...context, now: 2000 }),
      { action: "start" },
      [],
    ),
    null,
  );
});

test("running shows the assigned checkpoint and only the server can complete or time out", () => {
  const running = { ...pair, phase: "running" as const };
  const active = view(state(running));
  assert.equal(active.kind, "running");
  if (active.kind !== "running") throw Error("expected running");
  assert.equal(active.member.role, "west-gallery");
  assert.equal(active.seconds, 1);
  assert.equal(relayCommand(active, { action: "start" }, []), null);
  assert.deepEqual(relayCommand(active, { action: "cancel" }, []), {
    ...ref,
    action: "cancel",
  });
  assert.deepEqual(relayCommand(active, { action: "sync" }, []), {
    action: "sync",
  });
  const expired = view(state(running), { ...context, now: 3000 });
  assert.equal(expired.kind, "running");
  if (expired.kind === "running") assert.equal(expired.seconds, 0);
  for (const result of ["completed", "timed-out"] as const) {
    const finished = view(state({ ...running, phase: "finished", result }));
    assert.equal(finished.kind, "finished");
    assert.deepEqual(relayCommand(finished, { action: "rematch" }, []), {
      ...ref,
      action: "rematch",
    });
    assert.equal(
      relayCommand(
        view(state({ ...running, phase: "finished", result }), {
          ...context,
          self: peer,
        }),
        { action: "rematch" },
        [],
      ),
      null,
    );
  }
});

test("peer discovery is restricted to visible, unmuted museum visitors", () => {
  const museum = WALK_INS.find((w) => w.venue === "museum");
  assert.ok(museum);
  const [x, z] = cityPoint(museum.floor, [0, 0]);
  const data = [
    { id: peer, name: "Sam", next: { x, z } },
    { id: self, name: "Self", next: { x, z } },
    { id: "muted", name: "Muted", next: { x, z } },
    { id: "outside", name: "Elsewhere", next: { x: 0, z: 0 } },
    { id: "hidden", name: "Hidden", next: null },
    { id: "guest", name: null, next: { x, z } },
  ];
  assert.deepEqual(relayPeers(data, self, ["muted"]), [
    { id: peer, name: "Sam" },
    { id: "guest", name: "Visitor" },
  ]);
});

test("feedback follows authoritative transitions once, including rematch", () => {
  const running = { ...pair, phase: "running" as const };
  assert.equal(
    relaySoundCue(view(state(pair)), view(state(running))),
    "trail-start",
  );
  const completed = {
    ...running,
    members: [{ ...running.members[0], completed: true }, running.members[1]],
  };
  assert.equal(
    relaySoundCue(view(state(running)), view(state(completed))),
    "note-collect",
  );
  assert.equal(
    relaySoundCue(view(state(completed)), view(state(completed))),
    null,
  );
  assert.equal(
    relaySoundCue(
      view(state(completed)),
      view(state({ ...completed, phase: "finished", result: "completed" })),
    ),
    "note-collect",
  );
  assert.equal(
    relaySoundCue(
      view(state(running)),
      view(state({ ...running, phase: "finished", result: "timed-out" })),
    ),
    "close",
  );
});
