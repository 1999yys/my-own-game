import { readFileSync } from 'node:fs'
import { MapLoader, type Feature, type Point } from '../src/MapLoader'
import { checkRoutes } from './routes'

type Property = { name: string; type: string; value: unknown }
type Layer = {
  data?: number[]
  id: number
  name: string
  type: string
  image?: string
  offsetx?: number
  offsety?: number
  properties?: Property[]
  objects?: (Omit<Feature, 'properties'> & { properties: Property[] })[]
}
export type MapFile = Omit<Parameters<typeof MapLoader.parse>[1], 'layers'> & {
  layers: Layer[]
  nextlayerid: number
  nextobjectid: number
}
export type Placement = Point & { uid: string; detail?: string }
const source = JSON.parse(readFileSync('public/maps/yard.tmj', 'utf8')) as MapFile
function field(o: { properties?: Property[] }, key: string) {
  const p = o.properties?.find((p) => p.name === key)
  if (!p) throw Error('缺少 ' + key)
  return p
}
// The original Tiled layer is the sole definition. Coordinates are relative to its offset.

function template(action: string, id: string) {
  const layers = source.layers.filter((l) =>
    l.objects?.some((o) => o.properties?.some((p) => p.name === 'action' && p.value === action)),
  )
  if (layers.length !== 1) throw Error('需要唯一模板层 ' + action)
  return { id, layer: layers[0]! }
}
export const well = template('water', 'prefab.well.standard')
export const mill = template('grind', 'prefab.mill.standard')

export function expand(
  scene: string,
  target: MapFile,
  input: (Placement & { prefab: typeof well })[],
) {
  const map = structuredClone(target)
  let layerId = Math.max(map.nextlayerid ?? 1, ...target.layers.map((l) => l.id + 1))
  let objectId = Math.max(
    map.nextobjectid ?? 1,
    ...target.layers.flatMap((l) => l.objects?.map((o) => o.id + 1) ?? []),
  )
  for (const { prefab, uid, x, y, detail } of input) {
    const layer = structuredClone(prefab.layer)
    Object.assign(layer, { id: layerId++, name: prefab.id + ' · ' + uid, offsetx: x, offsety: y })
    const ids = new Map<number, number>()
    for (const o of layer.objects!) {
      ids.set(o.id, objectId)
      o.id = objectId++
    }
    for (const item of [layer, ...layer.objects!])
      for (const p of item.properties ?? []) {
        if (p.type !== 'object') continue
        const next = ids.get(Number(p.value))
        if (next === undefined) throw Error(uid + ' 外部引用 ' + p.name)
        p.value = next
      }
    const owner = layer.objects!.find((o) => o.id === field(layer, 'owner').value)!
    for (const o of layer.objects!) {
      const child = o.properties?.find((p) => p.name === 'uid')
      if (child) child.value = o === owner ? uid : uid + '-' + child.value
    }
    if (detail !== undefined) field(owner, 'detail').value = detail
    map.layers.push(layer)
  }
  map.nextlayerid = layerId
  map.nextobjectid = objectId
  const area = MapLoader.parse(scene, map)
  const hosts = area.targets.filter((t) => t.action === 'water' || t.action === 'grind')
  for (const [i, a] of hosts.entries())
    for (const b of hosts.slice(i + 1)) {
      if (
        a.x < b.x + b.width &&
        b.x < a.x + a.width &&
        a.y < b.y + b.height &&
        b.y < a.y + a.height
      )
        throw Error(a.uid + ' / ' + b.uid + ' 设施热区重叠')
    }
  checkRoutes(area)
  return map
}
