/**
 * The office on a computer that cannot draw in 3D (P4.9): the test browser has no WebGL,
 * so this is that page. It says so, lists everything, and answers to the keyboard.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import { homeOf, opensAtOffice, setOpensAtOffice } from '../lib/home'
import type { BuildingData, FloorData } from '../lib/office'
import { OfficePage } from './OfficePage'

const room = { kind: 'DEPARTMENT', summary: 'Two people.', desks: 0 } as const
const floor: FloorData = {
  code: 'second',
  name: 'Second floor',
  level: 2,
  plan: 'SECOND',
  rooms: [
    { ...room, code: 'EXECUTIVE', name: 'Executive Management', screen: 'health' },
    { ...room, code: 'COMPLIANCE', name: 'Compliance', screen: 'compliance', desks: 2 },
  ],
  staff: [
    {
      number: 'E1',
      name: 'Ama Mensah',
      job_title: 'Compliance Officer',
      desk: 'COMPLIANCE',
      room: 'COMPLIANCE',
      place: 'DESK',
      activity: 'WORKING',
      doing: 'reading consent forms',
      item: null,
      morale: 0.7,
    },
  ],
  notices: { mission: null, campaign: false, targets: [], regulator: [] },
  acts: { training_types: ['DISPUTE'], meetings: [] },
}
const building: BuildingData = {
  name: 'The building',
  no_office: false,
  floors: [{ code: 'second', name: 'Second floor', level: 2, plan: 'SECOND', rooms: [] }],
}

beforeEach(() => {
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: RequestInfo | URL) => {
      const body = String(url).includes('/office/second/') ? floor : building
      return new Response(JSON.stringify(body), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    }),
  )
})
afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  localStorage.clear()
})

async function open() {
  const router = createMemoryRouter(
    [
      { path: '/games/:gameId/office', element: <OfficePage /> },
      { path: '*', element: <p>Another screen</p> },
    ],
    { initialEntries: ['/games/7/office'] },
  )
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  )
  await screen.findByTestId('office-rooms')
  return { router, view: screen.getByTestId('office-view') }
}

it('says it cannot draw, and still lists every room, person and piece of furniture', async () => {
  await open()
  expect(screen.getByTestId('office-undrawable')).toHaveTextContent('cannot draw the 3D office')
  expect(screen.getByTestId('office-rooms')).toHaveTextContent('Executive Management')
  expect(screen.getByTestId('office-people')).toHaveTextContent('Ama Mensah')
  const furniture = within(screen.getByTestId('office-furniture'))
  const board = furniture.getByRole('link', { name: /^The notice board/ })
  expect(board).toHaveAttribute('href', '/games/7/missions')
  expect(furniture.getByRole('link', { name: /An empty desk in Compliance/ })).toBeVisible()
  expect(screen.getByTestId('office-shapes')).toHaveTextContent('a visitor')
})

it('opens the notice board with the keyboard alone', async () => {
  const { router, view } = await open()
  view.focus()
  for (let i = 0; i < 10; i++) {
    if (screen.getByTestId('office-chosen').textContent?.startsWith('The notice board')) break
    fireEvent.keyDown(view, { key: 'ArrowDown' })
  }
  expect(screen.getByTestId('office-chosen')).toHaveTextContent('The notice board')
  fireEvent.keyDown(view, { key: 'Enter' })
  await waitFor(() => expect(router.state.location.pathname).toBe('/games/7/missions'))
})

it("works through a person's menu by keyboard, and gives the focus back", async () => {
  const { view } = await open()
  view.focus()
  fireEvent.keyDown(view, { key: '2' }) // look closer at Compliance: only what is in it
  for (let i = 0; i < 2; i++) fireEvent.keyDown(view, { key: 'ArrowDown' })
  expect(screen.getByTestId('office-chosen')).toHaveTextContent('Ama Mensah')
  fireEvent.keyDown(view, { key: 'm' })
  const menu = screen.getByTestId('office-menu')
  const items = within(menu).getAllByRole('menuitem')
  expect(items.map((x) => x.textContent)).toEqual([
    'Open their record',
    'Send on a course: Disputes',
    'Close',
  ])
  expect(items[0]).toHaveFocus()
  fireEvent.keyDown(items[0], { key: 'ArrowDown' })
  expect(items[1]).toHaveFocus()
  fireEvent.keyDown(items[1], { key: 'End' })
  expect(items[2]).toHaveFocus()
  fireEvent.keyDown(items[2], { key: 'ArrowDown' }) // round to the first
  expect(items[0]).toHaveFocus()
  fireEvent.keyDown(items[0], { key: 'ArrowUp' }) // and back round to the last
  expect(items[2]).toHaveFocus()
  fireEvent.keyDown(items[2], { key: 'Escape' })
  expect(screen.queryByTestId('office-menu')).toBeNull()
  expect(view).toHaveFocus()
  expect(screen.getByTestId('office-chosen')).toHaveTextContent('Ama Mensah')
  fireEvent.keyDown(view, { key: 'Escape' }) // the whole floor, with nothing chosen
  expect(screen.getByTestId('office-chosen')).toBeEmptyDOMElement()
})

it('opens games at the briefing, or at the office for a player who chooses it', () => {
  expect(homeOf(7)).toBe('/games/7')
  setOpensAtOffice(true)
  expect(opensAtOffice()).toBe(true)
  expect(homeOf(7)).toBe('/games/7/office')
  setOpensAtOffice(false)
  expect(homeOf(7)).toBe('/games/7')
})
