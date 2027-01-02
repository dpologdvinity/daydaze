// The live room socket's connection state for UI actions that need other
// players. A session may exist without a reachable server or joined room.
import { useCallback, useSyncExternalStore } from "react";
import type { OnlineSession } from "../../net/client/OnlineSession.ts";

/** True only while the session has an open room connection. React subscribes
 * to status changes and drops the subscription on session changes/unmount. */
export function useOnlineConnection(session: OnlineSession | null): boolean {
  const subscribe = useCallback(
    (notify: () => void) => session?.on("status", notify) ?? (() => {}),
    [session],
  );
  return useSyncExternalStore(subscribe, () => session?.status() === "open");
}
