import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { MapLoader } from '../src/MapLoader'
import { MovementSystem } from '../src/MovementSystem'
import { initial, build, drop, position } from '../test-scenes/r06/model'
const base = MapLoader.parse('r02-home', JSON.parse(readFileSync('test-scenes/r05/b.tmj', 'utf8')))
test('R06 support limits, shift, reach and single tray', () => {
  const s = initial(base),
    feet = { x: 570, y: 640 }
  const at = (x: number, free = false) => drop(s, { x, y: 500 }, feet, free)
  assert.equal(at(575).tea.x, 0)
  assert.equal(at(575, true).tea.x, 5)
  assert.equal(at(592).tea.x, 20)
  assert.throws(() => build(base, at(592, true)), /桌面/)
  assert.throws(() => drop(s, { x: 570, y: 500 }, base.spawn, false), /靠近/)
  const t = at(570)
  t.items.side = null
  assert.throws(() => build(base, t), /移走/)
  const floor = drop(s, { x: 650, y: 650 }, feet, false)
  assert.equal(floor.tea.on, 'floor')
  assert.equal(build(base, floor).area.art.filter((a) => a.frame === 'tea').length, 1)
})
test('R06 relocation updates footprint, stand, shade and attached tea', () => {
  const s = initial(base)
  const old = new MovementSystem(build(base, s).area)
  s.items.table = { x: 770, y: 540 }
  const { area } = build(base, s),
    nav = new MovementSystem(area)
  for (const [p, free] of [
    [{ x: 850, y: 645 }, false],
    [{ x: 770, y: 525 }, true],
  ] as const) {
    assert.equal(old.free(p), free)
    assert.equal(nav.free(p), !free)
  }
  assert.deepEqual(position(s), { x: 770, y: 470 })
  assert.equal(area.targets.find((t) => t.uid === 'table')?.stand.y, 588)
  assert.ok(area.art.some((a) => a.frame === 'table-shade' && a.x === 770 && a.y === 584))
  assert.ok(area.art.some((a) => a.frame === 'table' && a.depth === 524))
})
test('R06 reject gate, body, blocked stand and overlap', () => {
  const s = initial(base)
  s.items.side = { x: 790, y: 760 }
  assert.throws(() => build(base, s), /门口/)
  s.items.side = { x: 570, y: 590 }
  assert.throws(() => build(base, s, { x: 570, y: 580 }), /人物/)
  s.items.side = { x: 1148, y: 560 }
  assert.throws(() => build(base, s), /站位/)
  s.items.side = { x: 850, y: 660 }
  assert.throws(() => build(base, s), /重叠/)
})

for (const key of ['tea', 'sew'] as const)
  test('R06-E ' + key + ' carry, support, overlap, saved offsets', () => {
    const s = initial(base),
      feet = { x: 570, y: 640 }
    const moved = drop(s, { x: 575, y: 500 }, feet, true, key)
    assert.equal(moved[key].x, 5)
    assert.notEqual(s[key].on, 'side')
    const other = key === 'tea' ? 'sew' : 'tea'
    assert.throws(() => build(base, drop(moved, { x: 570, y: 500 }, feet, false, other)), /重叠/)
    moved.items.side = { x: 485, y: 615 }
    const restored = JSON.parse(JSON.stringify(moved))
    const { placed } = build(base, restored)
    assert.equal(placed.size, 2)
    assert.equal(placed.get(key)?.art.x, 490)
    assert.equal(placed.get(key)?.art.y, 545)
    assert.deepEqual(restored[other], s[other])
    restored.items.side = null
    assert.throws(() => build(base, restored), /移走/)
  })
