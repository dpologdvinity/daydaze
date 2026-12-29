// Test doubles for the client library: a scriptable socket and manual timers. Never imported by production code; used by the
// *.test.ts files in this folder.
import type {
  Schedule,
  SocketEvent,
  SocketLike,
} from "./WebSocketTransport.ts";

/** A SocketLike the test drives by hand: open(), receive(), drop(code). */
export class FakeSocket implements SocketLike {
  /** Every socket created, so a test can grab the one the code under test opened. */
  static instances: FakeSocket[] = [];
  /** WebSocket readyState: 0 connecting, 1 open, 3 closed. */
  readyState = 0;
  /** Frames passed to send(), in order. */
  readonly sent: string[] = [];
  /** Code passed to close() by the code under test, or null. */
  closedWith: number | null = null;
  private readonly listeners = new Map<
    string,
    ((event: SocketEvent) => void)[]
  >();

  readonly url: string;

  constructor(url: string) {
    this.url = url;
    FakeSocket.instances.push(this);
  }
  static latest(): FakeSocket {
    const socket = FakeSocket.instances.at(-1);
    if (!socket) throw new Error("no socket opened");
    return socket;
  }
  addEventListener(type: string, listener: (event: SocketEvent) => void): void {
    this.listeners.set(type, [...(this.listeners.get(type) ?? []), listener]);
  }
  send(data: string): void {
    if (this.readyState !== 1) throw new Error("not open");
    this.sent.push(data);
  }
  close(code = 1000): void {
    if (this.readyState === 3) return;
    this.closedWith = code;
    this.drop(code);
  }
  open(): void {
    this.readyState = 1;
    this.emit("open", {});
  }
  receive(data: unknown): void {
    this.emit("message", { data });
  }
  drop(code: number): void {
    this.readyState = 3;
    this.emit("close", { code });
  }
  private emit(type: string, event: SocketEvent): void {
    for (const listener of this.listeners.get(type) ?? []) listener(event);
  }
}

/** A Schedule whose clock only moves when the test calls advance(). */
export class FakeTimers {
  now = 0;
  private queue: { at: number; callback: () => void; canceled: boolean }[] = [];
  /** Every delay requested, in ms, to assert backoff sequences. */
  readonly delays: number[] = [];

  readonly schedule: Schedule = (callback, delayMs) => {
    const entry = { at: this.now + delayMs, callback, canceled: false };
    this.queue.push(entry);
    this.delays.push(delayMs);
    return () => {
      entry.canceled = true;
    };
  };
  pending(): number {
    return this.queue.filter((entry) => !entry.canceled).length;
  }
  /** Advances the clock, running due callbacks in time order. */
  advance(ms: number): void {
    const until = this.now + ms;
    for (;;) {
      const next = this.queue
        .filter((entry) => !entry.canceled && entry.at <= until)
        .sort((a, b) => a.at - b.at)[0];
      if (!next) break;
      this.queue = this.queue.filter((entry) => entry !== next);
      this.now = next.at;
      next.callback();
    }
    this.now = until;
  }
}
