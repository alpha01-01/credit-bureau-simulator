/**
 * Measures the 3D office against its budget (P4.9; Document 10, Section 4.1).
 *
 *   node e2e/office-perf.mjs <profile> <url> <seconds> <label=path> ...
 *
 * Opens a real browser window (a hidden or headless page draws at its own rate), signs in
 * as the development player, and for each path records the frames drawn, the time
 * between them, the draw calls a frame, the memory and the graphics processor used.
 * It only looks: it sends nothing to a game. Run it with the backend and the dev server
 * up (it signs in there, whichever server is measured), and
 * SIMB_DEV_PLAYER_USERNAME and SIMB_DEV_PLAYER_PASSWORD set. Results go to stdout as JSON.
 *
 * Profiles:
 *   dev       the laptop as it is, in a full-size window
 *   low       the stated low-spec laptop (Section 7, item 6): integrated graphics, a
 *             1366 x 768 window at one pixel a pixel, the processor slowed four times
 *   software  the same with no graphics processor at all: drawn by the processor
 */
import { chromium } from '@playwright/test'

const [profile, base, secondsText, ...targets] = process.argv.slice(2)
const seconds = Number(secondsText)
const PROFILES = {
  dev: { args: ['--start-maximized'], slow: 1 },
  low: {
    args: [
      '--window-size=1366,768',
      '--window-position=0,0',
      '--force-device-scale-factor=1',
      '--force_low_power_gpu',
    ],
    slow: 4,
  },
  software: {
    args: [
      '--window-size=1366,768',
      '--window-position=0,0',
      '--force-device-scale-factor=1',
      '--use-angle=swiftshader',
      '--enable-unsafe-swiftshader',
    ],
    slow: 4,
  },
}
const chosen = PROFILES[profile]
if (!chosen || !base || !(seconds > 0) || targets.length === 0) {
  console.error('Usage: node e2e/office-perf.mjs dev|low|software <url> <seconds> <label=path> ...')
  process.exit(2)
}
// The development player's password is only for a local server.
if (!['localhost', '127.0.0.1'].includes(new URL(base).hostname)) {
  console.error('The office is measured on a local server only.')
  process.exit(2)
}

// The backend takes a sign-in only from the dev server's address. The cookie it gives is
// good on every port, so the production build (vite preview) is measured signed in.
const SIGN_IN = 'http://localhost:5173'
// The installed Microsoft Edge, as the end-to-end tests use: no browser to download.
const browser = await chromium.launch({
  channel: 'msedge',
  headless: false,
  args: [
    ...chosen.args,
    '--disable-backgrounding-occluded-windows',
    '--disable-renderer-backgrounding',
    '--disable-background-timer-throttling',
  ],
})
const context = await browser.newContext({ viewport: null })
const page = await context.newPage()
const errors = []
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
page.on('pageerror', (e) => errors.push(String(e)))

// Count what WebGL is asked to draw.
await page.addInitScript(() => {
  window.__draws = 0
  const proto = window.WebGL2RenderingContext?.prototype
  for (const name of [
    'drawElements',
    'drawArrays',
    'drawElementsInstanced',
    'drawArraysInstanced',
  ]) {
    const real = proto?.[name]
    if (real)
      proto[name] = function (...args) {
        window.__draws += 1
        return real.apply(this, args)
      }
  }
})

await page.goto(SIGN_IN)
await page.getByLabel('Username').fill(process.env.SIMB_DEV_PLAYER_USERNAME ?? 'player')
await page.getByLabel('Password').fill(process.env.SIMB_DEV_PLAYER_PASSWORD ?? '')
await page.getByRole('button', { name: 'Sign in' }).click()
await page.getByRole('heading', { name: 'Your games' }).waitFor()

const cdp = await context.newCDPSession(page)
const heap = async () => {
  await cdp.send('HeapProfiler.collectGarbage')
  const { usedSize } = await cdp.send('Runtime.getHeapUsage')
  return usedSize / 1e6
}

// On its battery a laptop slows down to last longer, so say which was measured.
const power = await page.evaluate(async () => {
  const battery = await navigator.getBattery?.()
  return battery ? (battery.charging || battery.level === 1 ? 'mains' : 'battery') : 'not given'
})

const results = []
for (const target of targets) {
  const at = target.indexOf('=')
  const label = target.slice(0, at)
  const path = target.slice(at + 1)
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 })
  // The same game's dashboard first: what the memory is measured against.
  await page.goto(`${base}${path.replace(/\/office.*$/, '/dashboard')}`)
  await page.waitForTimeout(3000)
  const before = await heap()
  await page.goto(`${base}${path}`)
  const canvas = page.locator('[data-testid=office-view] canvas')
  await canvas.waitFor({ timeout: 60_000 })
  await canvas.scrollIntoViewIfNeeded()
  await page.bringToFront()
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: chosen.slow })
  await page.waitForTimeout(4000) // the first frames compile the shaders
  const drawn = await page.evaluate(
    (ms) =>
      new Promise((resolve, reject) => {
        // A window nobody can see (the screen off, the laptop asleep) draws no frames.
        const late = setTimeout(
          () => reject(new Error('The window stopped drawing: is the screen on?')),
          ms * 3 + 20_000,
        )
        const gaps = []
        const draws = window.__draws
        let first = 0
        let last = 0
        const frame = (now) => {
          if (last) gaps.push(now - last)
          else first = now
          last = now
          if (now - first < ms) requestAnimationFrame(frame)
          else {
            clearTimeout(late)
            const sorted = gaps.toSorted((a, b) => a - b)
            const pick = (q) => sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * q))]
            const view = document.querySelector('[data-testid=office-view] canvas')
            const gl = view.getContext('webgl2')
            const info = gl?.getExtension('WEBGL_debug_renderer_info')
            resolve({
              fps: (gaps.length * 1000) / (last - first),
              median_ms: pick(0.5),
              p95_ms: pick(0.95),
              p99_ms: pick(0.99),
              worst_ms: sorted.at(-1),
              draws_per_frame: (window.__draws - draws) / gaps.length,
              canvas: `${view.width}x${view.height}`,
              window: `${innerWidth}x${innerHeight} at ${devicePixelRatio}`,
              visible: document.visibilityState,
              gpu: info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : 'not given',
            })
          }
        }
        requestAnimationFrame(frame)
      }),
    seconds * 1000,
  )
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 })
  const after = await heap()
  for (const [k, v] of Object.entries(drawn))
    if (typeof v === 'number') drawn[k] = Math.round(v * 10) / 10
  results.push({
    label,
    ...drawn,
    heap_mb: Math.round(after * 10) / 10,
    heap_added_mb: Math.round((after - before) * 10) / 10,
  })
}
await browser.close()
console.log(JSON.stringify({ profile, base, seconds, power, results, errors }, null, 2))
