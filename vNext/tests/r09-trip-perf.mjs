import { chromium } from 'playwright-core'
import fs from 'node:fs'
import assert from 'node:assert/strict'
const b = await chromium.launch({ channel: 'chrome' })
const page = await b.newPage({ viewport: { width: 1366, height: 768 } })
page.on('pageerror', console.error)
const dir = 'artifacts/r09-d24/',
  rows = []
for (const [pop, count, spread, legacy] of [
  [100, 30, false, true],
  [100, 30],
  [100, 10],
  [100, 60],
  [100, 100],
  [100, 100, true],
  [1000, 10],
  [10000, 10],
]) {
  await page.goto(
    'http://127.0.0.1:5174/?d24&bench&pop=' + pop + (legacy ? '&legacy' : ''),
  )
  await page.waitForFunction(
    () => document.querySelector('#d13')?.report().ready,
  )
  const button = (name) =>
    page.getByRole('button', { name, exact: true }).click()
  await button(count + ' 人')
  if (spread) await button('错峰/齐发')
  await page.waitForTimeout(800)
  for (let run = 0; run < 2; run++) {
    await button('重置')
    for (const [x, y, t] of [
      [1510, 714, 2800],
      [150, 714, 5500],
      [1050, 654, 4000],
    ]) {
      await page.mouse.click((x * 768) / 940, (y * 768) / 940)
      await page.waitForTimeout(t)
    }
    const s = await page.evaluate(() => document.querySelector('#d13').report())
    const v = s.samples.sort((a, b) => a - b),
      n = v.length
    assert.equal(s.violations, 0)
    assert.equal(s.started, count)
    const row = {
      pop,
      count,
      legacy: !!legacy,
      run,
      seconds: s.time,
      frames: n,
      p50: v[n >> 1],
      p95: v[Math.floor(0.95 * n)],
      max: v.at(-1),
      active: s.activeFrames / (n + 1),
      arrivals: s.arrivals,
      unique: s.unique,
      peak: s.peak,
      burstMs: s.peakFrame,
      lastStart: s.lastStart,
      spread: s.stagger,
      woken: s.woken,
      due: s.due,
      out: s.boundary,
      back: s.back,
      ...s.stats,
    }
    rows.push(row)
    console.log(count, run, row.arrivals, row.abandon, row.p95)
    fs.writeFileSync(dir + 'perf.json', JSON.stringify(rows, null, 2))
    if (run === 0 && count === 100)
      await page.screenshot({ path: dir + 'crowd.jpg' })
  }
}
await b.close()
