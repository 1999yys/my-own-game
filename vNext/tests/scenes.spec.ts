import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { catalog, catalogOf } from '../src/scenes'
import { MapLoader } from '../src/MapLoader'
import { MovementSystem } from '../src/MovementSystem'
import { InteractionSystem } from '../src/InteractionSystem'
import { viewport } from '../src/CameraController'

type Tiled = Parameters<typeof MapLoader.parse>[1]
function load(path: string): Tiled {
  return JSON.parse(readFileSync(new URL('..' + path, import.meta.url), 'utf8'))
}

const street = catalog.get('street')!
const extra = catalog.get('practice-room')!
const areas = new Map(
  [...catalog].map(([id, spec]) => [
    id,
    MapLoader.parse(id, load((spec.map.startsWith('/test-scenes/') ? '' : '/public') + spec.map)),
  ]),
)
const objects = (data: Tiled) => data.layers.flatMap((l) => l.objects ?? [])

test('every entry reaches every action anchor through the shared navigation graph', () => {
  MapLoader.validateLinks(areas)
  assert.deepEqual(
    areas
      .get('room')!
      .targets.filter((t) => t.kind === 'door' && t.reserved)
      .map((t) => t.uid),
    [],
  )
  for (const area of areas.values())
    for (const [id, p] of area.entries) {
      const movement = new MovementSystem(area, p)
      for (const t of area.targets)
        for (const stand of t.stands) {
          assert.ok(movement.go(stand), area.key + '/' + id + ' -> ' + t.uid)
          assert.equal(movement.path.at(-1)?.x, stand.x)
          assert.equal(movement.path.at(-1)?.y, stand.y)
        }
    }
})

test('a new catalog ID, custom camera, NPC, occlusion and audio work without a lamp', () => {
  const area = areas.get(extra.id)!
  assert.equal(area.image, '/art/room.png')
  assert.equal(area.npcs.length, 1)
  const m = new MovementSystem(area)
  assert.equal(m.free(area.npcs[0]!.spawn), false)
  assert.equal(m.free({ x: 627, y: 495 }), false)
  assert.ok(m.go({ x: 627, y: 465 }))
  assert.equal(area.art.filter((o) => o.occludes).length, 1)
  assert.deepEqual(
    area.tracks.map((t) => t.channel),
    ['music', 'ambience'],
  )
  assert.ok(area.targets.every((t) => t.kind !== 'lamp'))
  const click = new InteractionSystem(area, m)
  assert.ok(click.click({ x: 590, y: 500 }))
  for (let i = 0; i < 250; i++) m.update(1 / 60, { x: 0, y: 0 })
  assert.equal(click.nearby()?.uid, 'tea-table')
  const c = viewport(2200, 1000, 2, area.camera)
  assert.ok(c.w / c.zoom <= area.camera.bounds.width)
  assert.ok(c.h / c.zoom <= area.camera.bounds.height)
})

test('entry references are stable across reordered doors and fail on missing or blocked destinations', () => {
  const area = areas.get(extra.id)!
  const copy = new Map(areas)
  const entries = new Map(area.entries)
  copy.set(extra.id, { ...area, entries, targets: [...area.targets].reverse() })
  MapLoader.validateLinks(copy)
  entries.delete('east')
  assert.throws(() => MapLoader.validateLinks(copy), /east/)
  entries.set('east', area.npcs[0]!.spawn)
  assert.throws(() => new MovementSystem(copy.get(extra.id)!), /遮挡/)
})

test('reject duplicate identities, invalid scene parameters and detached NPCs', () => {
  assert.throws(() => catalogOf([extra, extra]), /ID/)
  assert.throws(() => catalogOf([{ ...extra, music: { file: '/bad.wav', volume: 2 } }]), /声音/)
  const data = load(extra.map)
  const npc = objects(data).find((o) => o.type === 'npc')!
  const uid = npc.properties!.find((p) => p.name === 'uid')!
  uid.value = 'east'
  assert.throws(() => MapLoader.parse(extra.id, data), /ID/)
  uid.value = 'reader'
  npc.x = 0
  assert.throws(() => MapLoader.parse(extra.id, data), /脚底/)
  npc.properties!.find((p) => p.name === 'zone')!.value = 9999
  assert.throws(() => MapLoader.parse(extra.id, data), /zone/)
})

test('a differently sized Tiled ground needs no new code or fixed tile count', () => {
  const data = load('/public/maps/dengshi.tmj')
  const base = data.tilesets!.find((t) => t.firstgid === 1)!
  base.tilecount = 1
  data.width++
  const floor = data.layers[0]!
  floor.width = data.width
  floor.data = Array(data.width * data.height).fill(1)
  const cfg = { ...street, id: 'other-street', region: '别镇', name: '街角' }
  const area = MapLoader.parse(cfg.id, data, catalogOf([cfg, ...catalog.values()]))
  assert.equal(area.width, data.width * data.tilewidth)
  assert.equal(area.region, cfg.region)
  assert.equal(area.ground?.tileCount, 1)
  assert.equal(area.ground?.columns, data.width)
})
