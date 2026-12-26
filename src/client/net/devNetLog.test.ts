// The dev network log names each frame by its protocol message type.
import { test } from "node:test";
import assert from "node:assert/strict";
import { frameType } from "./devNetLog.ts";

test("frameType reads a JSON frame's type and marks anything else raw", () => {
  assert.equal(frameType('{"type":"delta","entities":[]}'), "delta");
  assert.equal(frameType('{"kind":"x"}'), "(raw)");
  assert.equal(frameType('{"type":3}'), "(raw)");
  assert.equal(frameType("not json"), "(raw)");
  assert.equal(frameType("null"), "(raw)");
});

/** A minimal socket: records sends and lets a test deliver a message. */
class FakeSocket {
  static last: FakeSocket | null = null;
  static sent: unknown[] = [];
  private readonly handlers: ((e: { data: unknown }) => void)[] = [];
  constructor(_url: string | URL, _protocols?: string | string[]) {
    FakeSocket.last = this;
  }
  addEventListener(_t: string, fn: (e: { data: unknown }) => void) {
    this.handlers.push(fn);
  }
  send(data: unknown) {
    FakeSocket.sent.push(data);
  }
  deliver(data: unknown) {
    for (const h of this.handlers) h({ data });
  }
}

/** Gives the test a browser-like `window` and `WebSocket`, restored after it. */
function fakeBrowser(t: { after: (fn: () => void) => void }) {
  const realWs = Reflect.get(globalThis, "WebSocket");
  FakeSocket.sent = [];
  FakeSocket.last = null;
  Object.defineProperty(globalThis, "WebSocket", {
    value: FakeSocket,
    configurable: true,
    writable: true,
  });
  Object.defineProperty(globalThis, "window", {
    value: globalThis,
    configurable: true,
  });
  t.after(() => {
    Object.defineProperty(globalThis, "WebSocket", {
      value: realWs,
      configurable: true,
      writable: true,
    });
    Reflect.deleteProperty(globalThis, "window");
    Reflect.deleteProperty(globalThis, "__ddNet");
  });
}

test("loggedWebSocket logs frames both ways and publishes them for the console", async (t) => {
  fakeBrowser(t);
  const {
    loggedWebSocket,
    netFrames,
    netCounts,
    netLogVersion,
    subscribeNetLog,
  } = await import("./devNetLog.ts");
  const Logged = loggedWebSocket();
  assert.equal(loggedWebSocket(), Logged, "made once");
  assert.equal(Reflect.get(globalThis, "__ddNet"), netFrames());
  const before = netLogVersion();
  let heard = 0;
  const off = subscribeNetLog(() => heard++);
  const socket = new Logged("ws://x", "p");
  socket.send('{"type":"move"}');
  FakeSocket.last?.deliver('{"type":"snapshot"}');
  FakeSocket.last?.deliver(new ArrayBuffer(2));
  assert.deepEqual(FakeSocket.sent, ['{"type":"move"}']);
  assert.equal(netLogVersion(), before + 3);
  assert.equal(heard, 3);
  assert.equal(netCounts().get("out move"), 1);
  assert.equal(netCounts().get("in snapshot"), 1);
  assert.equal(netCounts().get("in (raw)"), 1);
  assert.equal(netFrames().at(-1)?.text, "<object>");
  off();
  socket.send('{"type":"move"}');
  assert.equal(heard, 3);
});

test("the log keeps only the newest frames", async (t) => {
  fakeBrowser(t);
  const { loggedWebSocket, netFrames } = await import("./devNetLog.ts");
  const socket = new (loggedWebSocket())("ws://x");
  for (let i = 0; i < 400; i++) socket.send(`{"type":"t${i}"}`);
  assert.ok(netFrames().length <= 300);
  assert.equal(netFrames().at(-1)?.type, "t399");
  assert.equal(FakeSocket.sent.length, 400);
});

test("clearNetLog empties frames, counts, and notifies subscribers", async (t) => {
  fakeBrowser(t);
  const {
    clearNetLog,
    loggedWebSocket,
    netCounts,
    netFrames,
    netLogVersion,
    subscribeNetLog,
  } = await import("./devNetLog.ts");
  const socket = new (loggedWebSocket())("ws://x");
  socket.send('{"type":"ping"}');
  assert.ok(netFrames().length > 0);
  assert.ok(netCounts().size > 0);

  const before = netLogVersion();
  let heard = 0;
  const off = subscribeNetLog(() => heard++);
  try {
    clearNetLog();
    assert.equal(netFrames().length, 0);
    assert.equal(netCounts().size, 0);
    assert.equal(netLogVersion(), before + 1);
    assert.equal(heard, 1);
  } finally {
    off();
  }
});
