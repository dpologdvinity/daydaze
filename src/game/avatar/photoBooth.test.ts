// The photo booth's small same-room messages and shutter timing.
import assert from "node:assert/strict";
import { test } from "node:test";
import { DEFAULT_BODY } from "./body.ts";
import {
  BOOTH_APPROACH,
  CLOSED_SESSION_TTL_MS,
  COUNTDOWN_MS,
  MAX_CLOSED_SESSIONS,
  POSE_SEND_INTERVAL_MS,
  boothSessionKey,
  countdownAt,
  changedPose,
  isClosedBooth,
  nearBooth,
  encodeBooth,
  parseBooth,
  rememberClosedBooth,
  shutterDue,
  type BoothMessage,
} from "./photoBooth.ts";

const id = "booth-1";

test("booth messages round trip within the room relay budget", () => {
  const messages: BoothMessage[] = [
    { k: "booth-invite", id, body: DEFAULT_BODY },
    { k: "booth-accept", id, body: { ...DEFAULT_BODY, height: 100 } },
    { k: "booth-pose", id, pose: "pose-thinking" },
    { k: "booth-ready", id, pose: "pose-relaxed", seen: "pose-thinking" },
    { k: "booth-shutter", id },
    { k: "booth-cancel", id },
  ];
  for (const message of messages) {
    const encoded = encodeBooth(message);
    assert.ok(encoded.length <= 200);
    assert.deepEqual(parseBooth(encoded), message);
  }
});

test("booth ignores arbitrary messages and invalid poses", () => {
  for (const message of [
    "bad",
    "{}",
    "null",
    "42",
    '{"k":"booth-ready","id":1}',
    '{"k":"booth-ready","id":"booth-1"}',
    '{"k":"booth-ready","id":"booth-1","pose":"pose-relaxed"}',
    '{"k":"unrelated","id":"booth-1"}',
    '{"k":"booth-accept","id":""}',
    '{"k":"booth-invite","id":"booth-1"}',
    '{"k":"booth-ready","id":"booth-1","pose":"pass-joint"}',
    '{"k":"booth-ready","id":"booth-1","pose":"pose-relaxed","seen":"invalid"}',
  ]) {
    assert.equal(parseBooth(message), null);
  }
});

test("each device receives a full countdown despite clock skew or delayed delivery", () => {
  const hostNow = 1700000000000;
  const guestNow = hostNow - 600_000 + 2500;
  assert.equal(countdownAt(hostNow), hostNow + COUNTDOWN_MS);
  assert.equal(countdownAt(guestNow), guestNow + COUNTDOWN_MS);
  assert.equal(shutterDue(countdownAt(guestNow), guestNow + 2999), false);
});

test("selecting the same pose preserves partner readiness", () => {
  assert.equal(changedPose("pose-relaxed", "pose-relaxed", 1000, 0), null);
  assert.deepEqual(changedPose("pose-relaxed", "pose-thinking", 1000, 0), {
    pose: "pose-thinking",
    otherReady: false,
    nextPoseAt: 1000 + POSE_SEND_INTERVAL_MS,
  });
});

test("rapid pose selections cannot exhaust the room relay allowance", () => {
  const first = changedPose("pose-relaxed", "pose-thinking", 1000, 0);
  assert.ok(first);
  assert.equal(
    changedPose(first.pose, "pose-lean-back", 1100, first.nextPoseAt),
    null,
  );
  assert.ok(
    changedPose(
      first.pose,
      "pose-lean-back",
      first.nextPoseAt,
      first.nextPoseAt,
    ),
  );
  assert.ok(POSE_SEND_INTERVAL_MS > 500);
});

test("a shutter is due only once its countdown has ended", () => {
  assert.equal(shutterDue(null, 1000), false);
  assert.equal(shutterDue(1000, 999), false);
  assert.equal(shutterDue(1000, 1000), true);
  assert.equal(shutterDue(1000, 1001), true);
});

test("photo booth proximity includes the approach but excludes other rides", () => {
  assert.equal(nearBooth(...BOOTH_APPROACH), true);
  assert.equal(nearBooth(0, 0), false);
});

test("body sliders from a photo partner are validated", () => {
  assert.deepEqual(
    parseBooth(
      JSON.stringify({
        k: "booth-invite",
        id,
        body: { weight: 999, height: 20 },
      }),
    ),
    { k: "booth-invite", id, body: { ...DEFAULT_BODY, height: 20 } },
  );
});

test("recently closed booth sessions block duplicate IDs per sender until TTL", () => {
  const closed = new Map<string, number>();
  const now = 10_000;
  rememberClosedBooth(closed, "peer-a", "sess-1", now);

  assert.equal(boothSessionKey("peer-a", "sess-1"), "peer-a\0sess-1");
  assert.equal(isClosedBooth(closed, "peer-a", "sess-1", now + 1), true);
  assert.equal(isClosedBooth(closed, "peer-b", "sess-1", now + 1), false);
  assert.equal(isClosedBooth(closed, "peer-a", "sess-2", now + 1), false);
  assert.equal(
    isClosedBooth(closed, "peer-a", "sess-1", now + CLOSED_SESSION_TTL_MS - 1),
    true,
  );
  assert.equal(
    isClosedBooth(closed, "peer-a", "sess-1", now + CLOSED_SESSION_TTL_MS),
    false,
  );
  assert.equal(closed.size, 0);
});

test("closed booth session retention evicts oldest entries past capacity", () => {
  const closed = new Map<string, number>();
  for (let i = 0; i < MAX_CLOSED_SESSIONS + 5; i++) {
    rememberClosedBooth(closed, "peer-a", `sess-${i}`, 1000 + i);
  }
  assert.equal(closed.size, MAX_CLOSED_SESSIONS);
  assert.equal(isClosedBooth(closed, "peer-a", "sess-0", 2000), false);
  assert.equal(isClosedBooth(closed, "peer-a", "sess-4", 2000), false);
  assert.equal(isClosedBooth(closed, "peer-a", "sess-5", 2000), true);
  assert.equal(
    isClosedBooth(closed, "peer-a", `sess-${MAX_CLOSED_SESSIONS + 4}`, 2000),
    true,
  );
});
