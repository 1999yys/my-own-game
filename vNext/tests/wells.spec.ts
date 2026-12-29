import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { generate, placements as configured, scene } from '../tools/wells'
import { MapLoader } from '../src/MapLoader'
import { MovementSystem } from '../src/MovementSystem'
import { InteractionSystem } from '../src/InteractionSystem'
import { catalog } from '../src/scenes'
import { scan } from '../tools/library/scan'

const original = () => JSON.parse(readFileSync('public/maps/yard.tmj', 'utf8'))
const placements = configured.slice(0, 2)
const map = generate(placements)
const area = MapLoader.parse(scene, map)
const water = area.targets.filter((t) => t.action === 'water')
test('R04 stable expansion, isolated overrides and valid local references', () => {
  assert.deepEqual(generate(placements), map)
  assert.deepEqual(JSON.parse(readFileSync('.' + catalog.get(scene)!.map, 'utf8')), generate())
  const unique = (ids: number[]) => assert.equal(new Set(ids).size, ids.length)
  unique(map.layers.map((l) => l.id))
  unique(map.layers.flatMap((l) => l.objects?.map((o) => o.id) ?? []))
  assert.deepEqual(
    water.map((t) => t.kind === 'inspect' && t.detail),
    ['井水微凉', placements[1]!.detail],
  )
  const yard = MapLoader.parse('yard', original())
  assert.equal(yard.targets.filter((t) => t.action === 'water').length, 1)
  assert.deepEqual(
    generate([{ ...placements[1]!, detail: '另一条提示' }]).layers.at(-1)?.objects?.length,
    7,
  )
  assert.deepEqual(generate(placements), map)
})
test('R04 independent image, depth, collision, sight, click, anchor and bucket movement', () => {
  const changed = MapLoader.parse(
    scene,
    generate(placements.map((p, i) => (i ? { ...p, x: p.x + 16, y: p.y + 9 } : p))),
  )
  const wells = area.art.filter((a) => a.frame === 'well')
  assert.equal(wells.length, 2)
  for (const [i, t] of water.entries()) {
    const art = wells[i]!,
      shifted = changed.art.filter((a) => a.frame === 'well')[i]!
    const movement = new MovementSystem(area)
    const interaction = new InteractionSystem(area, movement)
    const click = { x: art.x, y: art.y - 34 }
    assert.equal(interaction.hit(click)?.uid, t.uid)
    assert.ok(!movement.free(click) && interaction.click(click))
    assert.deepEqual([movement.path.at(-1)?.x, movement.path.at(-1)?.y], [t.stand.x, t.stand.y])
    const dx = i * 16,
      dy = i * 9
    assert.equal(shifted.depth, art.depth + dy)
    assert.ok(art.occludes)
    const tool = area.life.tools.find((v) => v.uid === t.uid)!
    const next = changed.life.tools.find((v) => v.uid === t.uid)!
    const move = (a: { x: number; y: number }, b: typeof a) =>
      assert.deepEqual([b.x, b.y], [a.x + dx, a.y + dy])
    move(t, changed.targets.find((v) => v.uid === t.uid)!)
    move(t.stand, changed.targets.find((v) => v.uid === t.uid)!.stand)
    move(art, shifted)
    move(tool.rest, next.rest)
    move(tool.work, next.work)
    move(area.walls.at(i - 2)!, changed.walls.at(i - 2)!)
    move(area.life.walls.at(i - 2)!, changed.life.walls.at(i - 2)!)
  }
})
test('R04 arbitrary UIDs, third well, missing tools and placement conflicts', () => {
  const third = { uid: 'orchard', x: 390, y: 430 }
  const data = generate([{ ...placements[0]!, uid: 'any-name' }, placements[1]!, third])
  const overrides = new Map([[scene, data]])
  const index = scan(undefined, catalog, overrides)
  assert.deepEqual(index.errors, [])
  const owners = index.items
    .find((i) => i.id === 'facility.well')!
    .needs.map((d) => d.owner)
    .filter((owner) => owner.startsWith(scene + '/') || owner === 'yard/well')
  assert.deepEqual(owners, ['yard/well', scene + '/any-name', scene + '/brook', scene + '/orchard'])
  const scenes = structuredClone(catalog)
  scenes.get(scene)!.effects = { ...scenes.get(scene)!.effects }
  delete scenes.get(scene)!.effects!.bucket
  const errors = scan(undefined, scenes, overrides).errors
  console.log(errors)
  for (const owner of owners.slice(1))
    assert.ok(errors.some((e) => e.includes(owner) && e.includes('bucket')))
  assert.throws(
    () => generate([...placements, { ...third, x: 1110, y: 635 }]),
    (e) => {
      console.log(String(e))
      return /practice 站位被遮挡/.test(String(e))
    },
  )
  assert.throws(() => generate([...placements, { ...placements[0]!, uid: 'overlap' }]), /热区重叠/)
})
