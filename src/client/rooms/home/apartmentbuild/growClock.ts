// Refresh the grow station display while its panel or scene is mounted. Part
// of the adult-only grow station (its callers are gated by `ADULT_OK`).
import { useEffect, useState } from "react";

/** The current time in milliseconds (`Date.now()`), refreshed every second
 * while the component is mounted, so the fictional grow timers count down. */
export function useGrowClock(): number {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  return now;
}
