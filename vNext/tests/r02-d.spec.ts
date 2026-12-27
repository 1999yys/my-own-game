import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { MapLoader } from '../src/MapLoader'
import { MovementSystem } from '../src/MovementSystem'

function room(k: string, dx = 0) {
  const map = JSON.parse(readFileSync('test-scenes/r02/' + k + '.tmj', 'utf8'))
  map.layers.find((l: { name: string }) => l.name === 'stool-2').offsetx += dx
  return MapLoader.parse('r02-' + k, map)
}

test('R02-D bed route and right stool clearance', () => {
  for (const [k, dx] of [
    ['a', 0],
    ['b', 0],
    ['b', 24],
  ] as const) {
    const area = room(k, dx)
    const movement = new MovementSystem(area)
    const bed = area.targets.find((t) => t.uid === 'bed')!.stand
    assert.ok(movement.go(bed))
    console.log(
      k,
      dx,
      movement.path.map((p) => [p.x, p.y]),
    )
    assert.equal(movement.path.length === 1, k === 'a')
    if (k === 'a') continue
    const stool = area.targets.find((t) => t.uid === 'stool-2')!
    assert.equal(stool.stand.x, 967 + dx)
    for (const key of ['stool', 'stool-shade']) {
      assert.ok(area.art.some((a) => a.frame === key && a.x === 969 + dx))
    }
    assert.ok(movement.clear({ x: 1040, y: 730 }, { x: 1040, y: 542 }))
    assert.equal(movement.free({ x: 1032.5, y: 665 }), dx === 0)
    assert.equal(movement.free({ x: 935, y: 665 }), dx !== 0)
  }
})
