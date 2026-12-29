import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
const dir = 'artifacts/r05-d/'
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
  const fps = []
  if (!log.some((row) => row.area === id)) {
    await wait(800)
    for (let i = 0; i < 30; i++) {
      await wait(100)
      fps.push(Number((await p.textContent('#metrics')).match(/(\d+) FPS/)[1]))
    }
    console.log(id, 'FPS', fps.slice().sort((a, b) => a - b)[15])
  }
  log.push({ ...stats, fps })
  assert.equal(stats.pointers, 1)
  await at(790, 792)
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
  await p.mouse.click(1150, 445)
  await shot(label + '-path', true)
  await at(1148, 542)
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
  const count = await pick('r02-compact-a')
  await shot('a')
  await press('l')
  await shot('a-off')
  await press('l')
  await go(761, 584, 'a-window', [756, 510])
  await go(440, 599, 'a-bed', [431, 500])
  await go(1168, 708, 'a-chest', [1182, 620])
  await go(1040, 733)
  await go(1168, 708)
  await go(1182, 540)
  await walk([[1182, 590]])
  await shot('a-behind')
  await go(1061, 704, 'a-stool', [1063, 639])
  await go(790, 792)
  await walk([
    [790, 729],
    [900, 729],
    [790, 729],
    [790, 792],
  ])
  await pick('r02-compact-b')
  await shot('b')
  await press('l')
  await shot('b-off')
  await press('l')
  await bed('b')
  await go(790, 792)
  await walk([
    [790, 730],
    [1060, 730],
    [1060, 542],
    [1148, 542],
    [1060, 542],
    [1060, 725],
    [790, 725],
    [790, 792],
  ])
  await go(979, 705, 'b-stool', [981, 635])
  await go(850, 709, 'b-tea', [850, 607])
  await go(730, 705, 'b-left', [732, 640])
  await go(850, 520)
  await walk([[850, 608]])
  await shot('b-behind')
  await go(790, 792)
  assert.equal(await pick('r02-compact-a'), count)
  await shot('a-return')
  await go(1168, 708, null, [1182, 620])
  assert.deepEqual(errors, [])
  console.log('PASS', log.length)
} catch (e) {
  await shot('error', true)
  console.log(await p.textContent('#metrics'), errors)
  throw e
} finally {
  await writeFile(dir + 'walk.json', JSON.stringify(log, null, 2))
  await browser.close()
}
