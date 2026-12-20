import { contains, distance, type Area, type Point, type Target } from './MapLoader'
import type { MovementSystem } from './MovementSystem'

export class InteractionSystem {
  private selected: Target | undefined
  constructor(
    private area: Area,
    private movement: MovementSystem,
  ) {}
  hit(p: Point) {
    return this.area.targets.find((t) => contains(t, p))
  }
  click(p: Point) {
    const target = this.hit(p)
    const from = this.movement.position
    const candidates = target
      ? [...target.stands].sort((a, b) => distance(from, a) - distance(from, b))
      : [p]
    if (!candidates.some((stand) => this.movement.go(stand))) return false
    this.selected = target
    return true
  }
  release() {
    this.selected = undefined
  }
  nearby(): Target | undefined {
    const p = this.movement.position
    const close = (t: Target) => t.stands.some((a) => distance(p, a) <= 68 && this.movement.clear(p, a))
    if (this.selected && close(this.selected)) return this.selected
    return this.area.targets.find(close)
  }
}
