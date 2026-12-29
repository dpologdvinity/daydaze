// Development only: a log of every WebSocket frame the online session sends
// and receives, for the dev panel (DevTools.tsx) and the console
// (`__ddNet`). session.ts swaps in loggedWebSocket() when import.meta.env.DEV,
// so nothing here runs in production and src/net/ stays untouched.

/** One frame, newest last. `type` is the protocol message type if it has one. */
export type NetFrame = {
  dir: "in" | "out";
  type: string;
  at: number;
  text: string;
};

/** How many frames to keep (a ring: the oldest are dropped). Position
 * updates are frequent, so this holds only the last few seconds of traffic. */
const KEEP = 300;

/** The ring of captured frames, shared with `window.__ddNet`. */
const frames: NetFrame[] = [];
/** Frames seen per direction and type since the page loaded. */
const counts = new Map<string, number>();
/** Bumped on every change, so `useSyncExternalStore` can detect updates. */
let version = 0;
const listeners = new Set<() => void>();

/** The message type of a JSON frame, or a placeholder for anything else. */
export function frameType(text: string): string {
  try {
    const parsed: unknown = JSON.parse(text);
    if (
      typeof parsed === "object" &&
      parsed !== null &&
      "type" in parsed &&
      typeof parsed.type === "string"
    ) {
      return parsed.type;
    }
  } catch {
    // not JSON: fall through
  }
  return "(raw)";
}

/** Logs one frame; non-string payloads (binary) are logged as `<type>`. */
function record(dir: "in" | "out", data: unknown): void {
  const text = typeof data === "string" ? data : `<${typeof data}>`;
  const type = frameType(text);
  frames.push({ dir, type, at: Date.now(), text });
  if (frames.length > KEEP) frames.splice(0, frames.length - KEEP);
  const key = `${dir} ${type}`;
  counts.set(key, (counts.get(key) ?? 0) + 1);
  version++;
  for (const fn of listeners) fn();
}

/** For useSyncExternalStore: changes whenever a frame is logged. */
export const netLogVersion = () => version;
/** Subscribes to log changes; returns the unsubscribe function. */
export function subscribeNetLog(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
/** The captured frames, oldest first. */
export const netFrames = (): readonly NetFrame[] => frames;
/** Frame counts keyed `"<in|out> <type>"`, not cleared by the ring's trim. */
export const netCounts = (): ReadonlyMap<string, number> => counts;

/** Clears all captured frames and per-type counts and notifies subscribers. */
export function clearNetLog(): void {
  frames.length = 0;
  counts.clear();
  version++;
  for (const fn of listeners) fn();
}

/** The cached subclass, so every connection shares one class. */
let logged: typeof WebSocket | null = null;

/** A WebSocket that logs its frames, made on first use (browsers only). Also
 * exposes the frame ring as `window.__ddNet`. */
export function loggedWebSocket(): typeof WebSocket {
  Object.assign(window, { __ddNet: frames });
  logged ??= class LoggedWebSocket extends WebSocket {
    constructor(url: string | URL, protocols?: string | string[]) {
      super(url, protocols);
      this.addEventListener("message", (e) => record("in", e.data));
    }
    override send(data: Parameters<WebSocket["send"]>[0]): void {
      record("out", data);
      super.send(data);
    }
  };
  return logged;
}
