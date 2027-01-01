import type Phaser from 'phaser'
import type { MovementSystem } from '../../src/MovementSystem'

export const frames = [
  '正站',
  '正迈一',
  '正迈二',
  '背站',
  '背迈一',
  '背迈二',
  '右站',
  '右迈一',
  '右迈二',
  '左站',
  '左迈一',
  '左迈二',
  '正坐',
]
export const variants = ['A1', 'A3', 'C1', 'C3', 'D1', 'D3', 'B1', 'B3']
export const options = { small: false, adapt: false }
export function lookKey(i: number, small = options.small) {
  return variants[i] + (small ? '95' : '100')
}
export function gait(x: number, y: number, track = false) {
  let phase = 0,
    direction = 0,
    distance = 0
  return (px: number, py: number, length: number, stride = 1) => {
    const dx = px - x,
      dy = py - y,
      d = Math.hypot(dx, dy)
    x = px
    y = py
    if (d < 0.001) {
      phase = 0
      return track ? direction * 10 + 4 : direction
    }
    const side = Math.abs(dx) > 0.75 * Math.abs(dy)
    const next = side ? (dx > 0 ? 6 : 9) : dy > 0 ? 0 : 3
    if (
      (direction === 6 && next === 9) ||
      (direction === 9 && next === 6) ||
      (Math.abs(direction - next) === 3 && next < 6 && direction < 6)
    )
      phase = 0
    direction = next
    distance =
      track || options.adapt ? Math.max(side ? 78 : 72, (length * (side ? 100 : 80)) / 156) : length
    phase = (phase + d / (distance * stride)) % 1
    if (track) return direction * 10 + Math.floor(phase * 4)
    return direction + [1, 0, 2, 0][Math.floor(phase * 4)]!
  }
}

type Image = Phaser.GameObjects.Image
export function motion(scene: Phaser.Scene, move: MovementSystem, length: number) {
  const walk = gait(move.position.x, move.position.y)
  const paths = new Map<
    Image,
    { x: number; y: number; walk: ReturnType<typeof gait>; range: number; axis: 'x' | 'y' }
  >()
  let lastX = move.position.x,
    lastY = move.position.y
  let bench: Image | undefined
  function reset() {
    paths.clear()
    bench?.destroy()
    bench = undefined
  }
  return {
    reset,
    update(actors: { body: Image; shade: Image }[], pose: number, stand: () => void) {
      const p = move.position
      const step = walk(p.x, p.y, length)
      const moved = lastX !== p.x || lastY !== p.y
      lastX = p.x
      lastY = p.y
      if (pose === 13 && moved) {
        stand()
        pose = 0
      }
      if (pose === 13 && !bench && scene.textures.exists('b56:stool')) {
        const s = actors[0]!.body.scaleX * 2
        bench = scene.add
          .image(p.x, p.y - 56 * s, 'b56:stool')
          .setOrigin(29 / 59, 9 / scene.textures.get('b56:stool').getSourceImage().height)
          .setScale(s)
          .setDepth(p.y - 0.2)
      }
      if (pose !== 13 && bench) {
        bench.destroy()
        bench = undefined
      }
      for (let i = 1; i < actors.length; i++) {
        const { body, shade } = actors[i]!
        let path = paths.get(body)
        if (!path) {
          const { x, y } = body
          const axis = i % 3 ? 'x' : 'y'
          let range = 0
          for (let r = 1; r <= 36; r++) {
            if (![-1, 1].every((sign) => move.free({ x, y, [axis]: body[axis] + sign * r }))) break
            range = r
          }
          path = { x, y, walk: gait(x, y), range, axis }
          paths.set(body, path)
        }
        const { x, y, range, axis } = path
        const u = (scene.time.now / 1000 + i * 0.243) % 1.8
        const offset =
          range * (u < 0.6 ? u / 0.3 - 1 : u < 0.9 ? 1 : u < 1.5 ? 1 - (u - 0.9) / 0.3 : -1)
        const px = x + (axis === 'x' ? offset : 0),
          py = y + (axis === 'y' ? offset : 0)
        const f = String(path.walk(px, py, length))
        body.setPosition(px, py).setDepth(py).setFrame(f)
        shade
          .setPosition(px, py)
          .setDepth(py - 0.1)
          .setFrame(f)
      }
      return pose ? pose - 1 : step
    },
  }
}
