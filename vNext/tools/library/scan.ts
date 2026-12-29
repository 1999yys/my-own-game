import { openSync, readSync, closeSync, readFileSync } from 'node:fs'
import { catalog, type SceneSpec, type FrameSpec } from '../../src/scenes'
import { MapLoader, type Area } from '../../src/MapLoader'
import { entries, categories, scopes, statuses, type Entry } from '../../src/assets/registry'

type Use = {
  scene: string
  name: string
  key: string
  kind: '底图' | '地面图集' | 'Tiled 图块' | '景物' | '动态声明' | '可选配置'
  size?: number[]
  point?: number[]
  owner?: string
}
type Link = { id: string; owner: string; frame: string; count: number }
type RecordView = Entry & { pixels: number[]; uses: Use[]; needs: Link[]; errors: string[] }
type MapData = Parameters<typeof MapLoader.parse>[1]
const signature = (s: FrameSpec) => [s.file, ...(s.crop ?? [])].join('|')
const validPath = (s: string) =>
  /^\/(?:[\w-]+\/)*[\w-]+\.png$/.test(s) && !s.startsWith('/artifacts/')
const local = (s: string) => (s.startsWith('/test-scenes/') ? '.' : 'public') + s
function dimensions(path: string) {
  const fd = openSync(local(path), 'r')
  try {
    const buf = Buffer.alloc(24)
    if (
      readSync(fd, buf) !== 24 ||
      buf.toString('hex', 0, 8) !== '89504e470d0a1a0a' ||
      buf.toString('ascii', 12, 16) !== 'IHDR'
    )
      throw Error()
    return [buf.readUInt32BE(16), buf.readUInt32BE(20)]
  } finally {
    closeSync(fd)
  }
}
export function scan(
  list: Entry[] = entries,
  scenes: ReadonlyMap<string, SceneSpec> = catalog,
  overrides: ReadonlyMap<string, MapData> = new Map(),
) {
  const errors = new Set<string>(),
    byId = new Map<string, RecordView>(),
    bySource = new Map<string, RecordView[]>()
  const bound = new Map<string, RecordView>(),
    seen = new Set<string>(),
    sizes = new Map<string, number[]>()
  const pending: {
    scene: string
    key: string
    kind: string
    file: string
    crop?: readonly number[]
  }[] = []
  function check(src: FrameSpec, where: string, record?: RecordView) {
    const fail = (s: string) => {
      errors.add(where + ' · ' + s)
      record?.errors.push(s)
    }
    if (!validPath(src.file)) {
      fail('非法资源路径')
      return []
    }
    if (!sizes.has(src.file)) {
      try {
        sizes.set(src.file, dimensions(src.file))
      } catch {
        sizes.set(src.file, [])
      }
    }
    const size = sizes.get(src.file)!
    if (!size[0] || !size[1]) fail('来源缺失或 PNG 无效 ' + src.file)
    if (src.crop) {
      const [x, y, w, h] = src.crop
      if (
        src.crop.length !== 4 ||
        !src.crop.every(Number.isInteger) ||
        x < 0 ||
        y < 0 ||
        w <= 0 ||
        h <= 0 ||
        x + w > size[0]! ||
        y + h > size[1]!
      )
        fail('裁框越界 ' + src.crop.join(','))
    }
    return size
  }
  for (const e of list) {
    if (byId.has(e.id)) errors.add('重复 ID ' + e.id)
    if (
      !/^[a-z][a-z0-9]*(?:-[a-z0-9]+)*(?:\.[a-z][a-z0-9]*(?:-[a-z0-9]+)*)+$/.test(e.id) ||
      !e.name.trim() ||
      !categories.includes(e.category) ||
      !statuses.includes(e.status) ||
      !scopes.includes(e.scope)
    )
      errors.add('登记字段无效 ' + e.id)
    const r: RecordView = { ...e, pixels: [], needs: [], uses: [], errors: [] }
    r.pixels = check(e.source, e.id, r)
    if (!validPath(e.source.file)) r.source = { file: '' }
    byId.set(e.id, r)
    const sig = signature(e.source)
    bySource.set(sig, [...(bySource.get(sig) ?? []), r])
    for (const key of e.bindings ?? []) {
      if (bound.has(key)) errors.add('重复映射 ' + key)
      bound.set(key, r)
    }
  }
  const areas = new Map<string, Area>()
  for (const [id, s] of scenes) {
    let map: MapData
    try {
      map = overrides.get(id) ?? JSON.parse(readFileSync(local(s.map), 'utf8'))
    } catch {
      errors.add(id + ' 地图缺失或损坏')
      continue
    }
    // Preflight the same Tiled tool and pen references to retain the missing key in diagnostics.
    for (const l of map.layers) {
      const root = l.properties?.find((p) => p.name === 'owner')?.value
      for (const o of l.objects ?? []) {
        if (!((o.type === 'mark' && o.name === 'rest') || (o.type === 'zone' && o.name === 'run')))
          continue
        const prop = (key: string) => o.properties?.find((p) => p.name === key)?.value
        const owner = l.objects?.find((t) => t.id === (prop('owner') ?? root))
        const uid = owner?.properties?.find((p) => p.name === 'uid')?.value
        for (const key of String(prop(o.name === 'rest' ? 'frame' : 'frames') ?? '')
          .split(',')
          .map((k) => k.trim())) {
          if (!Object.hasOwn(s.effects ?? {}, key))
            errors.add(id + '/' + uid + ' ' + owner?.name + ' 缺少必需帧 ' + key)
        }
      }
    }
    function register(key: string, source: FrameSpec, kind: Use['kind'], extra: Partial<Use> = {}) {
      const mapping = id + '/' + key
      seen.add(mapping)
      check(source, mapping)
      const candidates = bySource.get(signature(source)) ?? []
      const asserted = bound.get(mapping)
      if (asserted && !candidates.includes(asserted)) {
        errors.add(mapping + ' 来源与映射不符 ' + asserted.id)
        return
      }
      if (!asserted && candidates.length > 1) {
        errors.add(mapping + ' 来源不唯一，请指定映射')
        return
      }
      const r = asserted ?? candidates[0]
      if (!r) {
        if (validPath(source.file)) pending.push({ scene: id, key, kind, ...source })
        return
      }
      r.uses.push({ scene: id, name: s.name, key, kind, ...extra })
      return r
    }
    let a: Area
    try {
      a = MapLoader.parse(id, map, scenes)
      areas.set(id, a)
    } catch (e) {
      errors.add(String(e))
      continue
    }
    register('ground', { file: a.image }, a.ground ? '地面图集' : '底图', {
      size: [a.width, a.height],
    })
    const art = new Map<string, RecordView | undefined>()
    for (const item of a.art)
      art.set(
        item.frame,
        register(item.frame, item.source, item.frame.startsWith('tile-') ? 'Tiled 图块' : '景物', {
          size: [item.width, item.height],
          point: [item.x, item.y],
        }),
      )
    for (const [key, src] of Object.entries(s.frames ?? {}))
      if (!art.has(key)) register(key, src, '可选配置')
    // Legacy layers may contain several sub-pens sharing a single registered structure.
    const subjects = new Map<string, RecordView>()
    const deps = [...a.life.tools.map((t) => ({ ...t, frames: [t.frame] })), ...a.life.pens]
    for (const layer of map.layers) {
      const root = layer.properties?.find((p) => p.name === 'owner')?.value
      if (root === undefined) continue
      const objects = layer.objects ?? []
      const prop = (o: (typeof objects)[number], name: string) =>
        o.properties?.find((p) => p.name === name)?.value
      const hosts = objects.filter(
        (o) =>
          o.type === 'art' &&
          o.visible !== false &&
          art.get(String(prop(o, 'frame')))?.category === '设施',
      )
      for (const o of objects) {
        if (o.id !== root && prop(o, 'owner') !== o.id) continue
        const uid = String(prop(o, 'uid'))
        if (!deps.some((d) => d.uid === uid)) continue
        const local = hosts.filter((h) => (prop(h, 'owner') ?? root) === o.id)
        const candidates = local.length
          ? local
          : hosts.filter((h) => (prop(h, 'owner') ?? root) === root)
        if (candidates.length !== 1) {
          errors.add(id + '/' + uid + ' 设施主体数量异常 ' + candidates.length)
          continue
        }
        subjects.set(uid, art.get(String(prop(candidates[0]!, 'frame')))!)
      }
    }
    for (const [key, src] of Object.entries(a.effects)) {
      const owners = deps.filter((d) => d.frames.includes(key))
      if (!owners.length) register(key, src, '动态声明')
      for (const d of owners) {
        const owner = id + '/' + d.uid
        const r = register(key, src, '动态声明', { owner })
        const host = subjects.get(d.uid)
        if (!r || !host) {
          errors.add(owner + ' 未登记设施或依赖 ' + key)
          continue
        }
        const w = src.crop?.[2] ?? r.pixels[0],
          h = src.crop?.[3] ?? r.pixels[1]
        if (w && h) r.uses.at(-1)!.size = [d.size, (d.size * h) / w]
        host.needs.push({
          id: r.id,
          frame: key,
          owner,
          count: d.frames.filter((n) => n === key).length,
        })
      }
    }
  }
  if (areas.size === scenes.size)
    try {
      MapLoader.validateLinks(areas)
    } catch (e) {
      errors.add(String(e))
    }
  for (const [key, r] of bound) if (!seen.has(key)) errors.add('无效映射 ' + key + ' → ' + r.id)
  return { items: [...byId.values()], pending, errors: [...errors], scenes: areas.size }
}
export type Index = ReturnType<typeof scan>
