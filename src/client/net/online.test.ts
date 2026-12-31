// Tests for createRoomTransitionRunner in online.ts: ensures fast room
// changes run strictly in order, discard stale runs, and only leave on unmount.
import assert from "node:assert/strict";
import { test } from "node:test";
import { createRoomTransitionRunner } from "./online.ts";

function deferred<T = void>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

const flush = () => new Promise((r) => setTimeout(r, 0));

test("serializes fast room changes so the final room always wins", async () => {
  const runner = createRoomTransitionRunner();
  const order: string[] = [];
  const left: string[] = [];
  const firstJoin = deferred();

  const cleanupA = runner.start(
    async (isLive) => {
      order.push("start:A");
      await firstJoin.promise;
      if (isLive()) order.push("commit:A");
    },
    () => left.push("A"),
  );
  await flush();
  assert.deepEqual(order, ["start:A"]);

  // Switch A -> B before A finishes joining.
  cleanupA();
  runner.start(
    async (isLive) => {
      order.push("start:B");
      if (isLive()) order.push("commit:B");
    },
    () => left.push("B"),
  );
  await flush();
  // B must wait for A's in-flight promise to settle.
  assert.deepEqual(order, ["start:A"]);

  firstJoin.resolve();
  await flush();
  assert.deepEqual(order, ["start:A", "start:B", "commit:B"]);
  assert.deepEqual(left, []);
});

test("skips superseded runs and leaves only on true unmount", async () => {
  const runner = createRoomTransitionRunner();
  const started: string[] = [];
  let unmounted = 0;

  const first = deferred();
  const cleanupA = runner.start(
    async () => {
      started.push("A");
      await first.promise;
    },
    () => unmounted++,
  );
  await flush();

  cleanupA();
  const cleanupB = runner.start(
    async () => {
      started.push("B");
    },
    () => unmounted++,
  );
  cleanupB();
  const cleanupC = runner.start(
    async () => {
      started.push("C");
    },
    () => unmounted++,
  );

  first.resolve();
  await flush();
  assert.deepEqual(started, ["A", "C"]);
  assert.equal(unmounted, 0);

  cleanupC();
  await flush();
  assert.equal(unmounted, 1);
  // Calling cleanup twice is a no-op.
  cleanupC();
  await flush();
  assert.equal(unmounted, 1);
});

test("keeps running later transitions after a rejection", async () => {
  const runner = createRoomTransitionRunner();
  const ran: string[] = [];

  const cleanupA = runner.start(
    async () => {
      ran.push("A");
      throw new Error("boom");
    },
    () => {},
  );
  await flush();
  cleanupA();
  runner.start(
    async () => {
      ran.push("B");
    },
    () => {},
  );
  await flush();
  assert.deepEqual(ran, ["A", "B"]);
});
