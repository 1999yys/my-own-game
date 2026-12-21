import { InteractionSystem } from '../src/InteractionSystem'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { MapLoader, type Point, type Area } from '../src/MapLoader'
import { MovementSystem } from '../src/MovementSystem'
import { catalog } from '../src/scenes'

type Data = Parameters<typeof MapLoader.parse>[1]
function data(key = 'yard'): Data {
  return JSON.parse(readFileSync('public' + catalog.get(key)!.map, 'utf8'))
}
const yard = MapLoader.parse('yard', data())
function parts(a: Area, uid: string): Point[] {
  const t = a.targets.find((t) => t.uid === uid)!
  const points: Point[] = [t, t.stand, ...a.life.points.filter((p) => p.uid === uid).map((p) => p.point)]
  for (const p of a.life.pens) if (p.uid === uid) points.push(p.feed, p.box)
  for (const p of a.life.tools) if (p.uid === uid) points.push(p.rest, p.work)
  if (t.action === 'train')
    points.push(a.life.practice!.box, a.life.practice!.focus, ...a.life.practice!.spots)
  if (t.action === 'grind') points.push(...a.life.circle)
  return points
}
for (const uid of yard.life.groups.keys())
  test('设施图层整体移动 ' + uid, () => {
    const m = data(),
      layer = m.layers.find((l) =>
        l.objects?.some((o) => o.properties?.some((p) => p.name === 'uid' && p.value === uid)),
      )!
    layer.offsetx = layer.offsetx! + 5
    layer.offsety = layer.offsety! - 3
    const changed = MapLoader.parse('yard', m)
    const before = parts(yard, uid)
    const delta = ({ x, y }: Point) => [x + 5, y - 3]
    assert.deepEqual(
      parts(changed, uid).map((p) => [p.x, p.y]),
      before.map(delta),
    )
    for (const [i, a] of yard.art.entries())
      if (
        layer.objects?.some(
          (o) =>
            o.type === 'art' && o.properties?.some((p) => p.name === 'frame' && p.value === a.frame),
        )
      ) {
        const b = changed.art[i]!
        assert.deepEqual([b.x, b.y], delta(a))
        assert.equal(b.depth, a.depth - 3)
      }
    new MovementSystem(changed)
  })
test('invalid owners, anchors, zones, entries and permissions fail closed', () => {
  const m = data()
  const l = m.layers.find((l) => l.objects?.some((o) => o.name === 'run'))!
  l.properties![0]!.value = -1
  assert.throws(() => MapLoader.parse('yard', m), /owner/)
  const missing = data()
  missing.layers.forEach((l) => {
    if (l.objects) l.objects = l.objects.filter((o) => o.name !== 'feed')
  })
  assert.throws(() => MapLoader.parse('yard', missing), /feed/)
  const invalid = data()
  invalid.layers.flatMap((l) => l.objects ?? []).find((o) => o.name === 'run')!.width = 0
  assert.throws(() => MapLoader.parse('yard', invalid), /run/)
  const maps = new Map(
    [...catalog.values()]
      .filter((s) => s.map.startsWith('/maps/'))
      .map((s) => [s.id, MapLoader.parse(s.id, data(s.id))]),
  )
  const t = maps.get('kitchen')!.targets.find((t) => t.connection === 'C15')!
  t.private = false
  assert.throws(() => MapLoader.validateLinks(maps), /private/)
  t.private = true
  if (t.kind !== 'door') assert.fail()
  t.entry = 'missing'
  assert.throws(() => MapLoader.validateLinks(maps), /missing/)
  t.to = 'missing-map'
  assert.throws(() => MapLoader.validateLinks(maps), /missing-map/)
})

test('keyboard interactions at feed stands select the corresponding pen', () => {
  for (const pen of yard.life.pens) {
    const t = yard.targets.find((t) => t.uid === pen.uid)!
    const m = new MovementSystem(yard, t.stand)
    assert.equal(new InteractionSystem(yard, m).nearby()?.uid, t.uid)
  }
})
test('private entry points are distinct and each returns through the matching door', () => {
  const men = MapLoader.parse('men', data('men'))
  for (const uid of ['kitchen', 'yard']) {
    const m = new MovementSystem(men, men.entries.get(uid)!)
    const t = new InteractionSystem(men, m).nearby()
    assert.ok(t?.kind === 'door' && t.to === uid && !t.private)
  }
})
