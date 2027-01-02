import { District, origin, newYear } from '../test-scenes/r09/distance'
import { day } from '../test-scenes/r09/calendar'
import assert from 'node:assert/strict'
import { writeFileSync } from 'node:fs'
const rows = []
for (const days of [1, 30, (newYear - origin) / day])
  for (let run = 0; run < 3; run++) {
    let ref
    for (const blocks of [1, 32]) {
      const w = new District(10000)
      if (blocks > 1) w.partition(blocks)
      const t = performance.now()
      let peak = 0
      for (let d = 1; d <= days; d++) {
        const s = performance.now()
        w.advance(origin + d * day)
        peak = Math.max(peak, performance.now() - s)
      }
      const elapsed = performance.now() - t,
        settled = w.stats.settled
      const back = performance.now()
      if (blocks > 1) w.visitBatch(17)
      else w.relocate('石街')
      const returned = performance.now() - back
      const start = performance.now()
      if (blocks > 1) for (let i = 0; i < 32; i++) w.visitBatch(i)
      else {
        w.relocate('邻镇')
        w.relocate('石街')
      }
      const flush = performance.now() - start
      const result = {
        homes: w.data.homes,
        people: w.data.residents.map((p) => [
          p.id,
          p.paid,
          p.meals,
          p.earned,
          p.promises,
        ]),
        facts: w.data.facts,
        fund: w.data.fund,
        visits: w.data.visits,
      }
      if (ref) assert.deepEqual(result, ref)
      else ref = result
      rows.push({
        days,
        run,
        blocks,
        elapsed,
        peak,
        returned,
        flush,
        settled,
        due: w.stats.due,
      })
    }
  }
writeFileSync('artifacts/r09-d24/daily.json', JSON.stringify(rows, null, 2))
