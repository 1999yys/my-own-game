import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { catalog } from '../src/scenes'
import { MapLoader } from '../src/MapLoader'
import { MovementSystem } from '../src/MovementSystem'
import { InteractionSystem } from '../src/InteractionSystem'
import { expand } from '../tools/expand'
import { scene, bank, placements } from '../tools/mills'
import { scan } from '../tools/library/scan'

const map = expand(scene, bank, placements)
const area = MapLoader.parse(scene, map)
test('R04-C target preserved, reproducible, local seats and reachable stands', () => {
  assert.deepEqual(map, expand(scene, bank, placements))
  assert.deepEqual(map, JSON.parse(readFileSync('.' + catalog.get(scene)!.map, 'utf8')))
  assert.deepEqual(map.layers.slice(0, bank.layers.length), bank.layers)
  assert.deepEqual(area.spawn, MapLoader.parse(scene, bank).spawn)
  const ids = map.layers.flatMap((l) => l.objects?.map((o) => o.id) ?? [])
  assert.equal(new Set(ids).size, ids.length)
  assert.equal(new Set(map.layers.map((l) => l.id)).size, map.layers.length)
  const nav = new MovementSystem(area),
    input = new InteractionSystem(area, nav)
  for (const owner of ['west', 'east']) {
    const points = area.life.circle.filter((p) => p.owner === owner)
    assert.equal(points.length, 6)
    assert.equal(points.filter((p) => p.reserve && p.seat).length, 1)
    const seats = points.map((p) => p.seat).filter(Boolean)
    assert.deepEqual(
      seats,
      [0, 1, 2, 3].map((i) => owner + '-stool-' + i),
    )
    for (const uid of seats) {
      const t = area.targets.find((t) => t.uid === uid)!
      assert.equal(t.action, 'sit')
      const p = { x: t.x + t.width / 2, y: t.y + t.height / 2 }
      assert.equal(input.hit(p)?.uid, uid)
      assert.ok(input.click(p))
      assert.deepEqual([nav.path.at(-1)?.x, nav.path.at(-1)?.y], [t.stand.x, t.stand.y])
    }
  }
})
test('R04-C shifting one mill moves its group only, cross-group seat rejected', () => {
  const shifted = expand(
    scene,
    bank,
    placements.map((p) => (p.uid === 'east' ? { ...p, x: p.x + 20, y: p.y - 12 } : p)),
  )
  const after = MapLoader.parse(scene, shifted)
  for (const [i, l] of map.layers.entries())
    if (l.offsetx !== 1335) assert.deepEqual(shifted.layers[i], l)
  for (const [i, p] of area.life.circle.entries())
    assert.deepEqual(
      after.life.circle[i],
      p.owner === 'east' ? { ...p, x: p.x + 20, y: p.y - 12 } : p,
    )
  for (const [i, t] of area.life.tools.entries()) {
    const n = after.life.tools[i]!
    if (t.uid !== 'east') assert.deepEqual(n, t)
    else
      for (const k of ['work', 'rest'] as const)
        assert.deepEqual([n[k].x, n[k].y], [t[k].x + 20, t[k].y - 12])
  }
  const seats = shifted.layers.flatMap(
    (l) =>
      l.objects
        ?.filter((o) => o.name === 'circle-0')
        .map((o) => o.properties.find((p) => p.name === 'seat')!) ?? [],
  )
  seats[0]!.value = seats[1]!.value
  assert.throws(() => MapLoader.parse(scene, shifted), /west.*circle-0.seat/)
})
test('R04-C tool dependencies retain all source instances', () => {
  const index = scan()
  assert.deepEqual(index.errors, [])
  for (const [id, frame, uids] of [
    ['facility.mill', 'lever', ['west', 'east']],
    ['facility.well', 'bucket', ['river']],
  ] as const) {
    const needs = index.items
      .find((i) => i.id === id)!
      .needs.filter((n) => n.owner.startsWith(scene + '/'))
    assert.deepEqual(
      needs.map((n) => [n.owner, n.frame]),
      uids.map((uid) => [scene + '/' + uid, frame]),
    )
    const scenes = structuredClone(catalog)
    delete scenes.get(scene)!.effects![frame]
    const errors = scan(undefined, scenes).errors
    console.log(errors)
    for (const uid of uids)
      assert.ok(errors.some((s) => s.includes(scene + '/' + uid) && s.includes(frame)))
  }
})
