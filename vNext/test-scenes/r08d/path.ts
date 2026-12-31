import { type Area, type Point, contains } from '../../src/MapLoader'
import { MovementSystem } from '../../src/MovementSystem'
export const blocks = ['西北林', '北宅', '东北林', '西街', '岔口', '东路'].map((name, i) => ({
  name,
  i,
  x: (i % 3) * 1320,
  y: Math.floor(i / 3) * 1316,
  width: 1320,
  height: 1316,
}))
const links = [
  { a: 3, b: 4, x: 1320, y: 2020 },
  { a: 4, b: 5, x: 2640, y: 1910 },
  { a: 4, b: 1, x: 1950, y: 1316 },
]
export const owner = (p: Point) => blocks.find((r) => contains(r, p))!
export function navigate(area: Area, spawn: Point, gates: typeof links = []) {
  const local = new Map<number, MovementSystem>()
  for (const b of blocks) {
    const seed = links.find((g) => g.a === b.i || g.b === b.i)
    if (!seed) continue
    const floors = area.floors.flatMap((f) => {
      const x = Math.max(f.x, b.x - 16),
        y = Math.max(f.y, b.y - 16)
      const width = Math.min(f.x + f.width, b.x + b.width + 16) - x,
        height = Math.min(f.y + f.height, b.y + b.height + 16) - y
      return width > 24 && height > 24 ? [{ x, y, width, height }] : []
    })
    const walls = area.walls.filter(
      (r) =>
        r.x + r.width > b.x - 24 &&
        r.x < b.x + b.width + 24 &&
        r.y + r.height > b.y - 24 &&
        r.y < b.y + b.height + 24,
    )
    local.set(
      b.i,
      new MovementSystem({ ...area, entries: new Map(), targets: [], floors, walls }, seed),
    )
  }
  // Preserve the preferred crossing within its run, and expose all separated openings.
  for (const link of links) {
    const a = blocks[link.a]!,
      b = blocks[link.b]!
    const axis = a.x === b.x ? 'x' : 'y'
    const limit = Math.min(
      a[axis] + (axis === 'x' ? a.width : a.height),
      b[axis] + (axis === 'x' ? b.width : b.height),
    )
    let first: number | undefined
    const left = local.get(link.a)!,
      right = local.get(link.b)!
    const point = { x: link.x, y: link.y }
    for (let n = Math.max(a[axis], b[axis]); n <= limit; n++) {
      point[axis] = n
      if (n < limit && left.free(point) && right.free(point)) {
        first ??= n
        continue
      }
      if (first === undefined) continue
      const preferred = link[axis]
      gates.push({
        ...link,
        [axis]: preferred >= first && preferred < n ? preferred : Math.floor((first + n - 1) / 2),
      })
      first = undefined
    }
  }
  return new MovementSystem(area, spawn, (start, end) => {
    const queue = [{ i: owner(start).i, p: start, path: [] as Point[] }],
      seen = new Set<string>()
    for (const { i, p, path } of queue) {
      const state = [i, p.x, p.y].join('/')
      if (seen.has(state)) continue
      seen.add(state)
      const nav = local.get(i)
      if (!nav) continue
      Object.assign(nav.position, p)
      const route = (q: Point) =>
        nav.go(q) && nav.path.at(-1)?.x === q.x && nav.path.at(-1)?.y === q.y
          ? [...path, ...nav.path]
          : undefined
      if (i === owner(end).i) {
        const finish = route(end)
        if (finish) return finish
      }
      for (const g of gates) {
        const next = i === g.a ? g.b : i === g.b ? g.a : -1
        if (next < 0 || seen.has([next, g.x, g.y].join('/'))) continue
        const way = route(g)
        if (way) queue.push({ i: next, p: g, path: way })
      }
    }
  })
}
