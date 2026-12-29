import { type Area, type Point, contains } from '../../src/MapLoader'
import { MovementSystem } from '../../src/MovementSystem'

export const segments = ['A', 'B', 'C']
export function connect(source: Area) {
  const w = source.width
  const main = source.floors.find((f) => contains(f, source.spawn))!
  const walls = source.walls.filter((r) => !source.npcs.some((n) => contains(r, n.spawn)))
  const tile: Area = {
    ...source,
    art: source.art.filter((a) => !a.npcId),
    npcs: [],
    walls,
    targets: source.targets.filter((t) => t.kind !== 'door'),
    floors: source.floors.map((f) => (f === main ? { ...f, x: -16, width: w + 32 } : f)),
  }
  const shift = <T extends Point>(p: T, i: number) => ({ ...p, x: p.x + i * w })
  const width = w * segments.length
  const area: Area = {
    ...tile,
    width,
    camera: { ...source.camera, bounds: { ...source.camera.bounds, width } },
    floors: [
      { ...main, width: main.width + width - w },
      ...segments.flatMap((_, i) =>
        source.floors.filter((f) => f !== main).map((f) => shift(f, i)),
      ),
    ],
    walls: segments.flatMap((_, i) => walls.map((r) => shift(r, i))),
    targets: segments.flatMap((id, i) =>
      tile.targets.map((t) => ({
        ...shift(t, i),
        uid: id + '-' + t.uid,
        stand: shift(t.stand, i),
        stands: t.stands.map((p) => shift(p, i)),
      })),
    ),
  }
  // One template graph. Each query translates its endpoints, never the active route.
  const local = new MovementSystem(tile)
  const index = (x: number) => Math.floor(x / w)
  const movement = new MovementSystem(area, area.spawn, (from, to) => {
    const out: Point[] = []
    const last = index(to.x),
      step = Math.sign(last - index(from.x))
    let start = from
    for (let i = index(from.x); ; i += step) {
      const target = i === last ? to : { x: (step > 0 ? i + 1 : i) * w, y: source.spawn.y }
      Object.assign(local.position, shift(start, -i))
      if (!local.go(shift(target, -i))) return
      out.push(...local.path.map((p) => shift(p, i)))
      if (i === last) return out
      start = target
    }
  })
  return { area, tile, movement, index }
}
