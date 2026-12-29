import type { Area, Feature, Point, Rect } from './MapLoader'

export type Pen = { uid: string; box: Rect; feed: Point; frames: string[]; size: number; hops: boolean }
export type Tool = { uid: string; frame: string; rest: Point; work: Point; size: number }
export type Facilities = {
  pens: Pen[]
  tools: Tool[]
  walls: Rect[]
  groups: Map<string, Point>
  points: { uid: string; role: string; point: Point }[]
  circle: (Point & { owner: string; seat: string; flip: boolean; reserve: boolean })[]
  practice?: { box: Rect; focus: Point; spots: Point[]; range: number }
}
export function facilities(
  area: Omit<Area, 'life'>,
  objects: Feature[],
  groups: Map<string, Point>,
  owners: Map<number, string>,
): Facilities {
  const result: Facilities = {
    pens: [],
    tools: [],
    walls: objects.filter((o) => o.type === 'sight'),
    groups,
    points: [],
    circle: [],
  }
  const byId = new Map(objects.map((o) => [o.id, o]))
  for (const uid of groups.keys()) {
    const target = area.targets.find((t) => t.uid === uid)
    const error = (field: string): never => {
      throw new Error(area.key + '/' + uid + ' 无效 ' + field)
    }
    if (!target) return error('owner')
    const parts = objects.filter((o) => owners.get(o.id) === uid)
    const prop = (part: Feature, key: string) => part.properties?.find((p) => p.name === key)?.value
    const get = (role: string, type = 'mark') =>
      parts.find((o) => o.type === type && o.name === role) ?? error(role)
    const numeric = (o: Feature, key: string) => {
      const v = prop(o, key)
      return typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : error(o.name + '.' + key)
    }
    const roles = new Set<string>()
    for (const o of parts) {
      if (o.type === 'mark' || o.type === 'zone') {
        if (!o.name || roles.has(o.name)) error('重复角色 ' + o.name)
        roles.add(o.name)
        if (o.x < 0 || o.y < 0 || o.x + o.width > area.width || o.y + o.height > area.height)
          error(o.name + ' 边界')
        result.points.push({ uid, role: o.name, point: o })
      }
      if (o.type === 'mark' && o.name.startsWith('circle-')) {
        const seat = prop(o, 'seat')
        const seatObj = typeof seat === 'number' ? byId.get(seat) : undefined
        const sit = area.targets.find(
          (t) => t.uid === (seatObj && prop(seatObj, 'uid')) && t.action === 'sit',
        )
        if (seat !== undefined && (!sit || !seatObj || owners.get(seatObj.id) !== uid))
          error(o.name + '.seat')
        result.circle.push({
          owner: uid,
          x: o.x,
          y: o.y,
          seat: sit?.uid ?? '',
          flip: prop(o, 'flip') === true,
          reserve: prop(o, 'reserve') === true,
        })
      }
    }
    switch (target.action) {
      case 'feed': {
        const box = get('run', 'zone'),
          feed = get('feed'),
          frames = String(prop(box, 'frames') ?? '')
            .split(',')
            .map((s) => s.trim())
        if (frames.some((id) => !Object.hasOwn(area.effects, id))) error('run.frames')
        if (
          feed.x < box.x ||
          feed.x > box.x + box.width ||
          feed.y < box.y ||
          feed.y > box.y + box.height
        )
          error('feed 越界')
        result.pens.push({
          uid,
          box,
          feed,
          frames,
          size: numeric(box, 'size'),
          hops: prop(box, 'hops') === true,
        })
        break
      }
      case 'water':
      case 'grind':
      case 'chop': {
        const rest = get('rest'),
          work = get('work'),
          frame = String(prop(rest, 'frame'))
        if (!Object.hasOwn(area.effects, frame)) error('rest.frame')
        result.tools.push({ uid, rest, work, frame, size: numeric(rest, 'size') })
        break
      }
      case 'train': {
        const box = get('ring', 'zone'),
          focus = get('focus'),
          spots = parts.filter((p) => p.type === 'mark' && p.name.startsWith('spot-'))
        if (
          result.practice ||
          !spots.length ||
          [focus, ...spots].some(
            (p) => p.x < box.x || p.x > box.x + box.width || p.y < box.y || p.y > box.y + box.height,
          )
        )
          error('ring.spots')
        result.practice = { box, focus, spots, range: numeric(box, 'range') }
      }
    }
  }
  for (const o of objects)
    if (['zone', 'mark'].includes(o.type) && !owners.has(o.id))
      throw new Error(area.key + '/' + o.name + ' 缺少 owner')
  return result
}
