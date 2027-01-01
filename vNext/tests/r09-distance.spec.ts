import test from 'node:test'
import assert from 'node:assert/strict'
import {
  District,
  origin,
  newYear,
  closure,
  releaseGuest,
} from '../test-scenes/r09/distance'
import { day, minute, calendar, limit } from '../test-scenes/r09/calendar'

test('unfinished work, visibility, promise and recycling', () => {
  const w = new District()
  const a = w.ids.get('he')!
  assert.equal(w.progress(a), 90)
  const original = w.save()
  for (let i = 0; i < 8; i++) {
    w.relocate('石街', false)
    assert.equal(w.tier(a), '同镇简化')
    w.relocate('邻镇')
    assert.equal(w.tier(a), '异地休眠')
    w.relocate('石街')
    assert.equal(w.tier(a), '附近活跃')
  }
  assert.equal(w.save(), original)
  w.advance(origin + 149 * minute)
  assert.equal(a.paid, 0)
  w.advance(origin + 150 * minute)
  assert.equal(a.paid, 1)
  const temp = { ...a, temporary: true, ties: [], memories: [] }
  assert.ok(releaseGuest({ ...temp, promises: [] }))
  assert.equal(releaseGuest(temp), false)
  assert.equal(temp.temporary, false)
  assert.deepEqual(temp.promises, ['茶约'])
})
test('mail, journey, snapshot and distinct public knowledge', () => {
  for (const mail of ['及时', '迟到', '失联'] as const) {
    const w = new District(100, mail, 0)
    w.relocate('邻镇')
    w.advance(origin + 120 * minute)
    assert.equal(w.data.known.length, mail === '及时' ? 1 : 0)
    assert.equal(w.stats.woken.size, 1)
    w.advance(origin + 510 * minute)
    const r = District.load(w.save())
    assert.equal(r.ids.get('zhou')!.location, '途中')
    for (const region of ['石街', '邻镇'] as const)
      assert.ok(!r.regions[region].has('zhou'))
    assert.equal(r.regions.途中.size, 1)
    assert.equal(r.ids.get('zhou')!.promises.length, 1)
    r.advance(origin + day)
    r.relocate('邻镇')
    r.relocate('邻镇')
    assert.equal(r.data.visits, 1)
    assert.equal(r.data.known.filter((f) => f.id === 'visit').length, 1)
    assert.equal(
      r.data.known.find((f) => f.id === 'letter')?.at,
      mail === '失联'
        ? undefined
        : origin + (mail === '及时' ? 90 : 690) * minute,
    )
    assert.equal(
      r.ids.get('zhou')!.memories.filter((x) => x === '邻镇重逢').length,
      1,
    )
    assert.equal(r.regions.途中.size, 0)
  }
})
test('remote change reaches family before return, independent day ledger', () => {
  const w = new District()
  w.relocate('邻镇')
  w.advance(closure)
  assert.equal(w.homes.get('陈家')!.money, 120)
  assert.equal(w.ids.get('he')!.job, '记账')
  w.advance(newYear)
  assert.equal(calendar(w.now).era, 22)
  assert.ok(!w.data.known.some((f) => f.id === 'job'))
  w.relocate('石街')
  let he = 0,
    ning = 0,
    stock = 6,
    days = 0
  // Independent daily reference from the first morning until next New Year.
  for (let t = origin; t < newYear; t += day) {
    he += days < 10 ? 6 : 9
    ning += 6
    stock += 2
    stock -= 2
    days++
  }
  const p = w.ids.get('he')!
  assert.equal(p.earned, he)
  assert.equal(p.paid, days)
  assert.equal(p.meals, days + 1)
  assert.equal(w.homes.get('陈家')!.money, he + ning)
  assert.equal(w.homes.get('陈家')!.food, stock)
  assert.ok(w.data.homes.every((h) => h.food >= 0))
  assert.equal(w.homes.get('周家')!.hostMeals, days)
  assert.equal(w.data.known.find((e) => e.id === 'job')!.at, newYear)
  assert.deepEqual(p.memories, ['同饮旧事', '石街茶约已赴', '木坊停业转行'])
  assert.throws(() => w.advance(limit + 1))
})
test('same final state by ID after arbitrary chunks, repeated tiers and in-flight restore', () => {
  for (const time of [origin + 30 * day, newYear]) {
    const single = new District(),
      split = new District()
    for (const w of [single, split]) w.relocate('邻镇')
    single.advance(time)
    split.advance(origin + 500 * minute)
    const r = District.load(split.save())
    for (let t = r.now + 137 * minute; t < time; t += 137 * minute) {
      r.advance(t)
      if (t % day < 137 * minute) {
        r.relocate('邻镇', false)
        r.relocate('邻镇')
      }
    }
    r.advance(time)
    for (const w of [single, r]) {
      w.relocate('石街')
      w.relocate('石街')
    }
    assert.deepEqual(r.data, single.data)
    assert.equal(r.now, single.now)
  }
})
test('cancellation and unaffordable job change do not fabricate facts', () => {
  const w = new District()
  w.ids.get('zhou')!.promises = ['茶约']
  w.ids.get('he')!.ties = []
  w.relocate('邻镇')
  w.advance(closure)
  assert.equal(w.data.visits, 0)
  assert.equal(w.data.known.length, 0)
  assert.equal(w.ids.get('he')!.job, '待工')
})
