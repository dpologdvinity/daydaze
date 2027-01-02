// Exclusive capture requests retain their own callback until consumed or cancelled.
import assert from "node:assert/strict";
import { after, test } from "node:test";
import {
  photoRequest,
  takePhoto,
  takeExclusivePhoto,
  clearPhotoRequest,
} from "./photoRequest.ts";

const prior = photoRequest.get();
after(() => photoRequest.set(prior));

const context = {
  room: "city",
  district: "downtown",
  hour: 12,
  rain: 0,
} as const;

test("an ordinary photo cannot replace a pending challenge photo", () => {
  let completed = 0;
  takePhoto("ordinary");
  const cancel = takeExclusivePhoto("challenge", context, () => completed++);
  const pending = photoRequest.get();
  const blocked = takeExclusivePhoto("another challenge", context, () => {
    throw new Error("wrong callback");
  });
  blocked();
  assert.equal(pending.place, "challenge");
  takePhoto("other", context, () => {
    throw new Error("wrong callback");
  });
  assert.equal(photoRequest.get(), pending);
  clearPhotoRequest(pending.n);
  pending.complete?.();
  assert.equal(completed, 1);
  cancel();
  takePhoto("after");
  assert.equal(photoRequest.get().place, "after");
});

test("cancelling a stale request does not clear a newer one, and an exclusive request may be cancelled before capture", () => {
  const cancel = takeExclusivePhoto("challenge", context, () => {});
  const first = photoRequest.get().n;
  cancel();
  assert.equal(photoRequest.get().complete, null);
  assert.equal(photoRequest.get().cancelled, true);
  takePhoto("new");
  const latest = photoRequest.get();
  clearPhotoRequest(first);
  cancel();
  assert.equal(photoRequest.get(), latest);
});

test("normal photo assignments keep their own context and callback", () => {
  const received: unknown[] = [];
  takePhoto("assignment", context, (shot) => received.push(shot));
  const pending = photoRequest.get();
  clearPhotoRequest(pending.n);
  pending.complete?.();
  assert.deepEqual(received, [context]);
  takePhoto("context without callback", context);
  assert.equal(photoRequest.get().complete, null);
  takePhoto("callback without context", undefined, () => {
    throw new Error("must not run");
  });
  assert.equal(photoRequest.get().complete, null);
});
