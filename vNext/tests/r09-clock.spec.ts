import { WorldClock, type State } from '../test-scenes/r09/world-clock'
import test from 'node:test'
import assert from 'node:assert/strict'
import { sample, start, until } from '../test-scenes/r09/clock-sample'
import {
  calendar,
  minute,
  day,
  months,
  limit,
  terms,
} from '../test-scenes/r09/calendar'

test('real time ratios, pauses, fractional steps and rate changes', () => {
  for (const hz of [24, 30, 60, 144])
    for (const ratio of [10, 15]) {
      const c = sample()
      for (let i = 0; i < hz * 60; i++) c.tick(1000 / hz, ratio, 1)
      assert.equal(c.s.now, start + ratio * minute)
    }
  const c = sample()
  for (let i = 0; i < 1000; i++) c.tick(0.1, 15, 0.5)
  c.tick(50000, 15, 0)
  c.tick(100, 10, 3)
  assert.equal(c.s.now, start + 3750)
})
test('calendar boundaries and historical anchors', () => {
  for (const m of months) {
    assert.equal(calendar(m.start * day).date, 1)
    assert.equal(calendar((m.start + m.length) * day - 1).date, m.length)
  }
  // Julian day numbers and sexagenary day indices (甲子 = 0).
  for (const [year, month, date, index] of [
    [1477, 10, 7, 1],
    [1483, 4, 13, 35],
    [1485, 1, 17, 20],
    [1485, 5, 25, 28],
  ] as const) {
    const a = Math.floor((14 - month) / 12),
      y = year + 4800 - a
    const j =
      date +
      Math.floor((153 * (month + 12 * a - 3) + 2) / 5) +
      365 * y +
      Math.floor(y / 4) -
      32083
    assert.equal((j + 49) % 60, index)
  }
  assert.equal(calendar(128 * day).leap, true)
  assert.equal(calendar(128 * day).month, 4)
  const ny = months.find((m) => m.era === 22)!.start * day
  assert.equal(calendar(ny - 1).era, 21)
  assert.equal(calendar(ny).era, 22)
  assert.equal(calendar(ny - 1).branch, '子')
  assert.equal(calendar(ny).branch, '子')
  assert.equal(calendar(348 * day).year, 1485)
  assert.equal(calendar(349 * day).year, 1486)
  assert.throws(() => calendar(limit + 1))
  const c = sample()
  c.advance(limit)
  assert.equal(c.s.now, limit)
  assert.equal(c.s.log.filter((e) => e.label === '端午挂艾').length, 2)
  assert.equal(c.s.log.find((e) => e.label === '清明')?.at, terms[1]! * day)
  assert.ok(!c.start('等待', minute))
})
test('snapshot on interruption, no double payout, stable ties', () => {
  for (const at of [75, 120]) {
    const c = sample(undefined, at)
    c.s.flags.fire = 'on'
    assert.ok(c.start('练武', 120 * minute))
    assert.ok(!c.start('练武', 120 * minute))
    c.tick(6000, 15, 1)
    assert.equal(c.s.now, start + at * minute)
    assert.equal(c.s.action?.left, (120 - at) * minute)
    assert.equal(c.s.counts.练武, undefined)
    assert.deepEqual(
      c.s.log.map((e) => e.id),
      ['notice', 'visitor', 'news', 'fire'],
    )
    const restored = sample(JSON.parse(JSON.stringify(c.s)), at)
    assert.ok(restored.resolve(15 * minute, true))
    assert.ok(!restored.resolve(15 * minute, true))
    if (at === 75) restored.tick(5000, 15, 3)
    assert.equal(restored.s.now, start + 135 * minute)
    assert.equal(restored.s.counts.练武, 1)
    assert.ok(c.resolve(0, false))
    c.advance(day)
    assert.equal(c.s.counts.练武, undefined)
  }
})
test('one jump, chunks and snapshot replay agree', () => {
  const c = sample(),
    d = sample()
  for (const x of [c, d]) x.start('练武', 120 * minute)
  c.advance(385 * day)
  for (let i = 0; i < 385 * 24; i++) d.advance(60 * minute)
  assert.deepEqual(c.s, d.s)
  const r = sample()
  r.start('练武', 120 * minute)
  r.advance(45 * minute)
  const t = sample(JSON.parse(JSON.stringify(r.s)))
  t.advance(385 * day - 45 * minute)
  assert.deepEqual(t.s, c.s)
  assert.equal(new Set(c.s.log.map((e) => e.id)).size, c.s.log.length)
})
test('wait targets midnight, resolve during wait, fast time exclusive', () => {
  const c = sample()
  c.s.flags.fire = 'on'
  c.start('等待', until(start, 660))
  c.tick(5000, 15, 1)
  c.resolve(15 * minute, true)
  c.tick(5000, 15, 1)
  assert.equal(c.s.now, start + 120 * minute)
  assert.equal(until(c.s.now, 0), 780 * minute)
  const d = sample()
  d.start('练武', 120 * minute)
  d.tick(4000, 15, 1)
  assert.equal(d.s.now, start + 120 * minute)
  assert.equal(d.s.counts.练武, 1)
})


function interrupted(end = 135, state?: State) {
  const events = [75, 80].map(at => ({
    id: String(at), at: at * minute, place: '附近', label: '意外',
  }))
  const c = new WorldClock(events, end * minute, (_, s) => { s.blocked = true }, state)
  if (!state) {
    c.start('练武', 120 * minute)
    c.advance(120 * minute)
  }
  return c
}

test('nested handling survives reload, resumes once and can abandon', () => {
  const c = interrupted()
  assert.ok(c.resolve(15 * minute, true))
  assert.equal(c.s.now, 80 * minute)
  assert.equal(c.s.log.length, 2)
  const r = interrupted(135, JSON.parse(JSON.stringify(c.s)))
  assert.ok(r.resolve(0, true))
  assert.equal(r.s.now, 90 * minute)
  assert.deepEqual(r.s.log.slice(2).map(e => e.at / minute), [80, 90])
  assert.equal(r.s.action?.left, 45 * minute)
  assert.ok(!r.resolve(0, true))
  r.advance(day)
  assert.equal(r.s.log.at(-1)?.at, 135 * minute)
  assert.equal(r.s.counts.练武, 1)
  assert.equal(new Set(r.s.log.map(e => e.id)).size, r.s.log.length)
  assert.ok(c.resolve(0, false))
  assert.equal(c.s.now, 90 * minute)
  assert.equal(c.s.action, null)
  c.advance(day)
  assert.equal(c.s.counts.练武, undefined)
})

test('reject impossible resume atomically including outstanding costs', () => {
  const c = interrupted(134)
  const before = structuredClone(c.s)
  assert.equal(c.resolve(15 * minute, true), false)
  assert.deepEqual(c.s, before)
  assert.ok(c.resolve(14 * minute, true))
  assert.equal(c.resolve(minute, true), false)
  assert.ok(c.resolve(0, true))
  c.advance(day)
  assert.equal(c.s.counts.练武, 1)
  const w = interrupted(120)
  w.s.action!.kind = '等待'
  w.resolve(15 * minute, true)
  w.resolve(5 * minute, true)
  assert.equal(w.s.now, 95 * minute)
  assert.equal(w.s.action?.left, 25 * minute)
  w.advance(day)
  assert.equal(w.s.counts.等待, 1)
})
