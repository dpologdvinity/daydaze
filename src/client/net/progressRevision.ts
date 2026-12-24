// Shared client-side revision gate and request ordering for server-owned
// account progression. Kept in a leaf module so `account.ts`, `progress.ts`,
// and `cloudSave.ts` share state without circular imports.
import { createProgressRevisionGate } from "../../net/client/progressSync.ts";

const revisionGate = createProgressRevisionGate();
let started = 0;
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

/** Whether a reply carrying `rev` and request `order` may be adopted. */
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
