import { type Area, type Point, type Rect, contains, distance } from '../../src/MapLoader'
import { MovementSystem } from '../../src/MovementSystem'
export const names = { table: '茶桌', side: '方桌', 'stool-1': '左凳', 'stool-2': '右凳' }
export type Id = keyof typeof names
export const ids = Object.keys(names) as Id[]
export const goods = { tea: { name: '茶盘', half: 47 }, sew: { name: '针线篮', half: 43 } }
export type Good = keyof typeof goods
export const keys = Object.keys(goods) as Good[]
export type Placement = Point & { on: 'table' | 'side' | 'floor' }
export type Layout = Record<Good, Placement> & {
  items: Record<Id, Point | null>
}
export const storage = 'qixia.lab.r06.cd.1'
export const table = (id: Id) => id === 'table' || id === 'side'
export function initial(base: Area): Layout {
  const at = (id: string) => ({ ...base.life.groups.get(id)! })
  return {
    items: {
      table: at('table'),
      side: { x: 570, y: 590 },
      'stool-1': at('stool-1'),
      'stool-2': at('stool-2'),
    },
    sew: { on: 'floor', x: 477, y: 714 },
    tea: { on: 'table', x: 0, y: -70 },
  }
}
export function position(s: Layout, key: Good = 'tea') {
  const t = s[key],
    p = t.on === 'floor' ? { x: 0, y: 0 } : s.items[t.on]!
  return { x: p.x + t.x, y: p.y + t.y }
}
export const overlaps = (a: Rect, b: Rect) =>
  a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height
export function inside(r: Rect, f: Rect) {
  return contains(f, r) && contains(f, { x: r.x + r.width, y: r.y + r.height })
}
export function build(base: Area, s: Layout, feet = base.spawn) {
  const a = structuredClone(base)
  const [main, door] = a.floors
  const invalid = (msg: string): never => {
    throw Error(msg)
  }
  const fixed = (frame: string) =>
    !['tea', 'table', 'stool', 'table-shade', 'stool-shade'].includes(frame)
  a.art = a.art.filter((o) => fixed(o.frame))
  a.walls = a.walls.slice(0, 2)
  a.targets = a.targets.slice(0, 2)
  for (const key of ids) a.life.groups.delete(key)
  for (const id of ids) {
    const p = s.items[id]
    if (p === null) continue
    if (!p || !Number.isFinite(p.x) || !Number.isFinite(p.y)) invalid('家具位置无效')
    const key = id === 'side' ? 'table' : id,
      old = base.life.groups.get(key)!
    const dx = p.x - old.x,
      dy = p.y - old.y
    const shift = <T extends Point>(o: T) => ({ ...o, x: o.x + dx, y: o.y + dy })
    const i = base.targets.findIndex((t) => t.uid === key)
    const t = base.targets[i]!,
      wall = shift(base.walls[i]!)
    if (!inside(wall, main!)) invalid('超出室内地板')
    if (overlaps(wall, door!)) invalid('门口要留空')
    if (contains(wall, feet, 12)) invalid('先让人物走开')
    if (a.walls.some((w) => overlaps(wall, w))) invalid('与其他家具重叠')
    const stand = shift(t.stand)
    const target = {
      ...shift(t),
      stand,
      stands: [stand],
      uid: id,
      name: names[id],
      detail: names[id],
    }
    if (a.targets.some((b) => overlaps(b, target) && Math.abs(b.y + b.height - p.y) < 55))
      invalid('家具太挤')
    a.walls.push(wall)
    a.targets.push(target)
    a.life.groups.set(id, p)
    const frame = table(id) ? 'table' : 'stool'
    for (const o of base.art.filter(
      (o) => o.x === old.x && (o.frame === frame || o.frame === frame + '-shade'),
    ))
      a.art.push({ ...shift(o), depth: o.frame === frame ? o.depth + dy : o.depth })
  }
  const placed = new Map<Good, { stand: Point; art: Area['art'][number] }>()
  const bounds: Rect[] = []
  for (const key of keys) {
    const t = s[key],
      { name, half } = goods[key]
    if (!Number.isFinite(t.x) || !Number.isFinite(t.y)) invalid(name + '位置无效')
    if (t.on !== 'floor') {
      if ((t.on !== 'table' && t.on !== 'side') || !s.items[t.on]) invalid('请先移走桌上的' + name)
      if (Math.abs(t.x) > 67 - half || Math.abs(t.y + 70) > 8) invalid(name + '底部须落在桌面内')
    } else {
      const foot = { x: t.x - half, y: t.y - 16, width: half * 2, height: 16 }
      if (!inside(foot, main!) || overlaps(foot, door!)) invalid('这里不能落地')
      if (
        a.walls.some((w) => overlaps(w, foot)) ||
        a.targets.some((b) => contains(b, { x: t.x, y: t.y - 12 }))
      )
        invalid(name + '会与家具相碰')
    }
    const pos = position(s, key)
    const box = { x: pos.x - half, y: pos.y - 45, width: half * 2, height: 45 }
    if (bounds.some((b) => overlaps(b, box))) invalid('两件物品不能重叠')
    bounds.push(box)
  }
  const nav = new MovementSystem(a)
  const reachable = (p: Point) =>
    nav.free(p) && nav.go(p) && nav.path.at(-1)?.x === p.x && nav.path.at(-1)?.y === p.y
  if (!reachable(feet)) invalid('会困住人物')
  for (const target of a.targets) {
    if (!reachable(target.stand)) invalid(target.name + ' 前没有通路')
    const mid = { x: target.x + target.width / 2, y: target.y + target.height / 2 }
    if (a.targets.find((b) => contains(b, mid)) !== target) invalid('家具会挡住点击')
  }
  const template = base.art.find((o) => o.frame === 'tea')!
  for (const key of keys) {
    const t = s[key],
      pos = position(s, key)
    const stand =
      t.on === 'floor'
        ? floorStand(nav, t)
        : a.targets.find((b) => b.uid === t.on)?.stand
    if (!stand) throw Error('够不到' + goods[key].name)
    const art = {
      ...template,
      ...pos,
      frame: key,
      source: base.effects[key] ?? template.source,
      depth: t.on === 'floor' ? pos.y : s.items[t.on]!.y - 15,
    }
    a.art.push(art)
    placed.set(key, { stand, art })
  }
  return { area: a, placed }
}
export function floorStand(nav: MovementSystem, t: Point) {
  return [42, -30, 0].map(y => ({x:t.x,y:t.y+y})).find(p =>
    nav.free(p) && nav.go(p) && nav.path.at(-1)?.x === p.x && nav.path.at(-1)?.y === p.y)
}
export function drop(s: Layout, p: Point, feet: Point, shift: boolean, key: Good = 'tea') {
  const snap = (n: number, points: number[]) =>
    shift ? n : (points.find((x) => Math.abs(n - x) <= 6) ?? n)
  const edge = 67 - goods[key].half
  const next = structuredClone(s)
  for (const on of ['table', 'side'] as const) {
    const b = s.items[on]
    if (!b || Math.abs(p.x - b.x) > 75 || Math.abs(p.y - b.y + 90) > 40) continue
    if (distance(feet, b) > 138) throw Error('请靠近桌子再放')
    next[key] = {
      on,
      x: snap(p.x - b.x, [0, -edge, edge]),
      y: snap(p.y - b.y + 20, [-70, -78, -62]),
    }
    return next
  }
  if (distance(feet, p) > 145) throw Error('请再走近一些')
  next[key] = { on: 'floor', x: p.x, y: p.y + 16 }
  return next
}
