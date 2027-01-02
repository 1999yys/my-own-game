import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { MapLoader } from '../src/MapLoader'
import { navigate } from '../test-scenes/r08d/path'
import { Trip, street, room } from '../test-scenes/r09/trip'
import { Book } from '../test-scenes/r09/traffic'
const parse = (id: string, file: string) =>
  MapLoader.parse(
    id,
    JSON.parse(fs.readFileSync('test-scenes/r08d/' + file + '.tmj', 'utf8')),
  )
const out = parse(street, 'world'),
  inside = parse(room, 'inside')
const trip = () => new Trip(out, inside, navigate(out, out.spawn))
const away = { x: 350, y: 690 }
test('同身份跨界，分段、提前抵达和两次恢复一致', () => {
  const cases: unknown[] = []
  for (const mode of ['跟随', '提前', '离开', '恢复']) {
    const t = trip()
    for (let i = 0; i < 400; i++) {
      const at =
        mode === '跟随'
          ? t.state.where
          : mode === '提前'
            ? room
            : mode === '离开' && (i < 60 || i > 185)
              ? t.state.where
              : ''
      const p = mode === '跟随' ? { x: t.a.x + 150, y: t.a.y } : away
      if (mode === '恢复' && (i === 63 || i === 180)) t.load(t.save())
      t.advance(100, at, p)
    }
    assert.equal(t.state.uses, 1, t.state.events.join(' '))
    assert.ok(t.state.done)
    assert.equal(t.state.arrivals, 2)
    assert.equal(t.book.slots.size, 0)
    const row = { id: t.a.id, events: t.state.events, x: t.a.x, y: t.a.y }
    if (cases.length) assert.deepEqual(row, cases[0])
    cases.push(row)
  }
  console.log(cases[0])
})
test('过路人改道、无返家与残留', () => {
  const t = trip()
  t.reset(true)
  t.advance(2000, street, away)
  t.divert()
  t.advance(30000, '', away)
  assert.ok(t.state.done)
  assert.equal(t.world.ids.get(t.a.id)?.home, '')
  assert.equal(t.book.slots.size, 0)
})
test('门口封锁与解除', () => {
  for (const duration of [2000, 11000]) {
    const t = trip()
    t.advance(15000, '', away)
    t.advance(duration, room, { x: 790, y: 779 })
    assert.match(t.state.reason,/门口有人/)
    t.advance(23000, '', away)
    assert.equal(t.state.done, duration === 2000)
    assert.equal(t.state.fail, duration === 11000)
    assert.equal(t.book.slots.size, 0)
  }
})
test('空座站位被挡，另选或等待', () => {
  const t = trip()
  const seat = t.seats[0]!
  const b = new Book()
  assert.ok(!b.available(seat, [seat.stand]))
  t.advance(18500, room, seat.stand)
  assert.equal(t.ticket?.slot.uid, t.seats[1]!.uid)
})

test('暂停不推进，分段、快进与读档后不重结',()=>{
 const t=trip()
 t.advance(0,street,away)
 assert.equal(t.time,0)
 for(const n of [175,1199,15111])t.advance(n,'',away)
 assert.ok(t.ticket&&!t.ticket.using)
 const raw=t.save()
 t.advance(12000,'',away)
 const events=[...t.state.events]
 for(let i=0;i<3;i++){
 t.load(raw)
 for(let j=0;j<300;j++)t.advance(40,'',away)
 assert.deepEqual(t.state.events,events)
 assert.equal(t.state.uses,1)
 assert.ok(!t.ticket)
 }
})
test('预约后阻挡站位，改选并释放旧凭据',()=>{
 const t=trip()
 t.advance(16200,'',away)
 const first=t.ticket!
 t.advance(2500,room,first.slot.stand)
 assert.ok(t.ticket?.using)
 assert.notEqual(t.ticket?.slot.uid,first.slot.uid)
 assert.ok(!t.book.release(first))
})
