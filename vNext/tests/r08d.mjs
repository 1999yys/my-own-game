import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'
const supplement = process.argv.includes('--supplement')
const dir = 'artifacts/r08-d/' + (supplement ? 'supplement/' : '')
mkdirSync(dir, { recursive: true })
const browser = await chromium.launch({ channel: 'chrome' })
const p = await browser.newPage({ viewport: { width: 1600, height: 900 } })
p.setDefaultTimeout(10500)
const errors = [],
  ready = []
p.on('pageerror', (e) => {
  errors.push(e.message)
  console.error(e.message)
})
const wait = (n) => p.waitForTimeout(n),
  key = (k) => p.keyboard.press(k)
const shot = async (n) => {
  await key('F3')
  await wait(200)
  await p.screenshot({ path: dir + n + '.png' })
  await key('F3')
}
const at = (x, y) =>
  p.waitForFunction(
    ([x, y]) => {
      const [a, b] = pos()
      return Math.hypot(x - a, y - b) < 3
    },
    [x, y],
  )
const drive = async (k, v) => {
  await p.keyboard.down(k)
  await p.waitForFunction(
    ([k, v]) => ('ds'.includes(k) ? 1 : -1) * (pos()['ad'.includes(k) ? 0 : 1] - v) >= 0,
    [k, v],
  )
  await p.keyboard.up(k)
}
async function click(x, y) {
  await wait(450)
  const [, , a, b] = await p.evaluate(() => pos())
  await p.mouse.click(x - a + 800, y - b + 450)
}
async function change(id, act) {
  const t = Date.now()
  await act()
  await p.waitForFunction(
    (id) => document.querySelector('#metrics').textContent.startsWith(id + ' '),
    id,
  )
  ready.push([id, Date.now() - t])
  await wait(300)
}
const road = 'r08-junction',
  house = 'r08-inside'
try {
  await p.goto('http://127.0.0.1:5174/')
  await p.locator('#loading').waitFor({ state: 'hidden' })
  await key('F3')
  await p.evaluate(() => {
    window.pos = () =>
      [
        ...document
          .querySelector('#metrics')
          .textContent.matchAll(/(?:XY|CAM) +([\d.]+) \/ ([\d.]+)/g),
      ].flatMap((m) => [+m[1], +m[2]])
    window.samples = []
    window.times = []
    window.run = 0
    window.addEventListener('junction-sample', (e) =>
      samples.push({ ...e.detail, t: performance.now(), heap: performance.memory.usedJSHeapSize }),
    )
    let prev = 0
    function loop(t) {
      if (run) times.push([run, ...pos().slice(0, 2), t - prev, t])
      prev = t
      requestAnimationFrame(loop)
    }
    requestAnimationFrame(loop)
  })
  await change(road, () => p.selectOption('#scene-picker', road))
  if (supplement) {
    const requests = []
    const tracking = new Map(), marks = {}
    for (const event of ['requestfinished','requestfailed']) p.on(event, req => {
      const row = tracking.get(req)
      if (row) {
        row.result = req.failure()?.errorText ?? event
        row.end = Date.now()
        tracking.delete(req)
      }
    })
    let delay = 0
    await p.route('**/r08d/*.webp', async (route) => {
      const row = { url: route.request().url().split('/').pop(), delay, start: Date.now() }
      requests.push(row)
      tracking.set(route.request(),row)
      if (delay) await wait(delay)
      row.actual = Date.now() - row.start
      await route.continue().catch(() => {})
    })
    const go = async (x, y, u = x, v = y) => {
      await click(x, y)
      await at(u, v)
    }
    await go(1250, 2020)
    await go(1250, 1625)
    await p.screenshot({path:dir+'arrival.png'})
    await shot('around')
    await go(1250, 1905)
    await go(1250, 2020)
    await drive('d', 1810)
    await drive('w', 760)
    await go(2420, 530)
    await p.keyboard.down('w')
    await wait(750)
    await p.keyboard.up('w')
    await click(2420, 400)
    await wait(650)
    assert.ok(await p.evaluate(() => pos()[1] > 472))
    await shot('wall')
    await go(2170, 385, 2170, 506)
    await change(house, () => key('e'))
    await go(790, 805, 790, 779)
    await change(road, () => key('e'))
    await at(2170, 530)
    await shot('porch')
    await go(1820, 810)
    await drive('s', 2020)
    await drive('a', 660)
    await wait(600)
    await p.evaluate(() => {
      window.audit = { blank: 0, duplicate: 0, frames: 0, full: 0, peak: 0 }
      window.run = 1
      function check() {
        const [, , x, y] = pos(),
          live = samples.at(-1).resident
        if (run && x && y) {
          audit.frames++
          audit.peak = Math.max(audit.peak, live.length)
          if (live.length === 6) audit.full++
          if (new Set(live).size !== live.length) audit.duplicate++
          for (let i = 0; i < 6; i++)
            if (
              Math.abs((i % 3) * 1320 + 660 - x) < 1460 &&
              Math.abs(Math.floor(i / 3) * 1316 + 658 - y) < 1108 &&
              !live.includes(i)
            )
              audit.blank++
        }
        requestAnimationFrame(check)
      }
      check()
    })
    delay = 650
    await drive('d', 3050)
    await drive('a', 1820)
    await drive('w', 550)
    await wait(450)
    await drive('s', 2020)
    await drive('a', 1150)
    delay = 2200
    await drive('d', 1550)
    marks.turn = Date.now()
    await drive('a', 1240)
    await wait(180)
    await drive('d', 1540)
    await p.evaluate(() => (window.run = 0))
    await change(house, () => p.selectOption('#scene-picker', house))
    marks.exited = Date.now()
    delay = 0
    await change(road, () => p.selectOption('#scene-picker', road))
    await wait(2600)
    await shot('reenter')
    await change(house, () => p.selectOption('#scene-picker', house))
    const data = await p.evaluate(() => ({ audit, samples, times }))
    writeFileSync(dir + 'stress.json', JSON.stringify({ ...data, requests, ready, marks }))
    console.log(
      data.audit,
      requests.map((o) => o.url + ' ' + o.actual),
    )
    assert.equal(data.samples.at(-1).exclusive.length, 0)
    assert.equal(tracking.size,0)
    assert.ok(requests.some(r=>r.start < marks.turn && r.start+r.actual > marks.turn))
    assert.ok(requests.some(r=>r.start > marks.turn && r.start < marks.exited && r.start+r.actual > marks.exited))
    assert.equal(data.audit.blank, 0)
    assert.equal(data.audit.duplicate, 0)
    assert.ok(requests.some((o) => o.delay === 2200))
    assert.deepEqual(errors, [])
    console.log('PASS')
  } else {
    await shot('west')
    await click(1440, 2020)
    await at(1440, 2020)
    await click(1840, 2020)
    await wait(120)
    await click(1250, 2020)
    await drive('a', 1200)
    await drive('d', 1620)
    await shot('fork')
    await drive('a', 1260)
    await drive('d', 1810)
    await drive('w', 1300)
    await shot('north')
    await drive('w', 760)
    await click(2170, 385)
    await at(2170, 506)
    await shot('door')
    for (let i = 0; i < 2; i++) {
      assert.ok(await p.evaluate(() => !samples.at(-1).resident.includes(3)))
      await change(house, () => (i ? key('e') : p.locator('#use').click()))
      await click(840, 655)
      await at(840, 655)
      if (!i) await shot('inside')
      await click(790, 805)
      await at(790, 779)
      await change(road, () => (i ? p.locator('#use').click() : key('e')))
      await at(2170, 530)
      if (!i) await shot('return')
    }
    for (const [x, y] of [
      [1850, 820],
      [1820, 1070],
      [1820, 1320],
      [1820, 1570],
      [1780, 1820],
      [1570, 2020],
      [920, 2020],
      [660, 2020],
    ]) {
      await click(x, y)
      await at(x, y)
    }
    await shot('back')
    for (let i = 1; i <= 3; i++) {
      await p.evaluate((n) => (window.run = n), i)
      await drive('d', 3400)
      await drive('a', 1820)
      await drive('w', 550)
      await drive('s', 2020)
      await drive('a', 660)
      await p.evaluate(() => (window.run = 0))
      console.log('round', i)
    }
    await change('street', () => p.selectOption('#scene-picker', 'street'))
    const { samples, times } = await p.evaluate(() => ({ samples, times }))
    const groups = { normal: [], horizontal: [], vertical: [] }
    for (const [, x, y, d] of times)
      groups[
        Math.abs(y - 1316) < 140
          ? 'vertical'
          : Math.min(Math.abs(x - 1320), Math.abs(x - 2640)) < 140
            ? 'horizontal'
            : 'normal'
      ].push(d)
    const stats = Object.fromEntries(
      Object.entries(groups).map(([k, a]) => {
        a.sort((x, y) => x - y)
        return [
          k,
          [a.length, ...[0.5, 0.95, 1].map((q) => +a[Math.ceil(a.length * q) - 1].toFixed(2))],
        ]
      }),
    )
    writeFileSync(dir + 'report.json', JSON.stringify({ ready, stats, samples, times }))
    console.log(ready, stats)
    assert.deepEqual(errors, [])
    assert.equal(samples.at(-1).exclusive.length, 0)
    console.log('PASS')
  }
} catch (e) {
  console.log(await p.locator('#metrics').textContent())
  await p.screenshot({ path: dir + 'error.png' })
  throw e
} finally {
  await browser.close()
}
