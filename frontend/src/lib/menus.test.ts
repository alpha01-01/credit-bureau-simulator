/** Acting from the office (P4.7): each menu sends what its 2D screen sends. */
import { describe, expect, it } from 'vitest'

import compliancePage from '../pages/CompliancePage.tsx?raw'
import financePage from '../pages/FinanceDeptPage.tsx?raw'
import salesPage from '../pages/SalesPage.tsx?raw'
import staffPage from '../pages/StaffPage.tsx?raw'

import { approveBill, meetLender, sampleConsent, train } from './actions'
import { type Menu, type MenuItem, menuOf } from './menus'
import type { FloorData } from './office'

type Staff = FloorData['staff'][number]

const OFFICER: Staff = {
  number: 'E0004',
  name: 'Ama Owusu',
  job_title: 'Data Officer',
  desk: 'DATA_OPS',
  room: 'DATA_OPS',
  place: 'DESK',
  activity: 'WORKING',
  doing: 'working on an item',
  item: 31,
  morale: 0.7,
  away: false,
}

function room(code: string, screen: string) {
  return { code, name: code, kind: 'DEPARTMENT' as const, screen, summary: '', desks: 1 }
}

function floor(overrides: Partial<FloorData> = {}): FloorData {
  return {
    code: 'ground',
    name: 'Ground floor',
    level: 0,
    plan: 'GROUND',
    rooms: [
      room('DATA_OPS', 'queue'),
      room('FINANCE', 'finance/bills'),
      room('COMPLIANCE', 'compliance'),
      room('SALES', 'sales'),
      { ...room('MEETING', 'reviews'), kind: 'MEETING' },
    ],
    staff: [OFFICER],
    acts: {
      training_types: ['MATCH_REVIEW', 'DISPUTE'],
      meetings: [],
      bills: { room: 'FINANCE', items: [{ number: 7, supplier: 'NetCore', amount: '1200.00' }] },
      sample: {
        room: 'COMPLIANCE',
        size: 25,
        subscribers: [{ code: 'ATB', name: 'Asante Trust Bank', month: '2026-12-31' }],
      },
      meetable: { room: 'SALES', items: [{ code: 'SWIFT', name: 'SwiftCash' }] },
    },
    ...overrides,
  }
}

const commands = (m: Menu | null) =>
  (m?.items ?? []).flatMap((i: MenuItem) => ('command' in i ? [i.command] : []))
const links = (m: Menu | null) =>
  (m?.items ?? []).flatMap((i: MenuItem) => ('to' in i ? [[i.label, i.to]] : []))

describe('the office’s menus', () => {
  it('offers a person their record, their item and a course, as the staff screen does', () => {
    const m = menuOf({ person: 'E0004' }, floor(), 16)
    expect(m?.title).toBe('Ama Owusu, Data Officer')
    expect(links(m)).toEqual([
      ['Open their record', '/games/16/staff#E0004'],
      ['Open item 31', '/games/16/queue/31'],
    ])
    expect(commands(m)).toEqual([train('E0004', 'MATCH_REVIEW'), train('E0004', 'DISPUTE')])
    expect(commands(m)[0]).toEqual({
      path: '/staff/',
      body: { action: 'train', employee: 'E0004', work_type: 'MATCH_REVIEW' },
    })
    // Away on a course already, they cannot be sent on another.
    const away = floor({ staff: [{ ...OFFICER, away: true }] })
    expect(commands(menuOf({ person: 'E0004' }, away, 16))).toEqual([])
  })

  it('approves a bill at Finance, samples at Compliance, arranges a meeting at Sales', () => {
    const f = floor()
    expect(commands(menuOf({ room: 'FINANCE' }, f, 16))).toEqual([approveBill(7)])
    expect(menuOf({ room: 'FINANCE' }, f, 16)!.items.map((i) => i.label)).toEqual([
      'Open FINANCE',
      'Approve bill 7: NetCore, GHS 1,200.00',
    ])
    expect(commands(menuOf({ room: 'COMPLIANCE' }, f, 16))).toEqual([
      sampleConsent('ATB', '2026-12-31', 25),
    ])
    expect(menuOf({ room: 'COMPLIANCE' }, f, 16)!.items[1].label).toBe(
      "Sample 25 of Asante Trust Bank's enquiries for December 2026",
    )
    expect(commands(menuOf({ room: 'SALES' }, f, 16))).toEqual([meetLender('SWIFT')])
    // A desk offers its person's actions and its room's.
    const desk = menuOf({ person: 'E0004', room: 'FINANCE' }, f, 16)
    expect(commands(desk)).toContainEqual(approveBill(7))
    expect(commands(desk)).toContainEqual(train('E0004', 'MATCH_REVIEW'))
    expect(links(desk).map(([l]) => l)).not.toContain('Open FINANCE')
  })

  it('joins a meeting while it is held, and offers nothing else of its own', () => {
    const held = floor({
      acts: {
        ...floor().acts!,
        meetings: [
          {
            room: 'MEETING',
            kind: 'DATA_QUALITY_REVIEW',
            title: 'the Data Quality Review for December 2026',
            screen: 'reviews/2026-12-31',
          },
        ],
      },
    })
    expect(links(menuOf({ room: 'MEETING' }, held, 16))).toEqual([
      ['Open MEETING', '/games/16/reviews'],
      ['Join the Data Quality Review for December 2026', '/games/16/reviews/2026-12-31'],
    ])
    expect(links(menuOf({ room: 'MEETING' }, floor(), 16))).toHaveLength(1)
  })

  it('gives a visitor or a managed team only their screen, and nothing to an unknown target', () => {
    const guest: Staff = { ...OFFICER, number: 'BOARD-1', visitor: true, screen: 'health#board' }
    const m = menuOf({ person: 'BOARD-1' }, floor({ staff: [guest] }), 16)
    expect(m?.items).toEqual([{ label: 'Open their screen', to: '/games/16/health#board' }])
    expect(menuOf({ person: 'NOBODY' }, floor(), 16)).toBeNull()
  })

  it('is the same command the 2D screens send: they build theirs from the same builders', () => {
    const pages: Record<string, string> = {
      'StaffPage.tsx': staffPage,
      'FinanceDeptPage.tsx': financePage,
      'CompliancePage.tsx': compliancePage,
      'SalesPage.tsx': salesPage,
    }
    const page = (name: string) => pages[name]
    expect(page('StaffPage.tsx')).toContain('act.mutate(train(e.number, ev.target.value).body)')
    expect(page('FinanceDeptPage.tsx')).toContain('act.mutate(approveBill(b.number).body)')
    expect(page('CompliancePage.tsx')).toContain(
      'act.mutate(sampleConsent(code, sampleMonth, size).body)',
    )
    expect(page('SalesPage.tsx')).toContain('act.mutate(meetLender(p.code).body)')
    // Each screen sends to the builder's endpoint.
    expect(page('StaffPage.tsx')).toContain(`useGameCommand(gameId, '${train('', '').path}')`)
    expect(page('FinanceDeptPage.tsx')).toContain(
      `useGameCommand(gameId, '${approveBill(0).path}')`,
    )
    expect(page('CompliancePage.tsx')).toContain(
      `useGameCommand(gameId, '${sampleConsent('', '', 0).path}')`,
    )
    expect(page('SalesPage.tsx')).toContain(`useGameCommand(gameId, '${meetLender('').path}')`)
  })
})
