import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { MapLoader } from '../src/MapLoader'
import { navigate } from '../test-scenes/r08d/path'
const area = MapLoader.parse(
  'r08-junction',
  JSON.parse(readFileSync('test-scenes/r08d/world.tmj', 'utf8')),
)
const points = [area.spawn, { x: 3400, y: 2020 }, { x: 2170, y: 506 }]
function walk(a: typeof area.spawn, b: typeof a) {
  const nav = navigate(area, a)
  assert.ok(nav.go(b))
  for (let i = 0; i < 2000 && nav.path.length; i++) {
    nav.update(0.04, { x: 0, y: 0 })
    assert.ok(nav.free(nav.position))
  }
  assert.ok(Math.hypot(nav.position.x - b.x, nav.position.y - b.y) < 0.01)
}
for (const a of points)
  for (const b of points) if (a !== b) test(a.x + ' → ' + b.x, () => walk(a, b))
test('斜跨北界、穿草地、绕墙、墙与岸禁行', () => {
  walk({ x: 1800, y: 1460 }, { x: 2120, y: 1110 })
  walk({ x: 2400, y: 1840 }, { x: 2300, y: 1450 })
  const nav = navigate(area, area.spawn)
  assert.ok(!nav.free({ x: 2250, y: 1660 }))
  assert.ok(!nav.go({ x: 1300, y: 2450 }))
})

test('wall detours can revisit a block via another entrance', () => {
  for (const [x, y, u, v] of [
    [1250, 2020, 1250, 1625],
    [1600, 1820, 1200, 1625],
    [2800, 2030, 2800, 1625],
  ] as const) {
    walk({ x, y }, { x: u, y: v })
    walk({ x: u, y: v }, { x, y })
  }
  const nav = navigate(area, area.spawn)
  assert.ok(nav.go({ x: 1250, y: 1625 }))
  const before = [...nav.path]
  assert.ok(!nav.go({ x: 900, y: 2500 }))
  assert.deepEqual(nav.path, before)
})
test('walls at both ends, porch and shoreline', () => {
  const nav = navigate(area, { x: 2420, y: 530 })
  for (let i = 0; i < 60; i++) nav.update(0.03, { x: 0, y: -1 })
  assert.ok(nav.position.y > 472)
  assert.ok(!nav.go({ x: 2420, y: 400 }))
  for (const x of [1361, 1959, 2401, 2599]) assert.ok(!nav.free({ x, y: 450 }))
  for (const x of [155, 1349, 2141, 3800]) assert.ok(!nav.free({ x, y: 1660 }))
  assert.ok(nav.free(area.entries.get('porch')!))
  assert.ok(!nav.free({ x: 1800, y: 2336 }))
})
