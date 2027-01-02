import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Trial, seed } from '../test-scenes/r09/e5'
for (const ids of [undefined, ['player2', 'p99', 'b', 'g']]) {
  test('同源改口、在途与晚到回声 ' + (ids?.[0] ?? '默认'), () => {
    const t = new Trial(seed(ids)),
      { me, friend, contact, guest } = t.s
    const id = t.hunt()
    t.talk(id, friend, '夸大')
    t.relay(id, friend, guest, 5, 1)
    const before = structuredClone(t.d.books[me])
    const old = t.send(guest, friend, id)!
    t.talk(id, friend, '如实')
    assert.equal(t.d.mail.length, 1)
    t.deliver(old)
    assert.equal(t.d.books[friend]![0]!.count, 1)
    assert.equal(t.d.books[friend]![0]!.correction?.previous, 3)
    assert.equal(t.d.books[guest]![0]!.count, 3)
    for (const a of [Trial.load(t.save()), t]) {
      a.relay(id, friend, contact, 5, 1)
      assert.equal(a.d.books[contact]![0]!.count, 1)
      assert.equal(a.d.books[contact]![0]!.correction, undefined)
      const fresh = a.send(friend, guest, id)!
      assert.equal(a.d.books[guest]![0]!.count, 3)
      a.deliver(fresh)
      for (let i = 0; i < 100; i++) {
        a.talk(id, friend, '如实')
        a.relay(id, friend, guest, 5, 1)
        a.relay(id, guest, friend, 5, 1)
      }
      for (const p of [guest, friend]) {
        const book = a.d.books[p]!
        assert.equal(book.length, 1)
        assert.equal(book[0]!.count, 1)
        assert.equal(book[0]!.root, me)
        assert.equal(book[0]!.correction?.previous, 3)
      }
      assert.deepEqual(a.d.books[me], before)
      assert.equal(a.d.facts[id]!.count, 1)
      assert.deepEqual(a.s.stock, [id])
    }
  })
  test('听者视角在写入前确定 ' + (ids?.[0] ?? '默认'), () => {
    const t = new Trial(seed(ids)),
      { friend, guest, contact } = t.s
    const talk = (id: number, to: string, role: string) => {
      t.talk(id, to, '如实')
      assert.deepEqual(t.s.lastReply, { id, to, role })
    }
    t.invite(t.hunt(), friend, false, '如期')
    t.advance(1900)
    const meal = t.d.serial
    talk(meal, guest, '初次听闻')
    talk(meal, guest, '曾听闻')
    talk(meal, friend, '当事人')
    t.see(contact, t.d.facts[meal]!, '旁观')
    talk(meal, contact, '目击者')
    const rain = t.rain()
    talk(rain, contact, '初次听闻')
    talk(rain, contact, '曾听闻')
    talk(rain, friend, '目击者')
    talk(rain, guest, '当事人')
    t.d.day += 3650
    t.compact()
    talk(rain, friend, '目击者')
    talk(rain, guest, '曾听闻')
    const forgotten = t.rain()
    t.d.day += 3650
    t.compact()
    talk(forgotten, guest, '已淡忘')
  })
}
test('省略不补全、同日新旧逆序、快照一致', () => {
  const t = new Trial(),
    { me, friend, guest } = t.s,
    id = t.hunt(true)
  const old = t.send(me, friend, id, '夸大')!
  t.talk(id, friend, '隐去地点')
  t.deliver(old)
  const copy = Trial.load(t.save())
  for (const s of [t, copy]) {
    s.relay(id, friend, guest, 5, 1)
    assert.equal(s.d.books[guest]![0]!.place, '')
    assert.equal(s.d.books[guest]![0]!.count, 2)
  }
  assert.deepEqual(copy.s, t.s)
})
