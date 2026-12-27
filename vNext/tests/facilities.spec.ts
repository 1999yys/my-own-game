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

test('组合棚共用一个原点，两组喂食各自绑定且可同时平移', () => {
  const m = data()
  const l = m.layers.find((l) => l.objects?.some((o) => o.name === 'run'))!
  const both = ['hens', 'rabbits']
  assert.equal(yard.life.pens.length, 2)
  assert.deepEqual(yard.life.groups.get(both[0]!), yard.life.groups.get(both[1]!))
  assert.equal(l.objects!.filter((o) => o.name === 'run').length, 2)
  const [a, b] = yard.life.pens
  assert.ok(a!.box.x + a!.box.width < b!.box.x)
  l.offsetx = l.offsetx! - 4
  const changed = MapLoader.parse('yard', m)
  for (const id of both)
    assert.deepEqual(
      parts(changed, id).map((p) => p.x),
      parts(yard, id).map((p) => p.x - 4),
    )
  l
    .objects!.find((o) => o.name === 'run' && o.properties?.some((p) => p.name === 'owner'))!
    .properties!.find((p) => p.name === 'owner')!.value = -1
  assert.throws(() => MapLoader.parse('yard', m), /owner/)
})
test('后门通道畅通，墙角封闭，进厨房与进大堂的落点独立', () => {
  const m = new MovementSystem(yard)
  assert.equal(m.free({ x: 158, y: 334 }), false)
  assert.equal(m.clear(yard.entries.get('lane')!, { x: 1145, y: 584 }), true)
  const other = new MovementSystem(yard, yard.entries.get('room')!)
  assert.ok(other.go(yard.entries.get('kitchen')!))
  for (const pen of yard.life.pens) assert.equal(m.free(pen.feed), false)
  for (const t of yard.targets.filter((t) =>
    ['hens', 'rabbits', 'wood', 'dry', 'hidden'].includes(t.uid),
  )) {
    if (t.action === 'feed') {
      assert.ok(t.stand.x > t.x && t.stand.x < t.x + t.width)
      assert.ok(t.stand.y > t.y + t.height && t.face === 'back')
    }
    const step = new MovementSystem(yard, t.stand)
    assert.equal(new InteractionSystem(yard, step).nearby()?.uid, t.uid)
  }
})
