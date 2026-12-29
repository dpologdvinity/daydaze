// Shared client-side revision gate and request ordering for server-owned
// account progression. Kept in a leaf module so `account.ts`, `progress.ts`,
// and `cloudSave.ts` share state without circular imports.
import { createProgressRevisionGate } from "../../net/client/progressSync.ts";

const revisionGate = createProgressRevisionGate();
/** Order tokens handed out so far; the newest request has the highest. */
let started = 0;
/** Highest order token whose reply was adopted; older replies are stale. */
let adopted = 0;

/** Records a committed server progress revision; false when older than already adopted. */
export function acceptProgressRevision(
  accountId: string,
  rev: number | undefined,
): boolean {
  return revisionGate.accept(accountId, rev);
}

/** Clears adopted revision and request-order state when switching accounts or logging out. */
export function resetProgressRevision(accountId: string | null = null): void {
  revisionGate.reset(accountId);
  started = 0;
  adopted = 0;
}

/** Allocates a monotonic order token for an outgoing progress write. */
export function beginProgressRequest(): number {
  return ++started;
}

/** Whether a reply carrying `rev` and request `order` may be adopted. A reply
 * with a revision is judged by the revision gate alone. One without (a server
 * that sent none) is adopted only while no revision has been seen and no newer
 * request was already adopted. */
export function shouldAdoptProgress(
  accountId: string,
  rev: number | undefined,
  order: number,
): boolean {
  if (rev !== undefined) {
    if (!revisionGate.accept(accountId, rev)) return false;
    adopted = Math.max(adopted, order);
    return true;
  }
  if (revisionGate.currentRev() !== null || order < adopted) return false;
  adopted = order;
  return true;
}
