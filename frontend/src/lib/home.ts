/**
 * Where a game opens from the list of games (P4.9; Document 10, Section 7, item 7): its
 * briefing, or the office for a player who chooses it. A choice about what this browser
 * shows, like ``seen.ts``: it is no part of any game, so it is never recorded or replayed.
 */

const KEY = 'simb.home'

export function opensAtOffice(): boolean {
  try {
    return localStorage.getItem(KEY) === 'office'
  } catch {
    return false
  }
}

export function setOpensAtOffice(on: boolean): void {
  try {
    if (on) localStorage.setItem(KEY, 'office')
    else localStorage.removeItem(KEY)
  } catch {
    // storage unavailable: games open at the briefing, as they do by default
  }
}

/** The screen a game opens at. */
export function homeOf(gameId: number): string {
  return opensAtOffice() ? `/games/${gameId}/office` : `/games/${gameId}`
}
