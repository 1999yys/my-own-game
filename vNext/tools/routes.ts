import type { Area } from '../src/MapLoader'
import { MovementSystem } from '../src/MovementSystem'

// During production, a snapped destination does not count as reaching a stand.
export function checkRoutes(area: Area, allPairs = false) {
  const nav = new MovementSystem(area)
  const points = [
    { uid: 'spawn', point: area.spawn },
    ...area.targets.flatMap((t) => t.stands.map((point) => ({ uid: t.uid, point }))),
  ]
  for (const start of allPairs ? points : points.slice(0, 1)) {
    nav.position.x = start.point.x
    nav.position.y = start.point.y
    for (const end of points)
      if (start !== end && (allPairs || end.uid !== 'spawn')) {
        const { x, y } = end.point
        if (!nav.go(end.point) || nav.path.at(-1)?.x !== x || nav.path.at(-1)?.y !== y)
          throw Error(area.key + '/' + start.uid + ' → ' + end.uid + ' 站位不可达')
      }
  }
  return nav
}
