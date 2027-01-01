import test from 'node:test'
import assert from 'node:assert/strict'
import { Book, actor, order, Traffic } from '../test-scenes/r09/traffic'
import { MovementSystem } from '../src/MovementSystem'
import type { Area } from '../src/MapLoader'
const stand = { x: 250, y: 100 }
for (const action of ['sit', 'water']) {
  const slot = { uid: 'last', action, stand }
  test(action + ' 同刻逆序、迟到、释放、超时和接替', () => {
    for (const ids of [
      ['b', 'a'],
      ['a', 'b'],
    ]) {
      const b = new Book()
      const [t, other] = order(ids.map((id) => ({ id }))).map((a) =>
        b.reserve(a.id, slot, 0),
      )
      assert.ok(t)
      assert.equal(t.id, 'a')
      assert.equal(other, undefined)
      assert.ok(!b.arrive(t, { x: 100, y: 100 }, 1))
      assert.deepEqual(b.expire(11), [t])
      const next = b.reserve('b', slot, 12)!
      assert.ok(b.arrive(next, stand, 13))
      assert.ok(!b.arrive(t, stand, 14))
      assert.ok(!b.release(t))
      assert.ok(!b.arrive(next, stand, 15))
      assert.equal(b.slots.get(slot.uid), next)
      assert.ok(b.release(next))
      assert.ok(!b.release(next))
      assert.equal(b.owners.size, 0)
    }
  })
}
function graph(height: number) {
  return new MovementSystem({
    entries: new Map(),
    targets: [],
    spawn: { x: 40, y: 100 },
    floors: [{ x: 0, y: 0, width: 350, height: 240 }],
    walls: [{ x: 140, y: 0, width: 40, height }],
  } as unknown as Area)
}
test('共享图不覆盖玩家路径，封死后拒绝，实体绕行', () => {
  assert.equal(graph(240).plan({ x: 40, y: 100 }, stand), undefined)
  const nav = graph(140)
  nav.go({ x: 40, y: 180 })
  const before = [...nav.path]
  const flow = new Traffic(nav),
    a = actor('a', 45, 100, 148)
  assert.ok(flow.route(a, stand))
  for (let i = 0; i < 240 && a.path.length; i++) {
    flow.step(a, 0.02, i * 0.02, false)
    assert.ok(nav.free(a))
  }
  assert.deepEqual(nav.path, before)
  assert.equal(a.x, 250)
})
test('堵死只重算一次且不推玩家', () => {
  const flow = new Traffic(graph(140)),
    a = actor('a', 55, 40, 100)
  const block = { x: 55, y: 100 }
  flow.route(a, { x: 55, y: 180 })
  for (let i = 0; i < 400 && a.path.length; i++) {
    flow.index([a, block])
    flow.step(a, 0.02, i * 0.02, true)
  }
  assert.equal(flow.stats.abandon, 1)
  assert.equal(flow.stats.replans, 1)
  assert.deepEqual(block, { x: 55, y: 100 })
})
test('迎面错身到达，远处对象不参与局部检测', () => {
  const nav = graph(60)
  const flow = new Traffic(nav)
  const a = actor('east', 50, 150, 125)
  const b = actor('west', 300, 150, 95)
  flow.route(a, { x: 300, y: 150 })
  flow.route(b, { x: 50, y: 150 })
  for (let i = 0; i < 200; i++) {
    flow.index([a, b, { x: 9999, y: 9999 }])
    flow.step(a, 0.02, i * 0.02, false)
    flow.step(b, 0.02, i * 0.02, false)
    assert.ok(nav.free(a) && nav.free(b))
    assert.ok(Math.hypot(a.x - b.x, a.y - b.y) >= 23 - 1e-6)
  }
  assert.deepEqual([a.x, b.x], [300, 50])
  assert.ok(flow.stats.checks > 0 && flow.stats.checks < 400)
})
test('同人再次申领同一席位时旧凭据失效，正常结束清空双向索引', () => {
  const book = new Book()
  const spot = { uid: 'seat', action: 'sit', stand }
  const old = book.reserve('actor', spot, 0)!
  assert.ok(book.release(old))
  const next = book.reserve('actor', spot, 1)!
  assert.ok(!book.arrive(old, stand, 2))
  assert.ok(book.arrive(next, stand, 2))
  assert.ok(!book.release(old))
  assert.deepEqual(book.expire(6), [next])
  assert.equal(book.slots.size + book.owners.size, 0)
})
