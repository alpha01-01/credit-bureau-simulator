/**
 * The office's menus (P4.7; Document 05, 5.3): what a person, a desk or a room offers.
 *
 * Opened with a right-click (or the Actions button in the lists under the view), a
 * menu offers what the 2D screens already do: open a person's record or their item,
 * send them on a course, approve a bill at Finance, start a consent sample at
 * Compliance, arrange a meeting with a lender at Sales, and join a meeting being held.
 * Every command is built by ``lib/actions``, as its 2D screen builds it (A-096).
 */
import { type Command, meetLender, sampleConsent, train, approveBill, WORK } from './actions'
import { money } from './format'
import { type FloorData, monthOf } from './office'

export type MenuItem = { label: string; to: string } | { label: string; command: Command }
export type Menu = { title: string; items: MenuItem[] }

type Staff = FloorData['staff'][number]

/**
 * A menu's target: a person (by number), a room (by code), or a desk (both). ``to`` is
 * what a click on it opens, so its menu can open that too (P4.9): the notice board is in
 * Executive Management but opens the missions, and a desk to hire into opens Staff.
 */
export type Target = { person?: string | null; room?: string | null; to?: string }

function personItems(s: Staff, data: FloorData, base: string): MenuItem[] {
  if (s.visitor || s.managed)
    return s.screen ? [{ label: 'Open their screen', to: `${base}/${s.screen}` }] : []
  const items: MenuItem[] = [{ label: 'Open their record', to: `${base}/staff#${s.number}` }]
  if (s.item) items.push({ label: `Open item ${s.item}`, to: `${base}/queue/${s.item}` })
  if (!s.away)
    for (const t of data.acts?.training_types ?? [])
      items.push({
        label: `Send on a course: ${WORK[t as keyof typeof WORK] ?? t}`,
        command: train(s.number, t),
      })
  return items
}

/** The actions a room's desks take: Finance's bills, Compliance's samples, Sales' meetings. */
function deskItems(code: string, data: FloorData): MenuItem[] {
  const a = data.acts
  if (!a) return []
  const items: MenuItem[] = []
  if (a.bills?.room === code)
    for (const b of a.bills.items)
      items.push({
        label: `Approve bill ${b.number}: ${b.supplier}, ${money(b.amount)}`,
        command: approveBill(b.number),
      })
  if (a.sample?.room === code) {
    const { size } = a.sample
    for (const s of a.sample.subscribers)
      items.push({
        label: `Sample ${size} of ${s.name}'s enquiries for ${monthOf(s.month)}`,
        command: sampleConsent(s.code, s.month, size),
      })
  }
  if (a.meetable?.room === code)
    for (const l of a.meetable.items)
      items.push({ label: `Arrange a meeting with ${l.name}`, command: meetLender(l.code) })
  return items
}

/** The menu for a person, a desk (its person and the room's desk actions) or a room. */
export function menuOf(target: Target, data: FloorData, gameId: number): Menu | null {
  const base = `/games/${gameId}`
  const person = target.person ? data.staff.find((s) => s.number === target.person) : undefined
  const room = target.room ? data.rooms.find((r) => r.code === target.room) : undefined
  const items: MenuItem[] = person ? personItems(person, data, base) : []
  if (room) {
    const roomTo = `${base}/${room.screen}`
    if (!person && target.to && target.to !== roomTo)
      items.push({ label: 'Open its screen', to: target.to })
    if (!person) items.push({ label: `Open ${room.name}`, to: roomTo })
    for (const m of data.acts?.meetings ?? [])
      if (m.room === room.code) items.push({ label: `Join ${m.title}`, to: `${base}/${m.screen}` })
    items.push(...deskItems(room.code, data))
  }
  if (!items.length) return null
  const title = person ? `${person.name}, ${person.job_title}` : room!.name
  return { title, items }
}
