import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { sight } from '../src/Sight'
import { catalog } from '../src/scenes'
import { MapLoader } from '../src/MapLoader'
import { MovementSystem } from '../src/MovementSystem'

const maps = new Map(
  [...catalog.values()]
    .filter((s) => s.map.startsWith('/maps/'))
    .map((s) => [s.id, MapLoader.parse(s.id, JSON.parse(readFileSync('public' + s.map, 'utf8')))]),
)
test('C01–C15: reciprocal doors, retired ladder and window', () => {
  const links = new Set<string>()
  for (const a of maps.values())
    for (const t of a.targets) {
      if (t.connection) links.add(t.connection)
      if (t.kind !== 'door') continue
      assert.equal(t.reserved, false)
      if (t.to === 'roof') assert.deepEqual([a.key, t.connection], ['gallery', 'C08'])
      if (t.reserved) continue
      assert.ok(
        maps
          .get(t.to)
          ?.targets.some(
            (back) => back.kind === 'door' && back.to === a.key && back.connection === t.connection,
          ),
        a.key + '/' + t.uid,
      )
      assert.equal(t.private, ['men', 'women', 'keeper'].includes(t.to))
    }
  assert.deepEqual(
    [...links].sort(),
    Array.from({ length: 15 }, (_, i) => 'C' + String(i + 1).padStart(2, '0')).filter(
      (k) => k !== 'C11',
    ),
  )
})
test('sight checks front, back, distance and closed walls independently of movement', () => {
  const a = { x: 100, y: 160 },
    b = { x: 100, y: 60 }
  assert.deepEqual(sight(a, b, [], 120, false), { clear: true, facing: true })
  assert.deepEqual(sight(a, b, [], 120, true), { clear: true, facing: false })
  assert.equal(sight(a, b, [], 60, false).clear, false)
  assert.equal(sight(a, b, [{ x: 70, y: 121, width: 56, height: 10 }], 180, false).clear, false)
})
test('water and grain rings and passage past occupied stools', () => {
  const yard = maps.get('yard')!
  const m = new MovementSystem(yard)
  for (const [x, y] of [
    [708, 473],
    [928, 473],
    [928, 642],
    [708, 642],
    [660, 676],
    [311, 672],
    [310, 411],
    [664, 411],
  ] as const) {
    assert.ok(m.go({ x, y }))
    for (let i = 0; i < 400; i++) m.update(1 / 60, { x: 0, y: 0 })
    assert.deepEqual(m.position, { x, y })
  }
})
