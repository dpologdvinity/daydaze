// The photo booth's small same-room messages and shutter timing.
import assert from "node:assert/strict";
import { test } from "node:test";
import { DEFAULT_BODY } from "./body.ts";
import {
  BOOTH_APPROACH,
  nearBooth,
  encodeBooth,
  parseBooth,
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
    { k: "booth-shutter", id, at: 1700000003000 },
    { k: "booth-cancel", id },
  ];
  for (const message of messages) {
    const encoded = encodeBooth(message);
    assert.ok(encoded.length <= 200);
    assert.deepEqual(parseBooth(encoded), message);
  }
});

test("booth ignores arbitrary messages, poses and timestamps", () => {
  for (const message of [
    "bad",
    "{}",
    "null",
    "42",
    '{"k":"booth-ready","id":1}',
    '{"k":"booth-ready","id":"booth-1"}',
    '{"k":"booth-ready","id":"booth-1","pose":"pose-relaxed"}',
    '{"k":"booth-shutter","id":"booth-1"}',
    '{"k":"booth-shutter","id":"booth-1","at":"now"}',
    '{"k":"booth-shutter","id":"booth-1","at":1.5}',
    '{"k":"unrelated","id":"booth-1"}',
    '{"k":"booth-accept","id":""}',
    '{"k":"booth-ready","id":"booth-1","pose":"pass-joint"}',
    '{"k":"booth-shutter","id":"booth-1","at":-1}',
    '{"k":"booth-ready","id":"booth-1","pose":"pose-relaxed","seen":"invalid"}',
  ]) {
    assert.equal(parseBooth(message), null);
  }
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
