import { compose, adjustments, sceneId } from './rooms'
import { MapLoader } from '../src/MapLoader'
import { MovementSystem } from '../src/MovementSystem'
import { cpus } from 'node:os'
function sample(fn: () => unknown, n = 200) {
  for (let i = 0; i < 30; i++) fn()
  const times = Array.from({ length: n }, () => {
    const t = performance.now()
    fn()
    return performance.now() - t
  }).sort((a, b) => a - b)
  return {
    n,
    median: +times[Math.floor(n / 2)]!.toFixed(5),
    p95: +times[Math.ceil(0.95 * n) - 1]!.toFixed(5),
  }
}
const rows = []
for (const shell of ['wide', 'compact'] as const)
  for (const k of ['a', 'b'] as const) {
    const make = () => compose(shell, k, shell === 'compact' ? adjustments[k] : {})
    const data = make(),
      parse = () => MapLoader.parse(sceneId(shell, k), data)
    const area = parse(),
      nav = new MovementSystem(area)
    const pts = [area.spawn, ...area.targets.map((t) => t.stand)]
    const pairs = pts.flatMap((p) => pts.filter((q) => p !== q).map((q) => [p, q] as const))
    let i = 0
    rows.push({
      shell,
      k,
      solids: area.walls.length,
      compose: sample(make),
      parse: sample(parse),
      init: sample(() => new MovementSystem(area)),
      route: sample(() => {
        const [p, q] = pairs[i++ % pairs.length]!
        nav.position.x = p.x
        nav.position.y = p.y
        if (!nav.go(q)) throw Error('unreachable')
      }, 1200),
    })
  }
console.log(
  JSON.stringify(
    { unit: 'ms', cpu: cpus()[0]?.model, node: process.version, warmup: 30, rows },
    null,
    2,
  ),
)
