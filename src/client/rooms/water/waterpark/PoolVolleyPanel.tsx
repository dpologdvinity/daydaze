// The pool volleyball panel: the shared volleyball game, labeled and paid out
// as pool volleyball. The court and net are `./PoolCourt.tsx`.
import type { JSX } from "react";
import { VolleyGame } from "../../../city/park/VolleyStop.tsx";

/** Volleyball across the pool's net, waist-deep. */
export function PoolVolleyPanel(): JSX.Element {
  return <VolleyGame label="Pool volleyball" prize="pool-volleyball" />;
}
