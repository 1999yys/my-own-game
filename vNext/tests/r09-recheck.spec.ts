import test from 'node:test'
import assert from 'node:assert/strict'
import { District, releaseGuest, origin } from '../test-scenes/r09/distance'
import { day } from '../test-scenes/r09/calendar'
import { Trip } from '../test-scenes/r09/trip'
import { MapLoader } from '../src/MapLoader'
import { navigate } from '../test-scenes/r08d/path'
import fs from 'node:fs'
const parse = (id: string, file: string) =>
  MapLoader.parse(
    id,
    JSON.parse(fs.readFileSync('test-scenes/r08d/' + file + '.tmj', 'utf8')),
  )
test('旅人保留与家庭库存独立', () => {
  const out = parse('r08-junction', 'world')
  for (const reload of [true, false]) {
    const t = new Trip(
      out,
      parse('r08-inside', 'inside'),
      navigate(out, out.spawn),
      true,
    )
    const w = t.world,
      p = w.ids.get('traveller')!
    for (const id of ['second', 'third']) {
      const v = structuredClone(p)
      v.id = id
      w.ids.set(id, v)
      w.data.residents.push(v)
      w.regions.石街.add(id)
    }
    p.memories.push('同行')
    w.ids.get('second')!.promises.push('再见')
    assert.equal(releaseGuest(p), false)
    assert.equal(releaseGuest(w.ids.get('second')!), false)
    const base = new District(100)
    w.advance(origin + day / 2)
    if (reload) t.load(t.save())
    for (const d of [base, t.world]) {
      d.advance(origin + day)
      d.relocate('邻镇')
      d.advance(origin + day * 2)
      d.relocate('石街')
    }
    assert.deepEqual(t.world.data.homes, base.data.homes)
    assert.deepEqual(t.world.ids.get('traveller')!.memories, ['同行'])
    assert.deepEqual(t.world.ids.get('second')!.promises, ['再见'])
    assert.equal(releaseGuest(t.world.ids.get('third')!), true)
    for (const id of ['traveller', 'second', 'third'])
      assert.equal(t.world.ids.get(id)!.through, t.world.now)
  }
})
test('分批快照跨轮值与转业', () => {
  const w = new District(10000)
  w.partition(32)
  w.visitBatch(17)
  const measure = (fn: () => void) => {
    const s = performance.now()
    fn()
    return performance.now() - s
  }
  let raw = '',
    r!: District
  console.log({
    save: measure(() => {
      raw = w.save()
    }),
    load: measure(() => {
      r = District.load(raw)
    }),
  })
  assert.deepEqual(JSON.parse(r.save()).batching, { count: 32, visible: 17 })
  assert.deepEqual(r.data, w.data)
  let baseline: number | undefined
  for (let a of [w, r]) {
    const advance = measure(() => a.advance(origin + day)),
      count = a.stats.settled
    console.log({ advance, count })
    baseline ??= count
    assert.equal(count, baseline)
    assert.ok(count < 5000)
    const visit = measure(() => a.visitBatch(19))
    console.log({ extra: a.stats.settled - count })
    const early = measure(() => a.advance(origin + day * 8))
    if (a === r) {
      r = District.load(a.save())
      assert.deepEqual(JSON.parse(r.save()).batching, { count: 32, visible: 19 })
      a = r
    }
    const long = early + measure(() => {
      a.relocate('邻镇')
      a.advance(origin + day * 35)
      a.relocate('石街')
    })
    const flush = measure(() => {
      for (let i = 0; i < 32; i++) a.visitBatch(i)
    })
    console.log({ visit, long, flush })
  }
  assert.deepEqual(r.data, w.data)
  assert.equal(r.ids.get('he')!.job, '记账')
})
