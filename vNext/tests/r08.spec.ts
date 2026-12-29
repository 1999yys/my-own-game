import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { MapLoader, type Point } from '../src/MapLoader'
import { connect } from '../test-scenes/r08/path'
const original = MapLoader.parse(
  'r08-road',
  JSON.parse(readFileSync('test-scenes/r08/street.tmj', 'utf8')),
)
const { movement: m, area } = connect(original),
  w = original.width
function walk(a: Point, b: Point) {
  Object.assign(m.position, a)
  assert.ok(m.go(b))
  for (let n = 0; n < 2000 && m.path.length; n++) {
    m.update(0.03, { x: 0, y: 0 })
    assert.ok(m.free(m.position))
  }
  assert.ok(Math.hypot(m.position.x - b.x, m.position.y - b.y) < 0.01)
}
test('20 exact crossings', () => {
  for (const x of [w, 2 * w])
    for (const y of [542, 600, 660, 725, 765])
      for (const d of [-80, 80]) walk({ x: x - d, y }, { x: x + d, y })
})
test('full length, detours, blocked shore and buildings', () => {
  const a = original.spawn,
    b = { x: a.x + 2 * w, y: a.y }
  walk(a, b)
  walk(b, a)
  walk({ x: 1180, y: 738 }, { x: w + 560, y: 738 })
  for (const x of [w, 2 * w]) assert.ok(!m.free({ x, y: 810 }))
  assert.ok(!m.go({ x: 600, y: 300 }))
  assert.equal(area.npcs.length, 0)
  assert.equal(area.walls.length, 21)
  assert.ok(!area.targets.some((t) => t.kind === 'door'))
})
