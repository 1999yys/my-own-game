import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { MapLoader } from '../src/MapLoader'
import { check } from '../tools/rooms'
import { checkRoutes } from '../tools/routes'
import catalog from '../test-scenes/r07/catalog.json'
import { overlaps } from '../test-scenes/r06/model'
for (const spec of catalog) {
  const source = JSON.parse(readFileSync('test-scenes/r07/layout.json', 'utf8')).rooms[
    spec.id.slice(4)
  ]
  test(spec.id + ' ' + source.routePairs + ' directed paths incl. posts', () => {
    const area = MapLoader.parse(spec.id, JSON.parse(readFileSync('.' + spec.map, 'utf8')))
    const n = area.targets.length
    assert.equal(n * (n + 1), source.routePairs)
    assert.equal(area.walls.length, n + source.posts.length)
    // R05 checks furniture with one target per solid. Columns are shell geometry.
    check({ ...area, walls: area.walls.slice(0, n) })
    for (const post of area.walls.slice(n))
      assert.ok(!area.walls.slice(0, n).some((w) => overlaps(w, post)))
    checkRoutes(area, true)
    for (const [i, o] of spec.small.entries()) {
      for (const other of spec.small.slice(i + 1))
        assert.ok(Math.abs(o.offset[0]! - other.offset[0]!) >= o.half + other.half)
      assert.ok(area.art.some((a) => a.frame === o.id))
    }
  })
}
