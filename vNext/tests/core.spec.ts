import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { MapLoader, type MapKey, type Point } from '../src/MapLoader'
import { MovementSystem } from '../src/MovementSystem'
import { InteractionSystem } from '../src/InteractionSystem'
import { viewport } from '../src/CameraController'

const load = (key: MapKey) =>
  JSON.parse(
    readFileSync(
      new URL('../public/maps/' + (key === 'street' ? 'dengshi' : key) + '.tmj', import.meta.url),
      'utf8',
    ),
  )
const street = MapLoader.parse('street', load('street'))
function run(m: MovementSystem, axis: Point = { x: 0, y: 0 }, frames = 450) {
  for (let i = 0; i < frames; i++) {
    m.update(1 / 60, axis)
    assert.ok(m.free(m.position), 'every frame must have valid footing')
  }
}
test('both Tiled maps link to the other room and have reachable stands', () => {
  for (const key of ['street', 'room'] as const) {
    const map = MapLoader.parse(key, load(key))
    const m = new MovementSystem(map)
    for (const target of map.targets) {
      if (target.kind === 'door') assert.notEqual(target.to, key)
      assert.ok(m.go(target.stand))
      run(m)
      assert.equal(m.position.x, target.stand.x)
      assert.equal(m.position.y, target.stand.y)
    }
  }
})
test('bad stand references fail during import', () => {
  const data = load('street')
  data.layers[4].objects.find((o: { type: string }) => o.type === 'door').properties = []
  assert.throws(() => MapLoader.parse('street', data), /站位/)
})
test('shop sign, door and steps resolve to the same destination', () => {
  const m = new MovementSystem(street)
  const i = new InteractionSystem(street, m)
  for (const y of [180, 354, 418, 500]) {
    assert.ok(i.click({ x: 716, y }))
    assert.equal(m.path.at(-1)?.y, 500)
  }
  const path = m.path
  assert.equal(i.click({ x: 440, y: 25 }), false)
  assert.equal(m.path, path)
  run(m)
  assert.equal(i.nearby()?.kind, 'door')
})
test('go around lamp from both sides and do not clip the plinth', () => {
  for (const side of [-1, 1]) {
    const m = new MovementSystem(street, { x: 945 - side * 145, y: 560 })
    const goal = { x: 945 + side * 145, y: 560 }
    assert.ok(m.go(goal))
    assert.ok(m.path.length > 1)
    run(m)
    assert.deepEqual(m.position, goal)
  }
})
test('direct movement takes over, stops at lamp, slides off wall and stops at river', () => {
  const m = new MovementSystem(street, { x: 888, y: 574 })
  m.go({ x: 502, y: 490 })
  run(m, { x: 1, y: 0 })
  assert.equal(m.path.length, 0)
  assert.ok(m.position.x > 915 && m.position.x < 919)
  run(m, { x: 1, y: 1 }, 52)
  assert.ok(m.position.y <= 780 && m.position.x > 980)
  run(m, { x: 0, y: 1 })
  assert.ok(m.position.y >= 778 && m.position.y <= 780)
  run(m, { x: 0, y: -1 })
  assert.ok(m.position.y >= 158 && m.position.y < 160)
})
test('hall pillar, side tables and door gap have distinct collision', () => {
  const m = new MovementSystem(MapLoader.parse('room', load('room')))
  run(m, { x: -1, y: 0 })
  assert.ok(m.position.x > 637 && m.position.x < 640)
  run(m, { x: 0, y: 1 }, 7)
  run(m, { x: -1, y: 0 })
  assert.ok(m.position.x > 217 && m.position.x < 220)
  run(m, { x: 0, y: 1 })
  assert.ok(m.position.y <= 745)
})
test('DPR only changes sampling, never world coverage', () => {
  for (const [w, h] of [
    [1366, 768],
    [1920, 1080],
  ] as const) {
    const a = viewport(w, h, 1),
      b = viewport(w, h, 2)
    assert.equal(a.w / a.zoom, b.w / b.zoom)
    assert.equal(b.h, 2 * h)
  }
})
test('approach flower lamp from the right without a trip around its base', () => {
  const m = new MovementSystem(street, { x: 1350, y: 610 })
  const interaction = new InteractionSystem(street, m)
  assert.ok(interaction.click({ x: 945, y: 498 }))
  run(m)
  assert.equal(m.position.x, 1000)
  assert.equal(interaction.nearby()?.kind, 'lamp')
})
test('the two sides of the tree and the side alley are walkable', () => {
  const m = new MovementSystem(street)
  for (const goal of [
    { x: 1086, y: 172 },
    { x: 1006, y: 373 },
    { x: 1230, y: 670 },
    { x: 1285, y: 772 },
    { x: 1440, y: 604 },
  ]) {
    assert.ok(m.go(goal))
    run(m)
    assert.deepEqual(m.position, goal)
  }
  assert.ok(!m.free({ x: 1292, y: 738 }))
  assert.ok(!m.free({ x: 1292, y: 807 }))
})
test('props and market approach points match their sprites', () => {
  const m = new MovementSystem(street)
  const interaction = new InteractionSystem(street, m)
  for (const [x, y, name] of [
    [1360, 400, '包子铺'],
    [412, 684, '果摊'],
    [210, 432, '布庄'],
  ] as const) {
    assert.ok(interaction.click({ x, y }))
    run(m)
    const target = interaction.nearby()
    assert.equal(target?.kind, 'inspect')
    assert.equal(target?.name, name)
  }
  for (const item of street.art.filter((it) => ['reader', 'seller', 'cook'].includes(it.frame))) {
    assert.ok(!m.free({ x: item.x, y: item.y - 3 }))
    assert.ok(m.go(item))
    run(m)
  }
})
test('Tiled street requires a complete terrain layer and known tile IDs', () => {
  const raw = load('street')
  raw.layers[0].data.pop()
  assert.throws(() => MapLoader.parse('street', raw), /地面/)
  const bad = load('street')
  bad.layers[1].objects[0].gid = 2222
  assert.throws(() => MapLoader.parse('street', bad), /景物/)
})
