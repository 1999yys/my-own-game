import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Trial, seed } from '../test-scenes/r09/e5'
import { words } from '../test-scenes/r09/e5-ledger'
import { year } from '../test-scenes/r09/e5-scale'
test('同类事实生成话题，库存不随说法改变', () => {
  const t = new Trial(),
    { me, friend, guest } = t.s
  const a = t.hunt(),
    b = t.hunt(true)
  t.advance(1440)
  assert.equal(words(t.d.facts[b]!, 1), '昨天在溪口猎到了两只野兔')
  t.talk(a, friend, '夸大')
  assert.equal(t.d.books[friend]![0]!.count, 3)
  assert.equal(t.d.facts[a]!.count, 1)
  assert.deepEqual(t.s.stock, [a, b])
  t.advance(5 * 1440)
  assert.equal(t.find(me, '', true).length, 0)
  assert.equal(t.find(me, '南山')[0]!.id, a)
  t.s.stock = [b]
  t.invite(a, friend, true, '如期')
  t.invite(a, guest, false, '如期')
  assert.equal(t.d.vows.length, 0)
  t.invite(a, friend, false, '如期')
  t.invite(a, friend, false, '如期')
  assert.equal(t.d.vows.length, 1)
  for (let i = 0; i < 20; i++) t.gift(friend)
  assert.equal(t.confide(friend), false)
  assert.equal(t.bond(friend, me).time, -2)
  assert.notEqual(t.bond(friend, me).trust, t.bond(me, friend).trust)
})
for (const ids of [undefined, ['x', 'y', 'z', 'w']]) {
  test('立约与在途读档、分段抵达 ' + ids?.[0], () => {
    for (const mode of ['如期', '照料', '爽约']) {
      const t = new Trial(seed(ids)),
        { friend, me } = t.s
      t.invite(t.hunt(), friend, false, mode)
      let r = Trial.load(t.save())
      t.advance(1900)
      r.advance(1880)
      const v = r.d.vows[0]!
      assert.equal(v.result, mode === '如期' ? '到场' : '缺席')
      assert.equal(v.notice, '')
      if (mode === '照料') assert.ok(r.s.plans[v.id]!.at)
      r = Trial.load(r.save())
      r.advance(20)
      assert.deepEqual(r.s, t.s)
      assert.equal(t.d.vows[0]!.notice, mode === '照料' ? '同住家人患病' : '')
      if (mode === '爽约') {
        t.excuse(friend, false)
        assert.match(t.s.notes.at(-1)!, /尚无旁证/)
        t.excuse(friend, true)
        t.excuse(friend, true)
        assert.equal(t.bond(me, friend).time, -2)
        assert.equal(t.bond(me, friend).like, 1)
        assert.equal(t.bond(me, friend).trust, 4)
      }
    }
  })
  test('所知上限、转述循环与保密 ' + ids?.[0], () => {
    const t = new Trial(seed(ids)),
      { me, guest, friend, contact } = t.s
    const a = t.hunt()
    t.talk(a, friend, '隐去地点')
    t.relay(a, friend, guest, 5, 1)
    assert.equal(t.d.books[guest]![0]!.place, '')
    const b = t.hunt(true)
    t.talk(b, contact, '如实')
    t.secret(b, contact)
    t.relay(b, contact, guest, 5, 5)
    assert.equal(t.d.books[guest]!.length, 1)
    t.relay(b, contact, guest, 5, 1)
    assert.equal(t.s.knownLeaks.length, 0)
    t.relay(b, guest, contact, 5, 1)
    assert.equal(t.d.books[contact]!.length, 1)
    t.discover(b)
    t.discover(b)
    assert.equal(t.bond(me, contact).secret, -1)
    assert.equal(t.d.books[guest]!.length, 2)
  })
}
test('旧物与保留旅人，归纳和十年重逢', () => {
  const t = new Trial(),
    { me, guest, friend } = t.s
  const id = t.rain(),
    key = '伞-' + id
  assert.equal(t.s.visitor.temporary, false)
  assert.equal(t.recall(key, me)?.id, id)
  assert.equal(t.recall('同款', me), undefined)
  t.d.items[key]!.owner = friend
  const r = Trial.load(t.save())
  for (const a of [t, r]) {
    a.d.day += 3650
    a.compact()
    assert.equal(a.recall(key, me), undefined)
    assert.equal(a.recall(key, friend)?.view, '看见相助')
    assert.equal(a.find(guest).length, 0)
    assert.equal(a.find(me).length, 1)
  }
  assert.deepEqual(t.s, r.s)
})
test('日常可归纳、消息在途与关键引用', () => {
  const t = new Trial()
  year(t, 100, 1)
  const r = Trial.load(t.save())
  for (const a of [t, r]) {
    a.deliver()
    a.compact()
    a.compact()
    assert.equal(
      Object.values(a.d.impressions).reduce((x, y) => x + y),
      800,
    )
    assert.equal(a.index.size, 30)
    assert.equal(a.d.vows.length, 10)
  }
  assert.deepEqual(r.s, t.s)
})
import type {} from '../test-scenes/r09/e5-panel'

test('相同来源不重复计证，后续泄密仍留来源', () => {
  const t = new Trial(),
    { friend, contact, guest, me } = t.s
  const id = t.hunt()
  t.talk(id, friend, '隐去地点')
  t.relay(id, friend, guest, 5, 1)
  t.talk(id, contact, '如实')
  t.secret(id, contact)
  t.relay(id, contact, guest, 5, 1)
  t.relay(id, contact, guest, 5, 1)
  assert.equal(t.d.books[guest]?.length, 1)
  assert.equal(t.d.books[guest]?.[0]?.place, '南山')
  assert.equal(t.s.disclosures.length, 1)
  assert.equal(t.s.knownLeaks.length, 0)
  t.discover(id)
  t.discover(id)
  assert.equal(t.bond(me, contact).secret, -1)
  assert.equal(t.bond(me, friend).secret, 0)
})
