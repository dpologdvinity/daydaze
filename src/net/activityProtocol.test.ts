// Wire validation for the server-owned activity lifecycle.
import assert from "node:assert/strict";
import { test } from "node:test";
import { decodeClientMessage, decodeServerMessage } from "./networkProtocol.ts";

test("activity commands are bounded and cannot claim objective completion", () => {
  const ref = { epoch: "epoch", id: 1, round: 1 };
  for (const command of [
    { action: "sync" },
    { action: "open", mode: "museum-relay" },
    ...["join", "decline", "start", "cancel", "rematch"].map((action) => ({
      ...ref,
      action,
    })),
    { ...ref, action: "invite", to: "b" },
    { ...ref, action: "role", role: "west-gallery" },
    { ...ref, action: "ready", ready: true },
  ]) {
    assert.deepEqual(decodeClientMessage({ type: "activity", command }), {
      type: "activity",
      command,
    });
  }
  for (const command of [
    null,
    {},
    { ...ref, action: "complete" },
    { ...ref, id: 0, action: "join" },
    { ...ref, epoch: "", action: "join" },
    { ...ref, action: "invite", to: " " },
    { ...ref, action: "role", role: "invalid" },
    { ...ref, action: "ready", ready: 1 },
    { action: "open", mode: "unknown" },
  ])
    assert.equal(decodeClientMessage({ type: "activity", command }), null);
});

test("activity snapshots reject malformed and duplicate members", () => {
  const base = {
    type: "activity-state",
    roomId: "city",
    epoch: "epoch",
    invite: null,
  };
  const member = { id: "a", role: null, ready: false, completed: false };
  const session = {
    id: 1,
    round: 1,
    mode: "museum-relay",
    host: "a",
    phase: "lobby",
    deadline: 100,
    members: [member],
    result: null,
  };
  assert.deepEqual(decodeServerMessage({ ...base, session }), {
    ...base,
    session,
  });
  assert.deepEqual(decodeServerMessage({ ...base, session: null }), {
    ...base,
    session: null,
  });
  assert.equal(
    decodeServerMessage({ ...base, epoch: "", session: null }),
    null,
  );
  assert.equal(
    decodeServerMessage({ ...base, session: null, invite: { id: 0 } }),
    null,
  );
  for (const invalid of [
    { ...session, members: [null] },
    { ...session, members: [member, member] },
    { ...session, host: "b" },
    { ...session, phase: "finished" },
    { ...session, deadline: -1 },
    { ...session, members: [{ ...member, ready: 1 }] },
  ])
    assert.equal(decodeServerMessage({ ...base, session: invalid }), null);
});
