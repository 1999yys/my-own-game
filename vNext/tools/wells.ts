import { readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { catalog } from '../src/scenes'
import { expand, well, type Placement, type MapFile } from './expand'
export const placements: Placement[] = [
  { uid: 'spring', x: 822, y: 588 },
  { uid: 'brook', x: 565, y: 804, detail: '南边的井绳上沾了几滴水。' },
]
export const scene = 'r04-wells'
const source = JSON.parse(readFileSync('public/maps/yard.tmj', 'utf8')) as MapFile
export function generate(input = placements) {
  const map = structuredClone(source)
  map.layers = map.layers.filter((l) => l.id !== well.layer.id)
  for (const l of map.layers) {
    if (l.image) l.image = '../public/maps/' + l.image
    // No links from the sandbox into production scenes.
    if (l.objects) l.objects = l.objects.filter((o) => o.type !== 'door' && o.type !== 'entry')
  }
  return expand(
    scene,
    map,
    input.map((p) => ({ ...p, prefab: well })),
  )
}
if (resolve(process.argv[1]!) === fileURLToPath(import.meta.url)) {
  const map = generate()
  const path = '.' + catalog.get(scene)!.map
  writeFileSync(path, JSON.stringify(map, null, 2) + '\n')
  console.log(path, placements)
}
