import { chromium } from 'playwright-core'
import fs from 'node:fs'
import assert from 'node:assert/strict'
const b = await chromium.launch({ channel: 'chrome' })
const page = await b.newPage({ viewport: { width: 1366, height: 768 } })
const dir = 'artifacts/r09-d24/recheck/'
fs.mkdirSync(dir, { recursive: true })
const btn = (name) => page.getByRole('button', { name, exact: true }).click()
try {
  await page.goto('http://127.0.0.1:5174/?d24&bench&pop=100')
  await page.waitForFunction(
    () => document.querySelector('#d13')?.report().ready,
  )
  for (const [n, r] of [
    [100, 1],
    [30, 1],
    [60, 1],
    [100, 2],
  ]) {
    await btn(n + ' 人')
    if (
      (await page.evaluate(
        () => document.querySelector('#d13').report().stagger,
      )) !==
      (n === 100)
    )
      await btn('错峰/齐发')
    await page.waitForTimeout(800)
    await btn('重置')
    const samples = page.evaluate(async () => {
      const get = () => document.querySelector('#d13').report()
      const rows = [],
        slow = {},
        max = {},
        last = {}
      let mark = 0
      for (let second = 1; second <= 60; second++) {
        while (get().time < second) await new Promise((r) => setTimeout(r, 75))
        const s = get()
        let moving = 0
        for (const a of s.people) {
          const prev = last[a.id]
          if (prev && Math.hypot(prev.x - a.x, prev.y - a.y) > 2) {
            moving++
            slow[a.id] = 0
          } else slow[a.id] = (slow[a.id] ?? 0) + 1
          max[a.id] = Math.max(max[a.id] ?? 0, slow[a.id])
          last[a.id] = a
        }
        if (![12, 25, 42, 60].includes(second)) continue
        const times = s.samples.slice(mark).sort((a, b) => a - b)
        mark = s.samples.length
        rows.push({
          second,
          moving,
          still: s.people.length - moving,
          invalid: s.violations,
          arrivals: s.arrivals,
          east: s.east,
          west: s.west,
          timeout: s.stats.abandon,
          recovered: s.recovered,
          longest: s.stats.longest,
          plans: s.stats.plans,
          p95: times[Math.floor(times.length * 0.95)],
          peak: times.at(-1),
          stuck: s.people.filter((a) => slow[a.id] >= 5),
          maxStill: Math.max(...Object.values(max)),
        })
      }
      return rows
    })
    for (const [x, y, t] of [
      [1510, 714, 2800],
      [150, 714, 5500],
      [1050, 654, 4000],
    ]) {
      await page.mouse.click((x * 768) / 940, (y * 768) / 940)
      await page.waitForTimeout(t)
    }
    const rows = await samples
    fs.writeFileSync(dir + n + '-' + r + '.json', JSON.stringify(rows, null, 2))
    console.log(
      n,
      r,
      rows.map((a) => [a.moving, a.arrivals, a.timeout, a.recovered]),
    )
    check(rows)
  }
  await btn('窄口')
  await btn('堵口')
  await page.waitForTimeout(5600)
  const get = () => page.evaluate(() => document.querySelector('#d13').report())
  const first = await get()
  await page.keyboard.down('d')
  await page.waitForTimeout(1250)
  await page.keyboard.up('d')
  await page.waitForTimeout(4300)
  const last = await get()
  assert.ok(first.stats.longest > 1 && first.passed === 0 && last.passed === 2)
  fs.writeFileSync(
    dir + 'gate.json',
    JSON.stringify([first.people, last.passed, last.stats]),
  )
} finally {
  await b.close()
}

function check(rows) {
  assert.ok(rows.every((a) => a.invalid === 0))
  assert.ok(rows[3].east > rows[2].east && rows[3].west > rows[2].west)
  assert.ok(rows[3].moving > 0 && (!rows[2].timeout || rows[3].recovered > 0))
}
