import type { Point } from '../../src/MapLoader'
import type { MovementSystem } from '../../src/MovementSystem'
export const params = {
  gap: 36,
  look: 58,
  cell: 96,
  retry: 1.6,
  giveUp: 5,
  lease: 10,
  use: 4,
  slow: 102,
  fast: 162,
}
export const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)
export type Slot = { uid: string; stand: Point; action: string }
export type Ticket = { slot: Slot; id: string; using: boolean; end: number }
export class Book {
  slots = new Map<string, Ticket>()
  owners = new Map<string, Ticket>()
  reserve(id: string, slot: Slot, time: number) {
    if (this.slots.has(slot.uid) || this.owners.has(id)) return
    const t = { slot, id, using: false, end: time + params.lease }
    this.slots.set(slot.uid, t)
    this.owners.set(id, t)
    return t
  }
  arrive(t: Ticket, p: Point, time: number) {
    if (
      this.slots.get(t.slot.uid) !== t ||
      t.using ||
      time >= t.end ||
      dist(t.slot.stand, p) > 1
    )
      return false
    t.using = true
    t.end = time + params.use
    return true
  }
  release(t: Ticket) {
    if (this.slots.get(t.slot.uid) !== t) return false
    this.slots.delete(t.slot.uid)
    this.owners.delete(t.id)
    return true
  }
  expire(time: number) {
    const due = [...this.slots.values()].filter((t) => t.end <= time)
    due.forEach((t) => this.release(t))
    return due
  }
}
export function order<T extends { id: string }>(people: T[]) {
  return [...people].sort((a, b) => a.id.localeCompare(b.id))
}
export function actor(id: string, x: number, y: number, speed: number) {
  return {
    id,
    x,
    y,
    speed,
    path: [] as Point[],
    goal: { x, y },
    best: Infinity,
    stall: 0,
    retried: false,
    soft: 0,
    side: 0,
    until: 0,
    intent: '停留',
    phase: '',
    wake: 0,
  }
}
export type Actor = ReturnType<typeof actor>
export class Traffic {
  grid = new Map<number, Point[]>()
  stats = {
    plans: 0,
    replans: 0,
    checks: 0,
    longest: 0,
    abandon: 0,
    relax: 0,
    steps: 0,
    planMs: 0,
  }
  constructor(readonly nav: MovementSystem) {}
  route(a: Actor, p: Point, retry = false) {
    this.stats.plans++
    if (retry) this.stats.replans++
    const start = performance.now()
    const path = this.nav.free(p) ? this.nav.plan(a, p) : undefined
    this.stats.planMs += performance.now() - start
    a.goal = p
    a.path = path ?? []
    a.side = 0
    if (!retry) {
      a.retried = false
      a.stall = 0
      a.best = Infinity
    }
    return !!path
  }
  index(points: Point[]) {
    this.grid.clear()
    for (const p of points) {
      const k =
        Math.floor(p.x / params.cell) + 4096 * Math.floor(p.y / params.cell)
      const row = this.grid.get(k)
      if (row) row.push(p)
      else this.grid.set(k, [p])
    }
  }
  step(a: Actor, dt: number, time: number, narrow: boolean) {
    const t = a.path[0]
    if (!t) return 'arrived'
    const d = dist(a, t),
      step = Math.min(d, dt * a.speed)
    const dx = (t.x - a.x) / (d || 1),
      dy = (t.y - a.y) / (d || 1)
    const k =
      Math.floor(a.x / params.cell) + 4096 * Math.floor(a.y / params.cell)
    const near: Point[] = []
    for (const i of [-4096, 0, 4096])
      for (const j of [-1, 0, 1]) {
        for (const b of this.grid.get(k + i + j) ?? []) {
          if (a === b) continue
          this.stats.checks++
          if (dist(a, b) < params.look) near.push(b)
        }
      }
    // Lock the passing side briefly. Only the next few pixels are committed.
    if (
      near.some((b) => 'path' in b && Array.isArray(b.path) && b.path.length) &&
      !narrow &&
      a.stall > 0.45 &&
      a.soft <= time
    ) {
      a.soft = time + 1.1
      this.stats.relax++
    }
    const side = time < a.until ? a.side : 1
    for (const angle of narrow
      ? [0]
      : [
          0,
          side * 0.83,
          side * 1.36,
          ...(time < a.until ? [] : [-0.95, -1.36]),
        ]) {
      const vx = dx * Math.cos(angle) - dy * Math.sin(angle),
        vy = dy * Math.cos(angle) + dx * Math.sin(angle)
      const p = { x: a.x + vx * step, y: a.y + vy * step }
      if (
        near.some((b) => {
          const r = dist(a, b),
            close = (b.x - a.x) * vx + (b.y - a.y) * vy
          const soft =
            a.soft > time &&
            b !== this.nav.position &&
            'path' in b &&
            Array.isArray(b.path) &&
            b.path.length > 0
          const gap = soft ? 23 : params.gap
          return (
            dist(p, b) < Math.min(r, gap) - 1e-6 ||
            (close > 0 && r < gap + (soft ? 3 : 9) && close > r * 0.84)
          )
        })
      )
        continue
      if (!this.nav.clear(a, p)) continue
      if (angle && a.path.length === 1 && d < step * 2) continue
      this.stats.steps++
      Object.assign(a, p)
      if (angle) {
        a.side = Math.sign(angle)
        a.until = time + 0.42
      }
      if (dist(a, t) < 0.01) {
        a.path.shift()
        a.best = Infinity
        a.stall = 0
        return a.path.length ? 'walking' : 'arrived'
      }
      break
    }
    if (dist(a, t) < a.best - 0.4) {
      a.best = dist(a, t)
      a.stall = 0
    } else a.stall += dt
    this.stats.longest = Math.max(this.stats.longest, a.stall)
    if (a.stall >= params.giveUp) {
      this.stats.abandon++
      a.path = []
      return 'blocked'
    }
    if (a.stall >= params.retry && !a.retried) {
      a.retried = true
      if (!this.route(a, a.goal, true)) return 'blocked'
    }
    return a.stall > 0.2 ? 'waiting' : 'walking'
  }
}
