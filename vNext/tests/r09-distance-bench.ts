import { writeFileSync, mkdirSync } from 'node:fs'
import { cpus, release, platform } from 'node:os'
import assert from 'node:assert/strict'
import { District, origin, newYear } from '../test-scenes/r09/distance'
import { day } from '../test-scenes/r09/calendar'

const dir = 'artifacts/r09-c5/'
mkdirSync(dir, { recursive: true })
if (!global.gc)
  throw Error('node --expose-gc --import tsx tests/r09-distance-bench.ts')
const heap = () => {
  global.gc!()
  return process.memoryUsage().heapUsed
}
const now = () => performance.now()
function run(pop: number, density: number, until: number) {
  const before = heap()
  let t = now()
  const w = new District(pop, '及时', density)
  w.relocate('邻镇')
  const init = now() - t
  const delta = heap() - before
  const local = w.regions.邻镇.size
  assert.equal(w.ids.size, pop)
  t = now()
  w.advance(until)
  const advance = now() - t
  const { due, woken, decisions, settled, peak } = w.stats
  assert.equal(w.data.visits, 1)
  assert.equal(
    w.ids.get('he')!.job,
    until - origin > 10 * day ? '记账' : '木工',
  )
  assert.equal(
    w.data.known.some((f) => f.id === 'job'),
    false,
  )
  const grants = w.data.homes.filter((h) => h.contracts)
  assert.ok(grants.length > 0)
  assert.equal(
    w.data.fund,
    pop - grants.reduce((n, h) => n + h.members.length, 0),
  )
  t = now()
  const json = w.save()
  const save = now() - t
  t = now()
  const r = District.load(json)
  const load = now() - t
  assert.deepEqual(r.data.known, w.data.known)
  assert.equal(r.clock.queue.length, w.clock.queue.length - w.clock.s.cursor)
  const keys = Array.from(r.ids.keys())
  let hits = 0
  t = now()
  for (let i = 0; i < 10000; i++) if (r.ids.get(keys[(i * 131) % pop]!)) hits++
  const lookup = now() - t
  assert.equal(hits, 10000)
  let count = 0
  t = now()
  for (const id of r.regions.石街) if (r.ids.has(id)) count++
  const region = now() - t
  assert.equal(count, pop - local - 1)
  t = now()
  r.relocate('石街')
  const back = now() - t
  const days = (until - origin) / day
  const a = r.ids.get('he')!
  assert.equal(a.paid, days)
  assert.equal(a.earned, Math.min(days, 10) * 6 + Math.max(0, days - 10) * 9)
  assert.equal(
    r.data.known.some((f) => f.id === 'job'),
    days > 10,
  )
  assert.equal(
    r.data.residents.reduce((n, p) => n + Number(p.through === until), 0),
    pop,
  )
  assert.ok(r.data.homes.every((h) => h.food >= 0))
  return {
    init,
    heapBytes: delta,
    advance,
    save,
    bytes: Buffer.byteLength(json),
    load,
    lookup,
    region,
    back,
    local,
    near: 4,
    remote: pop - local,
    homes: w.homes.size,
    due,
    woken: woken.size,
    decisions,
    settled,
    peak,
    grants: grants.length,
    returnSettled: r.stats.settled,
  }
}
const narrative = new District(100, '迟到')
narrative.relocate('邻镇')
narrative.advance(newYear)
const prior = [...narrative.data.known]
narrative.relocate('石街')
writeFileSync(
  dir + 'timeline.json',
  JSON.stringify(
    {
      facts: narrative.data.facts,
      prior,
      after: narrative.data.known,
      actors: narrative.data.residents.slice(0, 3),
      house: narrative.homes.get('陈家'),
    },
    null,
    2,
  ),
)
const rows = []
for (const [pop, density] of [
  [100, 0.04],
  [1000, 0.04],
  [10000, 0.04],
  [10000, 0.8],
] as const) {
  for (const days of [1, 30, (newYear - origin) / day]) {
    const samples: ReturnType<typeof run>[] = []
    for (let trial = 0; trial < 9; trial++) {
      const x = run(pop, density, origin + days * day)
      if (trial >= 2) samples.push(x)
    }
    const summary = Object.fromEntries(
      (Object.keys(samples[0]!) as (keyof (typeof samples)[number])[]).map(
        (k) => {
          const values = samples.map((s) => s[k]).sort((a, b) => a - b)
          return [k, [values[3], values[6]]]
        },
      ),
    )
    rows.push({ pop, density, days, summary, samples })
    console.log(pop, density, days, summary.advance, summary.back)
  }
}
writeFileSync(
  dir + 'performance.json',
  JSON.stringify(
    {
      cpu: cpus()[0]!.model,
      platform: platform() + release(),
      node: process.version,
      warmup: 2,
      repeats: 7,
      rows,
    },
    null,
    2,
  ),
)
