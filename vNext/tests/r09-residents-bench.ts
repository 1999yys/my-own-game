import { Village, defaults, stamp } from '../test-scenes/r09/residents'
import { mkdirSync, writeFileSync } from 'node:fs'
const dir = 'artifacts/r09-c234/'
mkdirSync(dir, { recursive: true })
const results = []
for (const options of [
  {},
  { ill: true },
  { ill: true, post: '不通' },
  { ill: true, post: '迟到' },
  { food: 1 },
  { alert: true },
  { alert: true, close: true },
  { early: true },
  { goal: '练拳' },
]) {
  const times = []
  const config = { ...defaults, ...options }
  const v = new Village(config)
  v.advance(1440)
  for (let n = 0; n < 330; n++) {
    const run = new Village(config)
    const t = performance.now()
    run.advance(1440)
    if (n >= 30) times.push(performance.now() - t)
  }
  times.sort((a, b) => a - b)
  const { decisions, meeting, history, stores } = v.s
  const result = { options, decisions, median: times[150], p95: times[284] }
  console.log(JSON.stringify(result))
  results.push({
    ...result,
    meeting,
    stores,
    timeline: history.map((e) => stamp(e.at) + ' ' + e.text),
  })
}
writeFileSync(dir + 'results.json', JSON.stringify(results, null, 2))
