/**
 * Payout double-create guard (audit 4 Dec 2026, P1).
 *
 * The execute handler creates the NOWPayments batch BEFORE the DB
 * records it (np_record_payout is where the "already has an active
 * payout" check lives, under FOR UPDATE). Two concurrent executes for
 * one approved request therefore both created external batches; the
 * loser's record call failed, leaving an orphan batch that a manual
 * 2FA verify could still pay — a double-pay path.
 *
 * This module is the Worker-side half of the fix:
 *  - an in-flight lock per payout request (same isolate), and
 *  - the active-status predicate for the pre-create DB check.
 * Neither closes the cross-isolate race on its own; the durable fix
 * is a DB claim-before-create (see
 * ~/workspace/work/affilayer-p1p2-migration-proposals-2026-12-04.md).
 * Together they shrink the window to two isolates racing inside the
 * same pre-check→create gap, with no orphan from same-isolate
 * double-clicks / retries.
 */

const inFlight = new Set<string>();

/**
 * Try to claim `requestId` for payout execution in this isolate.
 * Returns a release function, or null when an execution for the same
 * request is already running here. Release is idempotent.
 */
export function tryAcquirePayoutExecution(requestId: string): (() => void) | null {
  if (inFlight.has(requestId)) return null;
  inFlight.add(requestId);
  let released = false;
  return () => {
    if (released) return;
    released = true;
    inFlight.delete(requestId);
  };
}

/** np_payouts statuses that mean "money may already be moving" —
 *  mirrors the np_record_payout active check (migration 010):
 *  everything except the terminal rejected/failed states. Unknown
 *  statuses count as active (fail closed before creating money). */
export function isActiveNpPayoutStatus(status: string | null | undefined): boolean {
  return status !== 'rejected' && status !== 'failed';
}

export function hasActiveNpPayout(rows: { status: string | null }[]): boolean {
  return rows.some((r) => isActiveNpPayoutStatus(r.status));
}
