import { facilities, type Facilities } from './Facilities'
import {
  catalog,
  defaultCamera,
  defaultPlayer,
  type Box,
  type CameraSpec,
  type FrameSpec,
  type SceneSpec,
  type Track,
} from './scenes'

export type Point = { x: number; y: number }
export type Rect = Box
export type MapKey = string
export type Target = Rect & {
  action: string
  face: string
  private: boolean
  connection: string
  uid: string
  name: string
  stand: Point
  stands: Point[]
} & (
    | { kind: 'door'; reserved: boolean; to: string; entry: string; label: string }
    | { kind: 'seat' }
    | { kind: 'lamp' }
    | { kind: 'inspect'; detail: string }
  )
export type Art = Rect & {
  motion: 'fire' | 'steam' | 'none'
  flipX: boolean
  npcId?: string
  frame: string
  source: FrameSpec
  depth: number
  cut: number
  sign: string
  shadow: 'none' | 'prop' | 'tree' | 'facade' | 'actor'
  occludes: boolean
  bob: number
  duration: number
}
export type Resident = { uid: string; spawn: Point; zone: Rect; body: Rect }
export interface Area {
  key: string
  name: string
  region: string
  width: number
  height: number
  image: string
  camera: CameraSpec & { bounds: Rect }
  player: typeof defaultPlayer
  tracks: { channel: 'music' | 'ambience'; track: Track }[]
  ground?: { data: number[]; columns: number; w: number; h: number; tileCount: number }
  spawn: Point
  life: Facilities
  entries: Map<string, Point & { face?: string }>
  floors: Rect[]
  walls: Rect[]
  effects: Record<string, FrameSpec>
  art: Art[]
  npcs: Resident[]
  targets: Target[]
}
export const contains = (r: Rect, p: Point, pad = 0) =>
  p.x >= r.x - pad && p.x <= r.x + r.width + pad && p.y >= r.y - pad && p.y <= r.y + r.height + pad
export const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)

export type Feature = Rect & {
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
  infinite?: boolean
  width: number
  height: number
  tilewidth: number
  tileheight: number
  tilesets?: {
    firstgid: number
    image?: string
    objectalignment?: string
    tilecount: number
    columns: number
    tilewidth: number
    tileheight: number
    margin?: number
    spacing?: number
    tiles?: { id: number; image: string }[]
  }[]
  layers: {
    type: string
    data?: number[]
    image?: string
    properties?: Feature['properties']
    objects?: Feature[]
    x?: number
    y?: number
    offsetx?: number
    offsety?: number
    width?: number
    height?: number
  }[]
}

// Maps outside public/ can point at the same files in Tiled as their production counterparts.
function imagePath(spec: SceneSpec, path: string) {
  return new URL(path, 'https://local.invalid' + spec.map).pathname.replace(/^\/public\//, '/')
}

function background(spec: SceneSpec, data: Tiled): Pick<Area, 'image' | 'ground'> {
  const layers = data.layers.filter((l) => l.type === 'tilelayer' || l.type === 'imagelayer')
  const l = layers[0]
  if (layers.length !== 1 || !l) throw new Error('需要一个地面图块层或图像层')
  if (l.type === 'imagelayer' && l.image) return { image: imagePath(spec, l.image) }
  const base = data.tilesets?.find((t) => t.firstgid === 1)
  if (
    !base?.image ||
    !Number.isInteger(base.tilecount) ||
    base.spacing ||
    base.margin ||
    base.tileheight !== data.tileheight ||
    base.tilewidth !== data.tilewidth ||
    !Array.isArray(l.data) ||
    l.width !== data.width ||
    l.height !== data.height ||
    l.data.length !== data.width * data.height ||
    l.data.some((gid) => !Number.isInteger(gid) || gid < 1 || gid > base.tilecount)
  )
    throw new Error('地面图块尺寸、编号或数量不符')
  return {
    image: imagePath(spec, base.image),
    ground: {
      data: l.data,
      columns: data.width,
      w: data.tilewidth,
      h: data.tileheight,
      tileCount: base.tilecount,
    },
  }
}

function prop(o: Feature, name: string) {
  return o.properties?.find((p) => p.name === name)?.value
}
function text(o: Feature, name: string, otherwise?: string) {
  const value = prop(o, name) ?? otherwise
  if (typeof value !== 'string' || !value.trim()) throw new Error(o.name + ' 缺少 ' + name)
  return value
}
function number(o: Feature, name: string, fallback: number) {
  const value = prop(o, name) ?? fallback
  if (typeof value !== 'number' || !Number.isFinite(value)) throw new Error(o.name + ' 数值无效 ' + name)
  return value
}

function artwork(o: Feature, spec: SceneSpec, tiles: Map<number, FrameSpec>): Art {
  const frame = o.gid ? 'tile-' + o.gid : text(o, 'frame')
  if (!o.gid && frame.startsWith('tile-')) throw new Error('帧名不能以 tile- 开头 ' + frame)
  const source = o.gid ? tiles.get(o.gid) : spec.frames?.[frame]
  if (!source?.file) throw new Error('景物资源未定义 ' + o.name)
  const x = o.gid ? o.x : o.x + o.width / 2,
    y = o.gid ? o.y : o.y + o.height
  const cut = number(o, 'cut', 0),
    bob = number(o, 'bob', 0),
    duration = number(o, 'duration', 0)
  const motion = text(o, 'motion', 'none')
  if (motion !== 'fire' && motion !== 'steam' && motion !== 'none') throw new Error(o.name + ' motion')
  const shadow = text(o, 'shadow', o.type === 'npc' ? 'actor' : 'prop')
  if (
    shadow !== 'none' &&
    shadow !== 'actor' &&
    shadow !== 'prop' &&
    shadow !== 'tree' &&
    shadow !== 'facade'
  )
    throw new Error('未知投影方式 ' + shadow)
  if (cut < 0 || cut > 1 || (bob && duration <= 0)) throw new Error('前景或动画参数无效 ' + o.name)
  return {
    x,
    y,
    width: o.width,
    height: o.height,
    source,
    frame,
    motion,
    flipX: prop(o, 'flipX') === true,
    cut,
    bob,
    duration,
    shadow,
    depth: number(o, 'depth', y - number(o, 'footOffset', 0)),
    sign: String(prop(o, 'sign') ?? ''),
    occludes: prop(o, 'occludes') === true,
  }
}

// One orthogonal finite ground, plus Tiled object layers. All positions are world units.
export class MapLoader {
  static parse(key: string, data: Tiled, scenes: ReadonlyMap<string, SceneSpec> = catalog): Area {
    try {
      return this.read(key, data, scenes)
    } catch (e) {
      throw new Error(key + ' / ' + (e instanceof Error ? e.message : String(e)))
    }
  }
  private static read(key: string, data: Tiled, scenes: ReadonlyMap<string, SceneSpec>): Area {
    const spec = scenes.get(key)
    if (!spec) throw new Error('未注册场景 ' + key)
    const width = data.width * data.tilewidth,
      height = data.height * data.tileheight
    if (
      data.orientation !== 'orthogonal' ||
      data.infinite ||
      ![data.width, data.height, data.tilewidth, data.tileheight].every(
        (n) => Number.isInteger(n) && n > 0,
      ) ||
      data.layers.some(
        (l) =>
          l.x ||
          l.y ||
          ((l.offsetx || l.offsety) && l.type !== 'objectgroup') ||
          !['tilelayer', 'imagelayer', 'objectgroup'].includes(l.type),
      )
    )
      throw new Error('不支持的地图或图层偏移 ' + key)
    const ground = background(spec, data)
    const camera = spec.camera ?? defaultCamera
    const bounds = camera.bounds ?? { x: 0, y: 0, width, height }
    if (
      !(
        bounds.x >= 0 &&
        bounds.y >= 0 &&
        bounds.width > 0 &&
        bounds.height > 0 &&
        bounds.x + bounds.width <= width &&
        bounds.y + bounds.height <= height
      )
    )
      throw new Error('镜头边界越界 ' + key)
    const tiles = new Map<number, FrameSpec>()
    for (const set of data.tilesets ?? []) {
      if (!set.tiles || set.image) continue
      if (set.objectalignment !== 'bottom') throw new Error('景物图块集请使用底中锚点')
      for (const t of set.tiles)
        tiles.set(set.firstgid + t.id, {
          file: imagePath(spec, t.image),
        })
    }
    const groups = new Map<string, Point>(),
      owners = new Map<number, string>()
    const objects = data.layers.flatMap((l) => {
      const root = l.properties?.find((p) => p.name === 'owner')?.value
      const x = l.offsetx ?? 0,
        y = l.offsety ?? 0
      if (root === undefined) {
        if (x || y || l.objects?.some((o) => prop(o, 'owner') !== undefined))
          throw new Error('对象层偏移或子物件需要 owner')
        return l.objects ?? []
      }
      const item = l.objects?.find((o) => o.id === root)
      if (!item || !['inspect', 'door', 'seat', 'lamp'].includes(item.type))
        throw new Error('无效物件引用 owner ' + String(root))
      const uid = text(item, 'uid')
      if (groups.has(uid)) throw new Error('重复的对象 ID ' + uid)
      groups.set(uid, { x, y })
      return l.objects!.map((o) => {
        // A shared building can contain several independently operated facilities.
        const child = prop(o, 'owner')
        let owner = uid
        if (child !== undefined) {
          const local = l.objects!.find((part) => part.id === child)
          if (!local || local.type !== 'inspect' || prop(local, 'owner') !== child)
            throw new Error('无效的同层 owner ' + child)
          owner = text(local, 'uid')
          if (o.id === child) {
            if (groups.has(owner)) throw new Error('重复的对象 ID ' + owner)
            groups.set(owner, { x, y })
          }
        }
        owners.set(o.id, owner)
        return {
          ...o,
          x: o.x + x,
          y: o.y + y,
          properties: (o.properties ?? []).map((p) =>
            p.name === 'depth' && typeof p.value === 'number' ? { ...p, value: p.value + y } : p,
          ),
        }
      })
    })
    const ids = new Map(objects.map((o) => [o.id, o]))
    if (ids.size !== objects.length)
      throw new Error('重复的 Tiled 对象编号 ' + objects.find((o) => ids.get(o.id) !== o)?.id)
    const find = (type: string) => objects.filter((o) => o.type === type)
    for (const o of objects) {
      if (o.type === 'floor' && (o.x < 0 || o.y < 0 || o.x + o.width > width || o.y + o.height > height))
        throw new Error('通行面越界 ' + o.name)
      if (
        o.rotation ||
        ![o.x, o.y, o.width, o.height].every(Number.isFinite) ||
        'polygon' in o ||
        'ellipse' in o ||
        'polyline' in o ||
        ![
          'floor',
          'solid',
          'anchor',
          'spawn',
          'entry',
          'door',
          'seat',
          'lamp',
          'inspect',
          'art',
          'npc',
          'npcZone',
          'mark',
          'zone',
          'sight',
        ].includes(o.type) ||
        (!['anchor', 'spawn', 'entry', 'mark'].includes(o.type) && !(o.width > 0 && o.height > 0))
      )
        throw new Error('地图对象无效 ' + (owners.get(o.id) ?? o.id) + '/' + o.name)
    }
    const spawn = find('spawn')[0]
    if (!spawn || find('spawn').length !== 1 || !find('floor').length)
      throw new Error('需要唯一出生点和可通行区域')
    const area: Omit<Area, 'life'> = {
      key,
      name: spec.name,
      region: spec.region ?? '七侠镇',
      width,
      height,
      ...ground,
      camera: { ...camera, bounds },
      player: spec.player ?? defaultPlayer,
      spawn,
      entries: new Map([['spawn', spawn]]),
      floors: find('floor'),
      walls: find('solid'),
      effects: spec.effects ?? {},
      art: [],
      npcs: [],
      targets: [],
      tracks: [],
    }
    for (const channel of ['music', 'ambience'] as const) {
      const track = spec[channel]
      if (track) area.tracks.push({ channel, track })
    }
    const used = new Set(['spawn'])
    function unique(o: Feature) {
      const uid = text(o, 'uid')
      if (!/^[a-z][a-z0-9-]*$/.test(uid) || used.has(uid)) throw new Error('重复或无效的对象 ID ' + uid)
      used.add(uid)
      return uid
    }
    function ref(o: Feature, field: string, type: string) {
      const id = prop(o, field)
      const v = typeof id === 'number' ? ids.get(id) : undefined
      if (!v || v.type !== type || owners.get(o.id) !== owners.get(v.id))
        throw new Error(
          (prop(o, 'uid') ?? o.name) + ' 引用无效 ' + (type === 'anchor' ? '站位 ' : '') + field,
        )
      return v
    }
    for (const o of objects) {
      if (o.type === 'entry') {
        const face = text(o, 'face', 'front')
        if (!['front', 'back', 'left', 'right'].includes(face)) throw new Error(o.name + ' face')
        area.entries.set(unique(o), { ...o, face })
      }
      if (o.type === 'art' || o.type === 'npc') {
        if (o.visible === false && o.type === 'art') continue
        const item = artwork(o, spec, tiles)
        area.art.push(item)
        if (o.type === 'npc') {
          const zone = ref(o, 'zone', 'npcZone'),
            body = ref(o, 'body', 'solid')
          if (!contains(zone, item) || !contains(body, item))
            throw new Error('NPC 脚底不在活动区或占地内 ' + o.name)
          item.npcId = unique(o)
          area.npcs.push({ uid: item.npcId, spawn: { x: item.x, y: item.y }, zone, body })
        }
      }
      if (o.type !== 'seat' && o.type !== 'lamp' && o.type !== 'door' && o.type !== 'inspect') continue
      const stand = ref(o, 'stand', 'anchor')
      const stands = [stand]
      if (prop(o, 'alternate') !== undefined) stands.push(ref(o, 'alternate', 'anchor'))
      const base = {
        ...o,
        action: String(prop(o, 'action') ?? ''),
        face: String(prop(o, 'face') ?? 'back'),
        private: prop(o, 'private') === true,
        connection: String(prop(o, 'connection') ?? ''),
        uid: unique(o),
        stand,
        stands,
      }
      if (!['left', 'right', 'front', 'back'].includes(base.face)) throw new Error(base.uid + ' face')
      if (!['', 'water', 'grind', 'sit', 'chop', 'feed', 'train', 'watch'].includes(base.action))
        throw new Error(base.uid + ' action ' + base.action)
      if (o.type === 'seat') area.targets.push({ ...base, kind: 'seat' })
      if (o.type === 'lamp') area.targets.push({ ...base, kind: 'lamp' })
      if (o.type === 'inspect')
        area.targets.push({ ...base, kind: 'inspect', detail: text(o, 'detail') })
      if (o.type === 'door') {
        const to = text(o, 'to'),
          destination = scenes.get(to)
        const reserved = prop(o, 'reserved') === true
        if (!destination && !reserved) throw new Error('未注册的目标场景 ' + to)
        area.targets.push({
          ...base,
          kind: 'door',
          reserved,
          to,
          entry: text(o, 'entry', 'spawn'),
          label: text(o, 'label', reserved ? '暂未开放' : '前往' + destination?.name),
        })
      }
    }
    return { ...area, life: facilities(area, objects, groups, owners) }
  }

  static validateLinks(areas: ReadonlyMap<string, Area>) {
    for (const area of areas.values())
      for (const t of area.targets) {
        if (t.kind === 'door' && !t.reserved && !areas.get(t.to)?.entries.has(t.entry))
          throw new Error(area.key + '/' + t.uid + ' 找不到落点 ' + t.to + '/' + t.entry)
        if (t.kind !== 'door' || t.reserved) continue
        const label = area.key + '/' + t.uid + ' ' + t.connection
        if (
          t.connection &&
          !areas
            .get(t.to)!
            .targets.some(
              (d) =>
                d.kind === 'door' && !d.reserved && d.to === area.key && d.connection === t.connection,
            )
        )
          throw new Error(label + ' 无反向门')
        if (
          area.targets.some(
            (d) =>
              d.kind === 'door' &&
              d !== t &&
              d.x < t.x + t.width &&
              t.x < d.x + d.width &&
              d.y < t.y + t.height &&
              t.y < d.y + d.height,
          )
        )
          throw new Error(label + ' 门重叠')
      }
    const permissions = new Map<string, boolean>()
    for (const a of areas.values())
      for (const d of a.targets)
        if (d.kind === 'door' && !d.reserved) {
          if (permissions.has(d.to) && permissions.get(d.to) !== d.private)
            throw new Error(a.key + '/' + d.uid + ' private 不一致')
          permissions.set(d.to, d.private)
        }
  }
}
