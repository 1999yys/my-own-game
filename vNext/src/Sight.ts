import { distance, contains, type Point, type Rect } from './MapLoader'
export function sight(observer: Point, subject: Point, walls: Rect[], range: number, north: boolean) {
  const d = distance(observer, subject)
  const facing = (observer.y - subject.y) * (north ? -1 : 1) > d * 0.25
  if (d > range) return { clear: false, facing }
  const n = Math.ceil(d)
  for (let i = 0; i <= n; i++) {
    const p = {
      x: observer.x + ((subject.x - observer.x) * i) / (n || 1),
      y: observer.y + ((subject.y - observer.y) * i) / (n || 1),
    }
    if (walls.some((w) => contains(w, p))) return { clear: false, facing }
  }
  return { clear: true, facing }
}
