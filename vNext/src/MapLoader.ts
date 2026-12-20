export type Point = { x: number; y: number }
export type Rect = Point & { width: number; height: number }
export type MapKey = 'street' | 'room'
export type Target = Rect & { name: string; stand: Point; stands: Point[] } & (
    | { kind: 'door'; to: MapKey }
    | { kind: 'lamp' }
    | { kind: 'inspect'; detail: string }
  )
export type Art = Rect & { frame: string; depth: number; cut: number; sign: string }
export type Terrain = { data: number[]; columns: number; w: number; h: number }
export interface Area {
  key: MapKey
  width: number
  height: number
  art: Art[]
  ground?: Terrain
  spawn: Point
  floors: Rect[]
  walls: Rect[]
  targets: Target[]
}
export const contains = (r: Rect, p: Point, pad = 0) =>
  p.x >= r.x - pad && p.x <= r.x + r.width + pad && p.y >= r.y - pad && p.y <= r.y + r.height + pad
export const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)

type Feature = Rect & {
  id: number
  type: string
  name: string
  rotation: number
  gid?: number
  visible?: boolean
  properties?: { name: string; value: unknown }[]
}
type Tiled = {
  orientation: string
  width: number
  height: number
  tilewidth: number
  tileheight: number
  tilesets?: {
    firstgid: number
    image?: string
    objectalignment?: string
    tiles?: { id: number; image: string }[]
  }[]
  layers: {
    type: string
    data?: number[]
    image?: string
    objects?: Feature[]
    offsetx?: number
    offsety?: number
  }[]
}

// Supported Tiled subset: orthogonal finite map, one terrain sheet, image collection, points and axis-aligned rectangles.
export class MapLoader {
  static parse(key: MapKey, data: Tiled): Area {
    const width = data.width * data.tilewidth,
      height = data.height * data.tileheight
    if (
      data.orientation !== 'orthogonal' ||
      !(width > 0 && height > 0) ||
      data.layers.some((l) => l.offsetx || l.offsety) ||
      (key === 'room' && data.layers.find((l) => l.type === 'imagelayer')?.image !== '../art/room.png')
    )
      throw new Error('不支持的地图尺寸、图层偏移或底图 ' + key)
    let ground: Terrain | undefined
    const art: Art[] = []
    const gids = new Map<number, string>()
    if (key === 'street') {
      const cells = data.layers.find((l) => l.type === 'tilelayer')?.data
      const [base, collection] = data.tilesets ?? []
      if (
        !Array.isArray(cells) ||
        cells.length !== data.width * data.height ||
        base?.image !== '../dengshi/base.png' ||
        base.firstgid !== 1 ||
        cells.some((id) => !Number.isInteger(id) || id < 1 || id > 190) ||
        collection?.objectalignment !== 'bottom'
      )
        throw new Error('灯市街地面或景物图集不匹配')
      ground = { data: cells, columns: data.width, w: data.tilewidth, h: data.tileheight }
      for (const tile of collection.tiles ?? [])
        gids.set(
          collection.firstgid + tile.id,
          tile.image
            .split('/')
            .pop()!
            .replace(/\.png$/, ''),
        )
    }
    const objects = data.layers.flatMap((l) => l.objects ?? [])
    const ids = new Map(objects.map((o) => [o.id, o]))
    if (ids.size !== objects.length) throw new Error('重复的 Tiled 对象编号')
    for (const o of objects) {
      if (
        o.rotation ||
        ![o.x, o.y, o.width, o.height].every(Number.isFinite) ||
        'polygon' in o ||
        'ellipse' in o ||
        'polyline' in o ||
        !['floor', 'solid', 'anchor', 'spawn', 'door', 'lamp', 'inspect', 'art'].includes(o.type)
      )
        throw new Error('地图对象无效 ' + o.name)
    }
    const find = (type: string) => objects.filter((o) => o.type === type)
    const spawn = find('spawn')[0]
    if (!spawn || find('spawn').length !== 1 || !find('floor').length)
      throw new Error('需要唯一出生点和可通行区域')
    const targets: Target[] = []
    for (const o of objects) {
      const prop = (name: string) => o.properties?.find((p) => p.name === name)?.value
      if (o.type === 'art') {
        if (o.visible === false) continue
        const frame = o.gid ? gids.get(o.gid) : prop('frame')
        if (typeof frame !== 'string' || !o.width || !o.height) throw new Error('景物无效 ' + o.name)
        // Tileset alignment is bottom center. Rectangle objects use top left.
        const x = o.gid ? o.x : o.x + o.width / 2,
          y = o.gid ? o.y : o.y + o.height
        const footOffset: Record<string, number> = {
          tree: 19,
          fruit: 18,
          bench: 15,
          crates: 9,
          plants: 6,
        }
        const depth = Number(prop('depth') ?? y - (footOffset[frame] ?? 0))
        const cut = Number(prop('cut') ?? 0)
        if (!Number.isFinite(depth) || !Number.isFinite(cut) || cut < 0 || cut > 1)
          throw new Error('前景参数无效 ' + o.name)
        art.push({
          x,
          y,
          width: o.width,
          height: o.height,
          frame,
          depth,
          cut,
          sign: String(prop('sign') ?? ''),
        })
        continue
      }
      if (o.type !== 'door' && o.type !== 'lamp' && o.type !== 'inspect') continue
      const id = prop('stand'),
        stand = typeof id === 'number' ? ids.get(id) : undefined
      if (!stand || stand.type !== 'anchor') throw new Error('缺少站位 ' + o.name)
      const stands: Point[] = [stand]
      const other = prop('alternate')
      if (other !== undefined) {
        const alternate = typeof other === 'number' ? ids.get(other) : undefined
        if (!alternate || alternate.type !== 'anchor') throw new Error('副站位无效 ' + o.name)
        stands.push(alternate)
      }
      if (o.type === 'lamp') targets.push({ ...o, kind: 'lamp', stand, stands })
      else if (o.type === 'inspect') {
        const detail = prop('detail')
        if (typeof detail !== 'string') throw new Error('缺少查看内容 ' + o.name)
        targets.push({ ...o, kind: 'inspect', detail, stand, stands })
      } else {
        const to = prop('to')
        if (to !== 'room' && to !== 'street') throw new Error('入口未配对 ' + o.name)
        targets.push({ ...o, kind: 'door', stand, stands, to })
      }
    }
    if (!targets.some((t) => t.kind === 'door')) throw new Error('缺少出口')
    return {
      key,
      width,
      height,
      art,
      ...(ground ? { ground } : {}),
      spawn,
      floors: find('floor'),
      walls: find('solid'),
      targets,
    }
  }
}
