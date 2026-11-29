/**
 * The office without a mouse or without colours (P4.9): everything drawn can be reached
 * and is listed, and every state has a shape of its own as well as a colour.
 */
import { describe, expect, it } from 'vitest'

import { menuOf } from './menus'
import {
  type Activity,
  command,
  type FloorData,
  furnitureList,
  layOut,
  markOf,
  nextThing,
  type PlanCode,
  PLANS,
  type RoomKind,
  SHAPES,
} from './office'

const KINDS: Record<string, RoomKind> = {
  RECEPTION: 'FACILITY',
  WAITING: 'FACILITY',
  CAFETERIA: 'FACILITY',
  KITCHEN: 'FACILITY',
  SERVER_ROOM: 'SERVERS',
  TECH_MEETING: 'MEETING',
  MEETING: 'MEETING',
  BOARDROOM: 'MEETING',
  EXEC_MEETING: 'MEETING',
  CEO_OFFICE: 'OFFICE',
}

type Staff = FloorData['staff'][number]
function person(number: string, over: Partial<Staff>): Staff {
  return {
    number,
    name: `Person ${number}`,
    job_title: 'Officer',
    desk: null,
    room: null,
    place: 'DESK',
    activity: 'FREE',
    doing: 'free',
    item: null,
    morale: 0.7,
    ...over,
  }
}

/** A floor with every room of its plan: desks in its departments, and people all over. */
function full(plan: PlanCode): FloorData {
  const rooms = Object.keys(PLANS[plan].rooms).map((code) => {
    const kind = KINDS[code] ?? 'DEPARTMENT'
    return {
      code,
      name: code.toLowerCase(),
      kind,
      screen: `screen-${code.toLowerCase()}`,
      summary: 'A room.',
      desks: kind === 'DEPARTMENT' && code !== 'EXECUTIVE' ? 4 : 0,
    }
  })
  const desk = rooms.find((r) => r.desks > 0)!.code
  const other = rooms.find((r) => r.desks === 0)!.code
  return {
    code: 'floor',
    name: 'The floor',
    level: 0,
    plan,
    rooms,
    staff: [
      person('E1', { desk, room: desk, activity: 'WORKING', item: 4 }),
      person('E2', { desk, room: desk }),
      person('E3', { desk, room: null, place: 'OUT', activity: 'TRAINING' }),
      person('E4', { desk, room: other, place: 'CAFETERIA', activity: 'BREAK' }),
      person('V1', { room: other, place: 'VISIT', activity: 'VISITING', visitor: true }),
    ],
    queue: { open: 9, in_progress: 1, by_type: {} },
    systems: { installed: true, down: false, detail: '', files_waiting: 0, capacity: 'STANDARD' },
  }
}

const PLAN_CODES = Object.keys(PLANS) as PlanCode[]

describe('the office by keyboard', () => {
  it.each(PLAN_CODES)('reaches everything drawn on %s, and opens what a click opens', (plan) => {
    const f = layOut(full(plan), 7)
    const reached = new Map(f.things.map((t) => [t.key, t]))
    expect(reached.size).toBe(f.things.length) // no two share a key, so none is skipped
    for (const r of f.rooms) expect(reached.get(`room-${r.code}`)?.to).toBe(r.to)
    for (const d of f.desks) {
      const key = d.person?.seated ? d.person.number : `desk-${d.key}`
      expect(reached.get(key)).toMatchObject({ to: d.to, room: d.room })
      expect(reached.get(key)?.target.room).toBe(d.room) // its menu has the desk's actions
    }
    for (const x of f.fixtures) expect(reached.get(`fixture-${x.key}`)?.to).toBe(x.to)
    for (const x of f.figures) expect(reached.get(x.key)?.to).toBe(x.to)
    // Going round from nothing chosen passes each one once, and comes back to the first.
    const seen: string[] = []
    let at: string | null = null
    for (let i = 0; i < f.things.length; i++) {
      at = nextThing(f.things, at, 1)!.key
      seen.push(at)
    }
    expect(new Set(seen).size).toBe(f.things.length)
    expect(nextThing(f.things, at, 1)?.key).toBe(seen[0])
    expect(nextThing(f.things, seen[0], -1)?.key).toBe(at)
  })

  it.each(PLAN_CODES)("offers what a click opens in each object's menu on %s", (plan) => {
    const data = full(plan)
    for (const t of layOut(data, 7).things) {
      if (t.kind === 'person' || t.target.person) continue // a person's menu opens their record
      const items = menuOf(t.target, data, 7)?.items ?? []
      expect(items.some((x) => 'to' in x && x.to === t.to)).toBe(true)
    }
  })

  it('starts at either end, copes with someone who has left, and with an empty view', () => {
    const { things } = layOut(full('FIRST'), 7)
    expect(nextThing(things, null, -1)).toBe(things.at(-1))
    expect(nextThing(things, 'someone who has left', 1)).toBe(things[0])
    expect(nextThing([], null, 1)).toBeNull()
  })

  it('keeps someone chosen when they get up from their desk', () => {
    const data = full('FIRST')
    const before = layOut(data, 7).things.filter((t) => t.key === 'E1')
    data.staff[0] = { ...data.staff[0], room: 'TECH_MEETING', place: 'MEETING_ROOM' }
    const after = layOut(data, 7).things.filter((t) => t.key === 'E1')
    expect(before).toHaveLength(1)
    expect(after).toHaveLength(1)
    expect(after[0].room).toBe('TECH_MEETING')
  })

  it('has keys to choose, open and act, beside those that move the view', () => {
    expect(command('ArrowDown')).toEqual({ type: 'thing', by: 1 })
    expect(command('ArrowUp')).toEqual({ type: 'thing', by: -1 })
    expect(command('Enter')).toEqual({ type: 'open' })
    expect(command('m')).toEqual({ type: 'menu' })
    expect(command('ArrowLeft')).toEqual({ type: 'turn', by: -1 })
    expect(command('Tab')).toBeNull() // Tab still leaves the view
  })
})

describe('the lists under the view', () => {
  it.each(PLAN_CODES)('hold everything drawn on %s', (plan) => {
    const f = layOut(full(plan), 7)
    const people = new Set(f.people.map((p) => p.key))
    const furniture = furnitureList(f)
    for (const t of f.things) {
      if (t.kind === 'room') continue // the list of rooms is the floor's rooms
      if (t.kind === 'person') expect(people).toContain(t.key)
      else {
        const named = f.desks.find((d) => `desk-${d.key}` === t.key)?.person
        if (named) expect(people).toContain(named.number)
        else expect(furniture.some((x) => x.label === t.label && x.to === t.to)).toBe(true)
      }
    }
    // Lines that say the same are one, and none is lost: the counts add up.
    const nameless = f.desks.filter((d) => !d.person).length + f.fixtures.length
    expect(furniture.reduce((n, t) => n + t.count, 0)).toBe(nameless)
  })

  it('say what is on a desk', () => {
    const data = full('FIRST')
    data.staff.push(
      person('A1', { desk: 'DATA_ANALYTICS', room: 'DATA_ANALYTICS', managed: true }),
      person('A2', { desk: 'DATA_ANALYTICS', room: 'DATA_ANALYTICS', managed: true }),
    )
    data.staff.at(-2)!.model = { number: 1, term: 'SHORT', status: 'DEPLOYED' }
    Object.assign(data.staff.at(-1)!, {
      model: { number: 2, term: 'MID', status: 'DRAFT' },
      progress: 0.4,
    })
    const f = layOut(data, 7)
    const shows = (n: string) => f.desks.find((d) => d.person?.number === n)?.shows
    expect(shows('E1')).toMatch(/^On the desk: \d+ sheets? of paper\.$/)
    expect(shows('A1')).toBe('On the desk: a deployed scorecard on screen.')
    expect(shows('A2')).toBe('On the desk: a draft scorecard on screen, 40% done.')
    expect(f.things.find((t) => t.key === 'A1')?.label).toContain('a deployed scorecard')
  })
})

describe('the office without colours', () => {
  it('gives each colour a person can have its own shape', () => {
    const data = full('GROUND')
    const activities: Activity[] = [
      'WORKING',
      'FREE',
      'BREAK',
      'DATA_QUALITY_REVIEW',
      'BOARD_REVIEW',
      'TRAINING',
      'AFTER_HOURS',
      'RESTORING',
      'VISITING',
    ]
    const shapeOf = new Map<string, string>()
    for (const activity of activities) {
      data.staff = [person('E1', { desk: 'SUPPORT', room: 'SUPPORT', activity })]
      const [figure] = layOut(data, 7).figures
      expect(figure.mark).toBe(markOf(activity))
      expect(shapeOf.get(figure.colour) ?? figure.mark).toBe(figure.mark)
      shapeOf.set(figure.colour, figure.mark)
    }
    expect(new Set(shapeOf.values()).size).toBe(shapeOf.size)
    // Each of them, and what it means, is in the page's key.
    const key = SHAPES.map(([shape]) => shape.toLowerCase()).join(' ')
    for (const mark of shapeOf.values())
      expect(key).toContain(mark === 'none' ? 'nothing above' : mark)
  })

  it('lights half a screen for a draft and all of it for a deployed scorecard', () => {
    const data = full('FIRST')
    const lit = (status?: 'DRAFT' | 'DEPLOYED') => {
      const model = status && { number: 1, term: 'SHORT', status }
      data.staff = [person('A1', { desk: 'DATA_ANALYTICS', room: 'DATA_ANALYTICS', model })]
      return layOut(data, 7).desks.find((d) => d.person)?.lit
    }
    expect([lit(), lit('DRAFT'), lit('DEPLOYED')]).toEqual([0, 0.5, 1])
  })
})
