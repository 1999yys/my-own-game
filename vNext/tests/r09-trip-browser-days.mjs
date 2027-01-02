import { chromium } from 'playwright-core'
import fs from 'node:fs'
const b = await chromium.launch({ channel: 'chrome' }),
  p = await b.newPage({ viewport: { width: 1366, height: 768 } })
await p.goto('http://127.0.0.1:5174/?d24')
await p.waitForFunction(() => document.querySelector('#d24')?.report().ready)
const rows = await p.evaluate(async () => {
  const { District, origin } = await import('/test-scenes/r09/distance.ts')
  const { day } = await import('/test-scenes/r09/calendar.ts')
  const frame = () =>
    new Promise((r) => requestAnimationFrame(() => r(performance.now())))
  const result = []
  for (const span of [1, 30, 234])
    for (const blocks of [1, 32]) {
      const w = new District(10000)
      if (blocks > 1) w.partition()
      await frame()
      let last = await frame(),
        peak = 0,
        cost = 0
      for (let i = 0; i < span; i += 10) {
        let t = performance.now()
        w.advance(origin + day * Math.min(span, i + 10))
        cost += performance.now() - t
        const now = await frame()
        peak = Math.max(peak, now - last)
        last = now
      }
      const t = performance.now()
      if (blocks > 1) w.visitBatch(17)
      else w.relocate('石街')
      const back = performance.now() - t
      result.push({
        span,
        blocks,
        cost,
        peak,
        back,
        backFrame: (await frame()) - last,
      })
    }
  return result
})
console.table(rows)
fs.writeFileSync(
  'artifacts/r09-d24/browser-days.json',
  JSON.stringify(rows, null, 2),
)
await b.close()
