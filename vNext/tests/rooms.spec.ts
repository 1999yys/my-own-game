import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { adjustments, compose, generate, sceneId } from '../tools/rooms'
import { MapLoader } from '../src/MapLoader'
import { MovementSystem } from '../src/MovementSystem'

for (const shell of ['wide', 'compact'] as const)
  for (const k of ['a', 'b'] as const)
    test(shell + ' ' + k + ' reproducible Tiled output and 30 directed routes', () => {
      const edits = shell === 'wide' ? {} : adjustments[k]
      const data = generate(shell, k, edits)
      const dir = shell === 'wide' ? 'r02' : 'r05'
      assert.deepEqual(
        data,
        JSON.parse(readFileSync('test-scenes/' + dir + '/' + k + '.tmj', 'utf8')),
      )
      assert.deepEqual(generate(shell, k, edits), data)
      const a = MapLoader.parse(sceneId(shell, k), data)
      assert.equal(a.targets.length, 5)
      assert.equal(a.walls.length, 5)
      assert.equal(a.floors[0]!.width, shell === 'wide' ? 1062 : 978)
      assert.deepEqual([a.spawn.x, a.spawn.y], [790, 792])
      const nav = new MovementSystem(a)
      if (shell === 'compact' && k === 'a') {
        assert.deepEqual(
          a.targets.map((t) => [t.uid, t.stand.x, t.stand.y]),
          [
            ['bed', 440, 599],
            ['chest', 1168, 708],
            ['table', 882, 477],
            ['stool-1', 761, 584],
            ['stool-2', 1061, 704],
          ],
        )
        assert.equal(nav.free({ x: 1101, y: 650 }), false)
      }
      if (shell === 'compact' && k === 'b') {
        for (const x of [1040, 1060, 1080]) assert.ok(nav.clear({ x, y: 730 }, { x, y: 542 }))
        const base = compose(shell, k)
        assert.equal(a.targets.find((t) => t.uid === 'stool-2')!.stand.x, 979)
        assert.deepEqual(
          data.layers.filter((l) => l.name !== 'stool-2'),
          base.layers.filter((l) => l.name !== 'stool-2'),
        )
        assert.deepEqual(compose(shell, k), base)
      }
    })
test('reachable chest still intersects the unshifted dressing stool', () => {
  const edits = { 'stool-2': { dx: 42, dy: 0 } }
  const a = MapLoader.parse(sceneId('compact', 'a'), compose('compact', 'a', edits))
  const nav = new MovementSystem(a)
  for (const t of a.targets) assert.ok(nav.go(t.stand))
  for (const [edit, reason] of [
    [edits, /chest 与 stool-2 实体重叠/],
    [{ 'stool-2': { dx: -302, dy: -70 } }, /stool-1 站位被遮挡/],
    [{ ghost: { dx: 0, dy: 0 } }, /ghost/],
    [{ bed: { dx: -20, dy: 0 } }, /bed 占地越界/],
    [{ 'stool-2': { dx: -260, dy: 79 } }, /阻塞门区/],
  ] as const) {
    assert.throws(
      () => generate('compact', 'a', edit),
      (e) => {
        console.log(String(e))
        return reason.test(String(e))
      },
    )
  }
})
