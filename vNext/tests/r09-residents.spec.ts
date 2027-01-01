import test from 'node:test'
import assert from 'node:assert/strict'
import { Village, defaults, people } from '../test-scenes/r09/residents'
const make = (changes: Partial<typeof defaults> = {}) =>
  new Village({ ...defaults, ...changes })
test('ordinary day, shared meal, concurrent conversation, sleep and visit', () => {
  const v = make()
  v.advance(5)
  assert.equal(v.s.actors[0]!.chat, 1)
  assert.equal(v.s.actors[0]!.task?.left, 15)
  assert.equal(v.s.stores.陈家, 6)
  v.advance(1435)
  assert.deepEqual(
    v.s.actors.map((a) => [a.paid, a.meals]),
    [
      [1, 3],
      [1, 3],
      [1, 3],
    ],
  )
  assert.equal(v.s.meeting.arrival, 960)
  assert.equal(v.s.meeting.host, 'zhou')
  assert.ok(v.s.history.some((e) => e.text.includes('未听见')))
  assert.ok(v.s.history.some((e) => e.text.includes('休息')))
  assert.equal(v.s.stores.陈家, 2)
  assert.equal(v.s.clock.action, null)
})
test('same last serving, no duplicate claims, fallback', () => {
  const v = make({ food: 1 })
  assert.deepEqual(
    v.s.actors.map((a) => a.meals),
    [1, 0, 1],
  )
  v.advance(1440)
  assert.equal(v.s.stores.陈家, 0)
  assert.equal(v.s.actors[1]!.meals, 0)
  assert.ok(v.s.actors[1]!.borrowed > 0)
})
test('same invitation, availability, goal and inertia', () => {
  for (const early of [false, true]) {
    const v = make({ early })
    v.advance(60)
    assert.equal(v.s.meeting.reply, early ? '拒绝' : '接受')
  }
  for (const goal of ['读书', '练拳']) {
    const v = make({ goal })
    v.advance(20)
    assert.equal(v.s.actors[0]!.task?.kind, goal)
    v.s.actors[0]!.social = 82
    v.advance(40)
    assert.equal(v.s.actors[0]!.task?.kind, goal)
    assert.equal(v.s.actors[0]!.task?.left, 20)
  }
})
test('notification changes knowledge, never attendance', () => {
  for (const post of ['及时', '迟到', '不通']) {
    const v = make({ ill: true, post }),
      m = v.s.meeting
    v.advance(600)
    assert.equal(m.reply, '接受')
    assert.equal(v.s.actors[0]!.task?.kind, '照料')
    assert.equal(v.s.actors[2]!.task?.kind === '赴约', post !== '及时')
    assert.equal(m.sent, post === '不通' ? 0 : 945)
    assert.equal(m.fact, '待定')
    v.advance(20)
    assert.equal(m.fact, '缺席')
    assert.equal(m.known, post === '及时' ? m.reason : '')
    v.advance(15)
    assert.equal(m.known, post === '不通' ? '' : m.reason)
    assert.equal(m.received, post === '及时' ? 950 : post === '迟到' ? 995 : 0)
    assert.equal(m.fact, '缺席')
    assert.equal(m.arrival, null)
    assert.ok(!v.s.history.some((e) => e.public && e.text.includes('患病')))
  }
})
test('danger suspends only affected worker, validates on return', () => {
  for (const close of [true, false]) {
    const v = make({ alert: true, close })
    v.advance(180)
    const [a, b] = v.s.actors
    assert.equal(a!.paused?.left, 180)
    assert.equal(b!.task?.left, 150)
    v.advance(20)
    assert.equal(a!.paused, null)
    assert.equal(b!.task?.left, 130)
    assert.equal(a!.task?.kind === '工作', !close)
    v.advance(179)
    assert.equal(a!.paid, 0)
    v.advance(1)
    assert.equal(a!.paid, close ? 0 : 1)
  }
})
test('one jump, fractional advances and suspended JSON snapshot agree across midnight', () => {
  for (const options of [
    {},
    { alert: true },
    { alert: true, close: true },
    { ill: true, post: '迟到', food: 1, alert: true },
  ]) {
    const v = make(options),
      w = make(options)
    v.advance(1440)
    for (let i = 0; i < 5760; i++) w.advance(0.25)
    assert.deepEqual(w.s, v.s)
    const a = make(options)
    a.advance(187.5)
    const b = new Village(defaults, JSON.parse(JSON.stringify(a.s)))
    b.advance(1440 - 187.5)
    assert.deepEqual(b.s, v.s)
  }
})

test('all six orders resolve invitations after shifts and consume one serving', () => {
  for (const early of [false, true]) {
    const baseline = make({ early })
    baseline.advance(60)
    const byId = (v: Village) =>
      Object.fromEntries(v.s.actors.map((a) => [a.id, a]))
    for (const order of ['210', '201', '120', '102', '021', '012']) {
      const v = make({ early })
      v.s.actors = [...order].map((i) => v.s.actors[+i]!)
      v.advance(60)
      assert.equal(v.s.meeting.reply, early ? '拒绝' : '接受', order)
      assert.deepEqual(byId(v), byId(baseline))
      assert.equal(
        v.s.history.filter((e) => e.text.includes('喝茶，')).length,
        1,
      )
      const original = [...people]
      try {
        people.splice(0, people.length, ...[...order].map((i) => original[+i]!))
        const hungry = make({ food: 1 })
        hungry.advance(1440)
        assert.equal(hungry.s.stores.陈家, 0)
        assert.equal(byId(hungry).he!.meals, 1)
        assert.equal(byId(hungry).ning!.meals, 0)
      } finally {
        people.splice(0, people.length, ...original)
      }
    }
  }
})
test('care and appointment weights compete without premature cancellation', () => {
  for (const care of [80, 40, 140])
    for (const post of ['及时', '不通', '迟到']) {
      const v = make({ ill: true, post, care })
      const a = v.s.actors[0]!,
        m = v.s.meeting

      v.advance(585)
      assert.equal(a.task?.kind, care === 40 ? '读书' : '照料')
      assert.equal(m.sent, care === 140 && post !== '不通' ? 945 : 0)
      assert.equal(!!m.reason, care === 140)
      v.advance(15)
      assert.equal(a.task?.kind, care === 140 ? '照料' : '赴约')
      assert.equal(m.arrival, care === 140 ? null : 960)
      assert.ok(
        v.s.history.some((e) =>
          e.text.includes(
            '照料 ' + (care === 40 ? 40 : care + 5) + ' / 赴约 115',
          ),
        ),
      )
      assert.equal(m.known, care === 140 && post === '及时' ? m.reason : '')
      v.advance(35)
      assert.equal(m.fact, care === 140 ? '缺席' : '到场')
      if (care !== 140)
        assert.deepEqual(
          [m.sent, m.received, m.known, m.reason],
          [0, 0, '', ''],
        )
    }
})
test('first reunion reveals illness exactly once and preserves prior attendance', () => {
  const options = { food: 1, ill: true }
  const v = make(options)
  const a = v.s.actors[0]!
  v.advance(585)
  assert.equal(a.known, false)
  v.advance(34)
  assert.equal(a.known, false)
  const r = new Village(defaults, JSON.parse(JSON.stringify(v.s)))
  v.advance(1)
  assert.equal(a.known, true)
  assert.equal(a.task?.kind, '照料')
  assert.equal(v.s.meeting.arrival, 960)
  assert.equal(v.s.meeting.reason, '')
  v.advance(820)
  const w = make(options)
  w.advance(1440)
  r.advance(821)
  assert.deepEqual(v.s, w.s)
  assert.deepEqual(r.s, w.s)
  assert.deepEqual(
    v.s.history.filter((e) => e.text.includes('发现')).map((e) => e.at),
    [980],
  )
})
