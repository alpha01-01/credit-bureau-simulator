/** The office grows (P4.8): the desks show room to hire, and a full office says why not. */
import { describe, expect, it } from 'vitest'

import { type Capacity, capacityLine, type FloorData, layOut, type PlanCode } from './office'

const WHY = 'Every desk in the office is taken (10): move to a larger office to hire more'

function staff(n: number, room: string): FloorData['staff'] {
  return Array.from({ length: n }, (_, i) => ({
    number: `E${i}`,
    name: `Person ${i}`,
    job_title: 'Data Officer',
    desk: room,
    room,
    place: 'DESK' as const,
    activity: 'FREE' as const,
    doing: 'free',
    item: null,
    morale: 0.7,
  }))
}

function floor(plan: PlanCode, room: string, desks: number, people: number, c: Partial<Capacity>) {
  const data: FloorData = {
    code: 'office',
    name: 'The office',
    level: 0,
    plan,
    rooms: [
      {
        code: room,
        name: 'Open-plan office',
        kind: 'DEPARTMENT',
        screen: 'queue',
        summary: 'The team.',
        desks,
      },
    ],
    staff: staff(people, room),
    capacity: { room, desks, free: desks - people, why_no_hire: null, can_move: true, ...c },
  }
  return layOut(data, 7)
}

describe('the office grows', () => {
  it('shows room to hire as empty desks, in each office a startup rents', () => {
    for (const [plan, room, desks] of [
      ['SMALL', 'OPEN_PLAN', 10],
      ['STANDARD', 'OPEN_PLAN', 45],
      ['FIRST', 'DATA_OPERATIONS', 6],
    ] as const) {
      const f = floor(plan, room, desks, 2, {})
      const empty = f.desks.filter((d) => !d.person)
      expect(f.desks).toHaveLength(desks)
      expect(empty).toHaveLength(desks - 2)
      expect(empty.every((d) => d.hiring && d.to === '/games/7/staff')).toBe(true)
      expect(f.full).toBeNull()
    }
  })

  it('keeps every desk inside its office, however many it has', () => {
    for (const [plan, desks] of [
      ['SMALL', 10],
      ['STANDARD', 45],
    ] as const) {
      const f = floor(plan, 'OPEN_PLAN', desks, desks, {})
      const [room] = f.rooms
      for (const d of f.desks) {
        expect(Math.abs(d.position[0] - room.centre[0])).toBeLessThan(room.size[0] / 2)
        expect(Math.abs(d.position[2] - room.centre[2])).toBeLessThan(room.size[1] / 2)
      }
    }
  })

  it('says why a full office cannot hire, in its room and over the view', () => {
    const f = floor('SMALL', 'OPEN_PLAN', 10, 10, { why_no_hire: WHY })
    expect(f.desks.every((d) => d.person)).toBe(true)
    expect(f.full).toEqual({ reason: WHY, to: '/games/7/startup' })
    expect(f.rooms[0].summary).toBe(`The team. ${WHY}.`)
    expect(f.rooms[0].label).toContain(WHY)
    // With nowhere larger to go, there is nothing to link to.
    const last = floor('SMALL', 'OPEN_PLAN', 10, 10, { why_no_hire: WHY, can_move: false })
    expect(last.full).toEqual({ reason: WHY, to: null })
  })

  it('counts the free desks of the whole bureau, not only those drawn', () => {
    const c = { room: 'X', desks: 90, free: 88, why_no_hire: null, can_move: false }
    expect(capacityLine(c)).toBe("88 of the bureau's 90 desks are free: room to hire.")
    expect(capacityLine({ ...c, free: 1 })).toContain('1 of the')
  })
})
