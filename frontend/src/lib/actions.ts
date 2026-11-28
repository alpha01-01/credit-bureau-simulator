/**
 * The player's commands that both the 2D screens and the office's menus send (P4.7).
 *
 * Each builder gives the endpoint (under the game) and the request body. The 2D screen
 * and the office's menu both build their command here, so an action taken from the
 * office is the same request as from its screen: recorded as the same player action,
 * replayed the same, and refused outside the player's role the same (P3.1).
 */

export type Command = { path: string; body: Record<string, string | number> }

/** The work types a person is trained in, as the staff screen names them. */
export const WORK = {
  MATCH_REVIEW: 'Match',
  UNLOADABLE_TRIAGE: 'Triage',
  DISPUTE: 'Disputes',
} as const

/** Send a person on a training course in a work type (Staff, P2.9). */
export function train(employee: string, workType: string): Command {
  return { path: '/staff/', body: { action: 'train', employee, work_type: workType } }
}

/** Approve a supplier's bill (Finance, P3.8). */
export function approveBill(number: number): Command {
  return { path: '/finance/bills/', body: { action: 'approve', number } }
}

/** Ask a subscriber for the consent forms behind a sample of a month's enquiries (P3.7). */
export function sampleConsent(subscriber: string, month: string, size: number): Command {
  return { path: '/compliance/', body: { action: 'sample', subscriber, month, size } }
}

/** Arrange a meeting with a lender whose research is in (Sales, P3.9). */
export function meetLender(lender: string): Command {
  return { path: '/sales/', body: { action: 'meet', lender } }
}
