import type Phaser from 'phaser'
import type { Pen } from './Facilities'
import { distance, type Point } from './MapLoader'
type Image = Phaser.GameObjects.Image
export class Animals {
  private elapsed = 0
  get count() {
    return this.animals.length
  }
  private readonly animals: {
    sprite: Image
    index: number
    pen: Pen
    next: number
    x: number
    y: number
  }[] = []
  constructor(pens: Pen[], sprite: (id: string, x: number, y: number, w: number) => Image) {
    for (const [j, pen] of pens.entries())
      pen.frames.forEach((id, i) => {
        const x = pen.box.x + ((i + 0.5) * pen.box.width) / pen.frames.length,
          y = pen.box.y + pen.box.height * (0.35 + 0.2 * (i % 3))
        this.animals.push({
          sprite: sprite(id, x, y, pen.size),
          index: i,
          pen,
          next: i * 0.61 + j * 0.27,
          x,
          y,
        })
      })
  }
  update(dt: number, feet: Point, active?: string) {
    this.elapsed += dt
    for (const a of this.animals) {
      const s = a.sprite,
        p = a.pen,
        b = p.box,
        i = a.index,
        feeding = active === p.uid
      const close = distance(s, feet) < 86
      if (feeding) {
        a.x = Math.max(
          b.x,
          Math.min(b.x + b.width, p.feed.x + (i - (p.frames.length - 1) / 2) * p.size * 0.64),
        )
        a.y = Math.min(b.y + b.height, p.feed.y + i * 3)
        a.next = this.elapsed + 0.6
      } else if (this.elapsed > a.next) {
        const lane = b.width / p.frames.length
        const inset = Math.min(lane * 0.4, p.size * 0.3)
        a.x = b.x + i * lane + inset + Math.random() * (lane - 2 * inset)
        a.y = b.y + Math.random() * b.height
        if (close) a.y = b.y + Math.random() * b.height * 0.4
        a.next = this.elapsed + 2 + Math.random() * 3
      }
      const dx = a.x - s.x,
        dy = a.y - s.y,
        d = Math.hypot(dx, dy),
        stride = Math.min(1, (dt * (close ? 58 : 32)) / Math.max(0.1, d))
      if (Math.abs(dx) > 1) s.setFlipX(dx > 0)
      s.x += dx * stride
      s.y += dy * stride
      const phase = this.elapsed * (6 + i * 0.7) + i * 2.1
      s.setDepth(s.y).setAngle(
        (s.flipX ? 1 : -1) * (d > 2 ? Math.sin(phase * 2) * 4 : Math.max(0, Math.sin(phase)) * 16),
      )
      s.setOrigin(0.5, 1 + (p.hops && d > 2 ? 0.12 * Math.abs(Math.sin(phase)) : 0))
    }
  }
}
