import { MapLoader, type Point } from '../src/MapLoader'
import { MovementSystem } from '../src/MovementSystem'
import { navigate } from '../test-scenes/r08d/path'
import { readFileSync } from 'node:fs'
const a = MapLoader.parse(
  'r08-junction',
  JSON.parse(readFileSync('test-scenes/r08d/world.tmj', 'utf8')),
)
const m = navigate(a, a.spawn),
  full = new MovementSystem(a)
const hit = (n: MovementSystem, p: Point) =>
  n.go(p) && n.path.at(-1)?.x === p.x && n.path.at(-1)?.y === p.y
for (const [x, y, u, v] of [
  [1250, 2020, 1250, 1625],
  [1600, 1820, 1200, 1625],
  [2800, 2030, 2800, 1625],
] as const) {
  for (const n of [m, full]) Object.assign(n.position, { x, y })
  console.log(x, hit(m, { x: u, y: v }), hit(full, { x: u, y: v }))
}
for (const n of [m, full]) Object.assign(n.position, a.spawn)
let total = 0
const missed: [number, number][] = [],
  both: [number, number][] = [],
  extra: [number, number][] = []
for (let x = 30; x < 3960; x += 55)
  for (let y = 30; y < 2632; y += 55) {
    const p = { x, y }
    if (!m.free(p)) continue
    total++
    const ok = hit(m, p),
      ref = hit(full, p)
    if (!ok) (ref ? missed : both).push([x, y])
    else if (!ref) extra.push([x, y])
  }
console.log(JSON.stringify({ total, missed: missed.length, both, extra, points: missed }))
