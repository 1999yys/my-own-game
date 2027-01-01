import { sample } from '../test-scenes/r09/clock-sample'
import { day, minute, months } from '../test-scenes/r09/calendar'
import { writeFileSync, mkdirSync } from 'node:fs'
const dir = 'artifacts/r09-c1/'
mkdirSync(dir, { recursive: true })
const c = sample()
c.s.flags.fire = 'on'
c.start('练武', 120 * minute)
c.advance(day)
c.resolve(15 * minute, true)
c.advance(45 * minute)
const perf = [
  1,
  months[0]!.length,
  months.find((m) => m.era === 22)!.start,
].map((days) => {
  const times: number[] = []
  let events = 0,
    visited = 0
  for (let n = 0; n < 550; n++) {
    const clock = sample()
    const cursor = clock.s.cursor
    const t = performance.now()
    clock.advance(days * day)
    if (n >= 50) times.push(performance.now() - t)
    events = clock.s.log.length
    visited = clock.s.cursor - cursor
  }
  times.sort((a, b) => a - b)
  return { days, visited, events, medianMs: times[250], p95Ms: times[474] }
})
console.table(perf)
writeFileSync(
  dir + 'bench.json',
  JSON.stringify({ node: process.version, perf, timeline: c.s.log }, null, 2),
)
