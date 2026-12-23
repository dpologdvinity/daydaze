// Refresh the grow station display while its panel or scene is mounted.
import { useEffect, useState } from "react";

/** Refresh the fictional timer while the station is visible. */
export function useGrowClock(): number {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  return now;
}
