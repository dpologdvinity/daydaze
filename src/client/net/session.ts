// Creates and holds the singleton OnlineSession. It is the one place that
// decides whether online play is on (`?online=1` or an invite link) and wires
// the session to the fetch API and WebSocket transport; `online.ts` re-exports
// these and every other file in this folder reaches the server through them.
import type { RoomId } from "../../game/rooms.ts";
import { createApi } from "../../net/client/api.ts";
import { OnlineSession } from "../../net/client/OnlineSession.ts";
import { WebSocketTransport } from "../../net/client/WebSocketTransport.ts";
import { loggedWebSocket } from "./devNetLog.ts";
import { readFlags } from "../flags.ts";

/** An invite link (`?join=room.copy`), which also switches online play on. */
const invite =
  typeof location === "undefined" ? null : readFlags(location.search).join;

/** True when online play is switched on for this page load. Fixed at module
 * load: changing the URL later does not toggle it. */
export const ONLINE =
  invite !== null ||
  (typeof location !== "undefined" &&
    new URLSearchParams(location.search).get("online") === "1");

/** The lazily made session, and the promise of its one `start()` call. */
let shared: OnlineSession | null = null;
let started: Promise<unknown> | null = null;

/** The one online session, made on first use; null when offline. */
export function onlineSession(): OnlineSession | null {
  if (!ONLINE) return null;
  shared ??= new OnlineSession({
    api: createApi({ fetch: (url, init) => fetch(url, init) }),
    wsBaseUrl: location.origin.replace(/^http/, "ws"),
    // in development every frame also lands in the dev panel's network log
    openTransport: (url) =>
      new WebSocketTransport({
        url,
        WebSocket: import.meta.env.DEV ? loggedWebSocket() : WebSocket,
      }),
  });
  return shared;
}

/** Starts the session once (it resolves to the identity, or null when the
 * server cannot be reached); every caller shares the same promise, so a later
 * room change never restarts it. */
export function startSession(session: OnlineSession): Promise<unknown> {
  started ??= session.start();
  return started;
}

/** Going to a friend: join their copy of that room when we get there. An
 * invite link sets it before the first join. `useOnlineRoom` reads it once and
 * clears `room`; `copy` is a 1-based copy number (default 1). */
export const joinCopy: { room: RoomId | null; copy: number } = {
  room: invite?.room ?? null,
  copy: invite?.copy ?? 1,
};
