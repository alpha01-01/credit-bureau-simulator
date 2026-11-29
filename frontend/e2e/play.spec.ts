import { expect, test } from '@playwright/test'

const username = process.env.SIMB_DEV_PLAYER_USERNAME ?? 'player'
const password = process.env.SIMB_DEV_PLAYER_PASSWORD ?? ''

test('a player signs in, starts a bureau and plays its first days', async ({ page }) => {
  test.skip(!password, 'Set SIMB_DEV_PLAYER_PASSWORD (see .env) to run end-to-end tests')

  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible()
  await page.getByLabel('Username').fill(username)
  await page.getByLabel('Password').fill(password)
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page.getByRole('heading', { name: 'Your games' })).toBeVisible()

  // A new bureau (no history) on the newest world: quick to prepare. By role,
  // because a scenario's label also mentions a world.
  const world = page.getByRole('combobox', { name: 'World', exact: true })
  await expect(world.locator('option').nth(1)).toBeAttached() // the worlds have loaded
  const options = await world.locator('option').count()
  await world.selectOption({ index: options - 1 })
  await page.getByLabel('Bureau history').selectOption('0')
  await page.getByRole('button', { name: 'Start game' }).click()
  await expect(page.getByRole('heading', { name: 'Morning briefing' })).toBeVisible()
  await expect(page.getByTestId('game-clock')).toContainText('4 Jan 2027')

  // Play to the end of the third day. Critical notices stop the clock on the
  // way, so a day can take several presses; each must move the clock on.
  const clock = page.getByTestId('game-clock')
  const endOfDay = page.getByRole('button', { name: 'End of day' })
  const thirdDay = '6 Jan 2027 · 17:00'
  for (let i = 0; i < 20 && !(await clock.innerText()).includes(thirdDay); i++) {
    const before = await clock.innerText()
    await endOfDay.click()
    await expect(clock).not.toHaveText(before, { timeout: 120_000 })
    await expect(endOfDay).toBeEnabled()
  }
  await expect(clock).toContainText(thirdDay)

  // The dashboard's figures drill down to their records.
  await page.getByRole('link', { name: 'Dashboard' }).click()
  await expect(page.getByTestId('metric-customers')).not.toHaveText('—')
  await page.getByRole('link', { name: /Why\? Show the records behind Files received/ }).click()
  await expect(page.getByRole('heading', { name: 'Submissions register' })).toBeVisible()

  // A submission reconciles, and the books balance.
  await page.getByRole('link', { name: /^SUB-/ }).first().click()
  await expect(page.getByText('reconciles', { exact: true })).toBeVisible()
  await page.getByRole('link', { name: 'Finance' }).click()
  await expect(page.getByText('Balances', { exact: true })).toBeVisible()
})
