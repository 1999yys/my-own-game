import { readFileSync, writeFileSync, existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { MapLoader, contains, type Area, type Rect } from '../src/MapLoader'
import { checkRoutes } from './routes'
import { InteractionSystem } from '../src/InteractionSystem'
import type { MapFile } from './expand'

type Layout = 'a' | 'b'
const shells = { wide: { inset: 0, image: 'room.png' }, compact: { inset: 42, image: 'empty.png' } }
type Shell = keyof typeof shells
type Adjustments = Record<string, { dx: number; dy: number }>
// Relative to the approved layout. Never inferred from a generated map.
export const adjustments: Record<Layout, Adjustments> = {
  a: {},
  b: { 'stool-2': { dx: 12, dy: 0 } },
}
const read = (k: Layout) =>
  JSON.parse(readFileSync('test-scenes/r02/' + k + '.tmj', 'utf8')) as MapFile
const originals = { a: read('a'), b: read('b') }
export const sceneId = (shell: Shell, k: Layout) =>
  shell === 'wide' ? 'r02-' + k : 'r02-compact-' + k
const overlap = (a: Rect, b: Rect) =>
  a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height

export function compose(shell: Shell, k: Layout, edits: Adjustments = {}) {
  const map = structuredClone(originals[k])
  const { inset, image } = shells[shell]
  const room = map.layers.find((l) => l.name === '室内')!.objects!
  map.layers.find((l) => l.type === 'imagelayer')!.image = image
  const floor = room.find((o) => o.type === 'floor')!
  floor.x += inset
  floor.width -= 2 * inset
  const side = k === 'a' ? 1 : -1
  room.find((o) => o.name === 'rail')!.x -= side * inset
  // Each source layer keeps its local Tiled references, artwork and hit geometry.
  const bedX = k === 'a' ? 389 : 1192,
    chestX = k === 'a' ? 1224 : 386,
    tableX = k === 'a' ? 780 : 850
  const bed = bedX + side * inset,
    chest = chestX - side * inset
  const positions: Record<string, number> = {
    bed,
    chest,
    table: tableX,
    'stool-1': tableX + (k === 'a' ? -24 : -118),
    'stool-2': k === 'a' ? chest - 119 : tableX + 119,
  }
  const seen = new Set<string>()
  for (const [uid, d] of Object.entries(edits)) {
    if (!Object.hasOwn(positions, uid) || !d || !Number.isFinite(d.dx) || !Number.isFinite(d.dy))
      throw Error(uid + ' 未知实例或偏移无效')
  }
  for (const l of map.layers) {
    if (!l.properties?.some((p) => p.name === 'owner')) continue
    const root = l.properties.find((p) => p.name === 'owner')!.value
    const uid = String(
      l.objects!.find((o) => o.id === root)!.properties.find((p) => p.name === 'uid')!.value,
    )
    if (!Object.hasOwn(positions, uid)) throw Error(uid + ' 缺少摆放规则')
    seen.add(uid)
    const { dx, dy } = edits[uid] ?? { dx: 0, dy: 0 }
    l.offsetx = positions[uid]! + dx
    l.offsety = l.offsety! + dy
    // Shadows stay on the ground even when the object moves in Y.
    for (const o of l.objects!)
      if (o.name.endsWith('-shade'))
        o.properties.find((p) => p.name === 'depth')!.value = 10 - l.offsety
  }
  for (const uid of Object.keys(positions)) if (!seen.has(uid)) throw Error(uid + ' 缺少源图层')
  return map
}
export function check(area: Area) {
  const [main, door] = area.floors
  if (!main || !door || !contains(door, area.spawn, -12) || !overlap(main, door))
    throw Error('入口或出生点异常')
  const solids = area.walls.map((r, i) => ({ ...r, uid: area.targets[i]!.uid }))
  for (const [i, r] of solids.entries()) {
    // B backs against the north wall: bed 2 units, chest 1 unit beyond walkable floor.
    const back = area.art.some((a) => a.frame === 'bed-b')
      ? r.uid === 'bed'
        ? 2
        : r.uid === 'chest'
          ? 1
          : 0
      : 0
    if (
      r.x < main.x ||
      r.x + r.width > main.x + main.width ||
      r.y < main.y - back ||
      r.y + r.height > main.y + main.height
    )
      throw Error(r.uid + ' 占地越界')
    if (overlap(r, door)) throw Error(r.uid + ' 阻塞门区')
    for (const b of solids.slice(i + 1))
      if (overlap(r, b)) throw Error(r.uid + ' 与 ' + b.uid + ' 实体重叠')
  }
  const nav = checkRoutes(area, true)
  const input = new InteractionSystem(area, nav)
  for (const t of area.targets) {
    if (input.hit({ x: t.x + t.width / 2, y: t.y + t.height / 2 }) !== t)
      throw Error(t.uid + ' 点击被遮挡')
  }
}
export function generate(shell: Shell, k: Layout, edits: Adjustments = {}) {
  const map = compose(shell, k, edits)
  check(MapLoader.parse(sceneId(shell, k), map))
  return map
}
if (resolve(process.argv[1]!) === fileURLToPath(import.meta.url)) {
  const dir = 'test-scenes/r05/'
  if (!existsSync(dir + shells.compact.image)) throw Error('紧凑空房缺失')
  const results = (['a', 'b'] as const).map(
    (k) => [dir + k + '.tmj', generate('compact', k, adjustments[k])] as const,
  )
  for (const [file, map] of results) {
    writeFileSync(file, JSON.stringify(map, null, 2) + '\n')
    console.log(file)
  }
}
