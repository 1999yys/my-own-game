import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
const dir = 'artifacts/r02-d/'
await mkdir(dir, { recursive: true })
const browser = await chromium.launch({ channel: 'chrome' })
const p = await browser.newPage({ viewport: { width: 1600, height: 900 } })
const errors = [],
  log = []
p.on('pageerror', (e) => errors.push(e.message))
p.on('response', (r) => {
  if (r.status() >= 400) errors.push(r.url())
})
p.setDefaultTimeout(6500)
const wait = (n) => p.waitForTimeout(n),
  press = (k) => p.keyboard.press(k)
async function shot(n, debug = false) {
  if (!debug) await press('F3')
  await wait(130)
  await p.screenshot({ path: dir + n + '.png' })
  if (!debug) await press('F3')
}
async function pick(id) {
  await p.selectOption('#scene-picker', id)
  await p.waitForFunction(
    (id) => JSON.parse(document.querySelector('#metrics').dataset.stats || '{}').area === id,
    id,
  )
  await wait(280)
  const stats = JSON.parse(await p.getAttribute('#metrics', 'data-stats'))
  log.push(stats)
  assert.equal(stats.pointers, 1)
  if (id.startsWith('r02')) await at(790, 792)
  return stats.objects
}
async function at(x, y) {
  await p
    .locator('#metrics')
    .filter({ hasText: 'XY  ' + x.toFixed(1) + ' / ' + y.toFixed(1) })
    .waitFor()
  log.push([x, y])
}
async function go(x, y, n, click = [x, y]) {
  await p.mouse.click(...click)
  await at(x, y)
  if (n) await shot(n)
}
async function boot() {
  await p.goto('http://127.0.0.1:5174/')
  await p.locator('#loading').waitFor({ state: 'hidden' })
  await press('F3')
}
async function bed(label) {
  await p.mouse.click(1192, 445)
  await shot(label + '-path', true)
  await at(1190, 542)
  await shot(label + '-bed')
}
async function walk(points) {
  const xy = async () =>
    (await p.textContent('#metrics'))
      .match(/XY  ([\d.]+) \/ ([\d.]+)/)
      .slice(1)
      .map(Number)
  for (const [x, y] of points) {
    const held = new Set(),
      start = Date.now()
    while (true) {
      const [u, v] = await xy()
      if (Date.now() - start > 4200) throw Error('stuck ' + [u, v] + ' -> ' + [x, y])
      const want = [
        Math.abs(x - u) > (x === 1040 ? 5 : 10) ? (x > u ? 'd' : 'a') : '',
        Math.abs(y - v) > 10 ? (y > v ? 's' : 'w') : '',
      ].filter(Boolean)
      for (const k of held)
        if (!want.includes(k)) {
          await p.keyboard.up(k)
          held.delete(k)
        }
      for (const k of want)
        if (!held.has(k)) {
          await p.keyboard.down(k)
          held.add(k)
        }
      if (!want.length) {
        log.push({ keys: [x, y], actual: [u, v] })
        break
      }
      await wait(12)
    }
  }
}
try {
  await boot()
  await pick('guest-a')
  await shot('guest')
  await go(321, 622, 'guest-bed', [300, 411])
  await go(798, 658, 'guest-table', [760, 518])
  const count = await pick('r02-a')
  await shot('a')
  await press('l')
  await shot('a-off')
  await press('l')
  await go(398, 599, 'a-bed', [390, 500])
  await go(761, 584, 'a-seat', [756, 511])
  await go(1210, 708, 'a-chest', [1224, 620])
  await go(790, 792)
  await go(1224, 540)
  await walk([[1224, 592]])
  await shot('a-behind')
  await go(882, 477, 'a-window', [780, 411])
  await go(960, 535, 'a-light')
  await go(790, 792)
  await walk([
    [790, 730],
    [398, 599],
    [761, 584],
    [1040, 710],
    [1210, 708],
    [790, 730],
    [790, 792],
  ])
  await pick('r02-b')
  await shot('b')
  await press('l')
  await shot('b-off')
  await press('l')
  await bed('b')
  await go(730, 705, 'b-seat', [732, 642])
  await go(386, 515, 'b-chest', [386, 435])
  await go(790, 792)
  await go(850, 709, 'b-front', [850, 607])
  await go(1038, 650, 'b-right')
  await go(850, 520)
  await walk([[850, 612]])
  await shot('b-behind')
  await go(750, 492, 'b-light')
  await go(660, 655, 'b-left')
  await go(790, 792)
  await walk([
    [790, 730],
    [1040, 730],
    [1040, 542],
    [1190, 542],
    [1040, 542],
    [1040, 727],
    [730, 705],
    [640, 705],
    [386, 515],
    [550, 731],
    [790, 731],
    [790, 792],
  ])
  assert.equal(await pick('r02-a'), count)
  await shot('a-return')
  await go(398, 599)
  await p.route('**/test-scenes/r02/b.tmj*', async (route) => {
    const response = await route.fetch(),
      json = await response.json()
    json.layers.find((l) => l.name === 'stool-2').offsetx += 24
    await route.fulfill({ response, json })
  })
  await boot()
  await pick('r02-b')
  await shot('moved')
  await bed('moved')
  await go(991, 705, 'moved-stand', [993, 642])
  await go(790, 792)
  await walk([
    [790, 730],
    [1040, 730],
    [1040, 655],
  ])
  await shot('moved-clearance')
  await walk([
    [1040, 542],
    [1190, 542],
  ])
  await p.unrouteAll()
  await boot()
  await pick('r02-b')
  await go(967, 705, 'restored', [969, 642])
  await pick('street')
  // Isolated seat preview only, never write the modified response to the map.
  await p.route('**/test-scenes/r02/a.tmj*', async (route) => {
    const response = await route.fetch(),
      json = await response.json()
    const group = json.layers.find((l) => l.name === 'stool-2')
    group.objects.find((o) => o.type === 'inspect').type = 'seat'
    await route.fulfill({ response, json })
  })
  await boot()
  await pick('r02-a')
  await go(1103, 704, null, [1105, 640])
  await press('e')
  await shot('seat-preview')
  await go(790, 792)
  await pick('street')
  assert.deepEqual(errors, [])
  console.log('PASS', browser.version())
} catch (e) {
  await p.screenshot({ path: dir + 'issue-' + Date.now() + '.png' })
  console.log(await p.textContent('#loading'), await p.textContent('#metrics'), errors)
  throw e
} finally {
  await writeFile(
    dir + 'run.json',
    JSON.stringify({ chrome: browser.version(), log, errors }, null, 2),
  )
  await browser.close()
}
