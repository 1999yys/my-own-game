import { contains, distance, type Area, type Point } from './MapLoader'

const radius = 12
const speed = 275
const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n))

// Visibility graph for a small number of rectangular floors and obstacles.
// Both direct control and every segment of a planned route use the same footprint.
export class MovementSystem {
  readonly position: Point
  private route: Point[] = []
  private readonly corners: Point[] = []
  private readonly edges: number[][] = []
  constructor(
    private readonly area: Area,
    spawn = area.spawn,
    private readonly detour?: (from: Point, to: Point) => Point[] | undefined,
  ) {
    this.position = { x: spawn.x, y: spawn.y }
    if (!this.free(spawn)) throw new Error(area.key + ' spawn 被遮挡')
    for (const [id, p] of area.entries)
      if (!this.free(p)) throw new Error(area.key + '/' + id + ' 入口被遮挡')
    for (const t of area.targets)
      if (t.stands.some((p) => !this.free(p))) throw new Error(area.key + '/' + t.uid + ' 站位被遮挡')
    if (detour) return
    const xs: number[] = [],
      ys: number[] = []
    for (const r of [...area.floors, ...area.walls]) {
      const d = area.walls.includes(r) ? -radius - 1 : radius + 1
      xs.push(r.x + d, r.x + r.width - d)
      ys.push(r.y + d, r.y + r.height - d)
    }
    for (const x of new Set(xs))
      for (const y of new Set(ys)) {
        const p = { x, y }
        if (!this.free(p)) continue
        const blocked = [
          [-2, -2],
          [-2, 2],
          [2, -2],
          [2, 2],
        ] as const
        if (blocked.filter(([dx, dy]) => !this.free({ x: x + dx, y: y + dy })).length === 1)
          this.corners.push(p)
      }
    this.edges = this.corners.map((a) =>
      this.corners.map((b) => (this.clear(a, b) ? distance(a, b) : Infinity)),
    )
  }
  get path(): readonly Point[] {
    return this.route
  }
  free(p: Point) {
    return (
      this.area.floors.some((r) => contains(r, p, -radius)) &&
      !this.area.walls.some((r) => contains(r, p, radius))
    )
  }
  clear(a: Point, b: Point) {
    const n = Math.max(1, Math.ceil(distance(a, b) / 2))
    for (let i = 1; i <= n; i++)
      if (!this.free({ x: a.x + ((b.x - a.x) * i) / n, y: a.y + ((b.y - a.y) * i) / n })) return false
    return true
  }
  private snap(p: Point) {
    if (this.free(p)) return p
    let best: Point | undefined,
      cost = 36
    for (const r of this.area.floors) {
      const q = {
        x: clamp(p.x, r.x + radius, r.x + r.width - radius),
        y: clamp(p.y, r.y + radius, r.y + r.height - radius),
      }
      const d = distance(p, q)
      if (d < cost && this.free(q)) {
        best = q
        cost = d
      }
    }
    // A click on the footprint of a small prop means walking up to it.
    for (const r of this.area.walls) {
      if (!contains(r, p, radius)) continue
      for (const q of [
        { x: r.x - radius - 1, y: p.y },
        { x: r.x + r.width + radius + 1, y: p.y },
        { x: p.x, y: r.y - radius - 1 },
        { x: p.x, y: r.y + r.height + radius + 1 },
      ]) {
        const d = distance(p, q)
        if (d < cost && this.free(q)) {
          best = q
          cost = d
        }
      }
    }
    return best
  }
  // A* on visible corners. Commit only after reaching a valid goal.
  go(point: Point): boolean {
    const route = this.plan(this.position, point)
    if (!route) return false
    this.route = route
    return true
  }
  plan(start: Point, point: Point): Point[] | undefined {
    const end = this.snap(point)
    if (!end) return undefined
    if (this.clear(start, end)) {
      return [end]
    }
    if (this.detour) {
      const path = this.detour(start, end)
      if (!path?.length) return undefined
      return path
    }
    const nodes = [...this.corners, end]
    const prev = new Map<Point, Point>()
    const open = new Set(nodes)
    const costs = nodes.map((n) => (this.clear(start, n) ? distance(start, n) : Infinity))
    while (open.size) {
      let pick = -1,
        best = Infinity
      nodes.forEach((n, i) => {
        const f = costs[i]! + distance(n, end)
        if (open.has(n) && f < best) {
          best = f
          pick = i
        }
      })
      const a = nodes[pick]
      if (!a) return undefined
      if (a === end) {
        const path = [end]
        for (let p = prev.get(end); p; p = prev.get(p)) path.unshift(p)
        return path
      }
      open.delete(a)
      nodes.forEach((b, j) => {
        if (!open.has(b)) return
        const length = this.edges[pick]?.[j] ?? (this.clear(a, b) ? distance(a, b) : Infinity)
        const cost = costs[pick]! + length
        if (cost < costs[j]!) {
          costs[j] = cost
          prev.set(b, a)
        }
      })
    }
    return undefined
  }
  cancel() {
    this.route = []
  }
  update(dt: number, axis: Point) {
    const p = this.position,
      manual = axis.x !== 0 || axis.y !== 0
    if (manual) this.cancel()
    let left = speed * Math.min(dt, 0.05)
    while (left > 0.001) {
      const target = this.route[0]
      if (!manual && !target) break
      const dx = target ? target.x - p.x : axis.x,
        dy = target ? target.y - p.y : axis.y
      const len = Math.hypot(dx, dy)
      if (len < 0.001) {
        this.route.shift()
        continue
      }
      const step = Math.min(left, 2, target ? len : Infinity)
      const x = p.x + (dx * step) / len,
        y = p.y + (dy * step) / len
      if (this.free({ x, y })) {
        p.x = x
        p.y = y
      } else if (target) {
        this.cancel()
        break
      } else if (this.free({ x, y: p.y })) p.x = x
      else if (this.free({ x: p.x, y })) p.y = y
      left -= step
      if (target && len <= step + 0.001) this.route.shift()
    }
  }
}
