import { Village } from './residents'
import { day, minute, limit, months } from './calendar'
import { WorldClock, initial, type Occurrence, type State } from './world-clock'

export const origin = 150 * day + 570 * minute
export const newYear =
  months.find((m) => m.era === 22)!.start * day + 570 * minute
export const closure = origin + 10 * day - 120 * minute
export type Region = '石街' | '邻镇'
type Location = Region | '途中'
export type Mail = '及时' | '迟到' | '失联'
type Person = {
  id: string
  name: string
  home: string
  location: Location
  job: string
  site: string
  shift: number
  work: number
  rate: number
  through: number
  paid: number
  earned: number
  meals: number
  ties: string[]
  memories: string[]
  promises: string[]
  temporary: boolean
}
type House = {
  id: string
  members: string[]
  food: number
  money: number
  contracts: number
  hostMeals: number
}
type Fact = { id: string; at: number; text: string }
type Data = {
  residents: Person[]
  homes: House[]
  worker: string
  visitor: string
  region: Region
  near: boolean
  mail: Mail
  density: number
  facts: Fact[]
  known: Fact[]
  closed: boolean
  visits: number
  fund: number
}
type Snapshot = {
  batching?: { count: number; visible: number }
  version: 1
  data: Data
  time: State
  pending: Occurrence[]
}
const travel = '探访玩家'
export function releaseGuest(p: Person) {
  if (!p.temporary) return false
  if (!p.promises.length && !p.memories.length && !p.ties.length) return true
  p.temporary = false
  return false
}
function generate(n: number, mail: Mail, density: number) {
  if (!Number.isInteger(n) || n < 30 || n > 10000 || density < 0 || density > 1)
    throw RangeError('样本范围')
  const v = new Village()
  v.advance(210)
  const residents: Person[] = [],
    homes = new Map<string, House>(),
    pending: Occurrence[] = []
  function add(id: string, at: number, place: string, label: string) {
    pending.push({ id, at, place, label })
  }
  function register(p: Person, food: number) {
    residents.push(p)
    if (!homes.has(p.home))
      homes.set(p.home, {
        id: p.home,
        members: [],
        food,
        money: 0,
        contracts: 0,
        hostMeals: 0,
      })
    homes.get(p.home)!.members.push(p.id)
  }
  const m = v.s.meeting
  for (const a of v.s.actors) {
    const friend = a.id === m.host ? m.guest : m.host
    const invited = m.reply === '接受' && [m.host, m.guest].includes(a.id)
    register(
      {
        id: a.id,
        name: a.name,
        home: a.home,
        location: '石街',
        job: a.job,
        site: a.site,
        shift: a.shift,
        work: a.task!.total,
        rate: 6,
        through: v.s.clock.now,
        paid: a.paid,
        earned: 0,
        meals: a.meals,
        ties: invited ? [friend] : [],
        memories: invited ? ['同饮旧事'] : [],
        promises: invited ? ['茶约'] : [],
        temporary: false,
      },
      v.s.stores[a.home]!,
    )
  }
  const worker = residents.find((p) => p.site === '木坊')!
  const visitor = residents.find((p) => p.id === m.host)!
  visitor.ties.push('player')
  visitor.promises.push(travel)
  add('tea', origin + (m.at - 570) * minute, m.host, m.guest)
  if (visitor.promises.includes(travel)) {
    add('send', origin + 30 * minute, m.host, '托信')
    if (mail !== '失联')
      add(
        'letter',
        origin + (mail === '及时' ? 90 : 690) * minute,
        m.host,
        '送达',
      )
    add('depart', origin + 450 * minute, m.host, '出发')
    add('arrive', origin + 630 * minute, m.host, '抵达')
  }
  add('close', closure, worker.id, worker.site)
  let seed = 2345
  const rng = () =>
    (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  // Synthetic households share a food stock and a finite relief fund.
  for (let i = 0; i < n - 3; i++) {
    const local = i < 20,
      j = local ? i : i - 20
    const id = 'r-' + seed.toString(36),
      home = (local ? 'east' : 'west') + Math.floor(j / 3)
    const shift = 420 + Math.floor(rng() * 5) * 30,
      rate = 4 + Math.floor(rng() * 6)
    const chance = rng(),
      batch = Math.floor(rng() * 4)
    register(
      {
        id,
        name: '居民' + id,
        home,
        location: local ? '邻镇' : '石街',
        job: '短工',
        site: '作坊',
        shift,
        work: 240,
        rate,
        through: origin,
        paid: 0,
        earned: 0,
        meals: 1,
        ties: [],
        memories: [],
        promises: [],
        temporary: false,
      },
      6,
    )
    if (!local && j % 3 === 0 && density > 0 && (j === 0 || chance < density))
      add(
        'grant/' + id,
        origin + [1, 7, 25, 180][j === 0 ? 0 : batch]! * day - 60 * minute,
        id,
        '领粮',
      )
  }
  const data: Data = {
    worker: worker.id,
    visitor: visitor.id,
    residents,
    homes: [...homes.values()],
    region: '石街',
    near: true,
    mail,
    density,
    facts: [],
    known: [],
    closed: false,
    visits: 0,
    fund: n,
  }
  return { data, pending, time: initial(origin) }
}
function occurrences(at: number, offset: number) {
  return Math.floor((at - offset * minute) / day)
}
export class District {
  readonly data: Data
  readonly clock: WorldClock
  readonly ids = new Map<string, Person>()
  readonly homes = new Map<string, House>()
  readonly regions: Record<Location, Set<string>> = {
    石街: new Set(),
    邻镇: new Set(),
    途中: new Set(),
  }
  readonly stats = {
    due: 0,
    woken: new Set<string>(),
    decisions: 0,
    settled: 0,
    peak: 0,
  }
  private active = new Set<string>()
  constructor(
    n = 100,
    mail: Mail = '及时',
    density = 0.04,
    snapshot?: Snapshot,
  ) {
    const { data, time, pending } = snapshot ?? generate(n, mail, density)
    this.data = data
    for (const p of data.residents) {
      this.ids.set(p.id, p)
      this.regions[p.location].add(p.id)
    }
    for (const h of data.homes) this.homes.set(h.id, h)
    this.clock = new WorldClock(pending, limit, (e) => this.dispatch(e), time)
    this.focus()
    if (snapshot?.batching) {
      this.partition(snapshot.batching.count)
      this.visibleBatch = snapshot.batching.visible
    }
  }
  save() {
    const { cursor, ...rest } = this.clock.s
    const snap: Snapshot = {
      version: 1,
      ...(this.batches
        ? {
            batching: {
              count: this.batches.length,
              visible: this.visibleBatch,
            },
          }
        : {}),
      data: this.data,
      time: { ...rest, cursor: 0, log: [] },
      pending: this.clock.queue.slice(cursor),
    }
    return JSON.stringify(snap)
  }
  static load(raw: string) {
    const snap: Snapshot = JSON.parse(raw)
    if (snap.version !== 1) throw Error('快照版本不符')
    return new District(0, '及时', 0, snap)
  }
  get now() {
    return this.clock.s.now
  }
  private focus() {
    this.active.clear()
    if (this.data.near && this.data.region === '邻镇' && this.data.visits)
      this.active.add(this.data.visitor)
    if (!this.data.near) return
    for (const id of this.regions[this.data.region]) {
      this.active.add(id)
      if (this.active.size === 4) break
    }
  }
  tier(p: Person) {
    return p.location === '途中'
      ? '在途跟进'
      : this.active.has(p.id)
        ? '附近活跃'
        : p.location === this.data.region
          ? '同镇简化'
          : '异地休眠'
  }
  progress(p: Person) {
    const mins = (this.now % day) / minute
    return p.work ? Math.min(p.work, Math.max(0, mins - p.shift)) : 0
  }
  // Count only boundaries in (through, now]. Each completed shift pays one ration.
  private settle(p: Person) {
    if (p.through >= this.now) return
    if (!p.home || !this.homes.has(p.home)) {
      p.through = this.now
      return
    }
    const h = this.homes.get(p.home)!
    const count = (m: number) =>
      occurrences(this.now, m) - occurrences(p.through, m)
    const wages = p.work ? count(p.shift + p.work) : 0
    const meals = count(360)
    p.meals += meals
    p.paid += wages
    p.earned += wages * p.rate
    if (p.work) h.food += wages - meals
    else h.hostMeals += meals
    h.money += wages * p.rate
    p.through = this.now
    this.stats.settled++
  }
  private family(id: string) {
    const p = this.ids.get(id)!
    for (const member of this.homes.get(p.home)?.members ?? [id]) {
      const relative = this.ids.get(member)!
      if (relative.location !== this.data.region) this.stats.woken.add(member)
      this.settle(relative)
    }
    return p
  }
  private fact(id: string, text: string) {
    this.data.facts.push({ id, at: this.now, text })
  }
  private learn(id: string, text: string) {
    if (!this.data.known.some((f) => f.id === id))
      this.data.known.push({ id, text, at: this.now })
  }
  private move(p: Person, to: Location) {
    this.regions[p.location].delete(p.id)
    p.location = to
    this.regions[to].add(p.id)
    this.focus()
  }
  private dispatch(e: Occurrence) {
    this.stats.due++
    const d = this.data
    if (e.id === 'close') {
      d.closed = true
      const p = this.family(e.place)
      this.stats.decisions++
      if (
        p.site === e.label &&
        p.ties.length &&
        (this.homes.get(p.home)?.money ?? 0) >= 20
      ) {
        p.site = '粮行'
        p.job = '记账'
        p.rate = 9
        p.memories.push('木坊停业转行')
        this.fact(e.id, p.name + '从木坊转到粮行，每日工钱 6 → 9')
        if (this.tier(p) === '附近活跃')
          this.learn('job', '亲见' + p.name + '转到粮行')
      } else if (p.site === e.label) {
        p.work = 0
        p.job = '待工'
        p.site = '家中'
        this.fact('close', p.name + '暂未找到新工')
      }
      return
    }
    const p = this.family(e.place)
    if (e.id.startsWith('grant/')) {
      const h = this.homes.get(p.home)
      if (!h) return
      this.stats.decisions++
      if (d.fund >= h.members.length && h.food <= 6) {
        d.fund -= h.members.length
        h.food += h.members.length
        h.contracts++
      }
      return
    }
    if (e.id === 'tea') {
      const guest = this.family(e.label)
      this.stats.decisions += 2
      if (
        p.location === guest.location &&
        [p, guest].every((a) => a.promises.includes('茶约'))
      ) {
        for (const a of [p, guest]) {
          a.memories.push('石街茶约已赴')
          a.promises = a.promises.filter((x) => x !== '茶约')
        }
        this.fact('tea', p.name + '与' + guest.name + '已赴茶约')
        if (this.active.has(p.id)) this.learn('tea', '见到两人在茶摊相聚')
      }
    } else if (e.id === 'send' && p.promises.includes(travel)) {
      this.fact('send', p.name + '托人送信')
    } else if (e.id === 'letter' && d.facts.some((f) => f.id === 'send')) {
      this.fact('letter', '信件送达')
      this.learn('letter', '收到' + p.name + '的信，约定今夜到邻镇')
    } else if (e.id === 'depart') {
      this.stats.decisions++
      if (
        p.promises.includes(travel) &&
        p.ties.includes('player') &&
        this.progress(p) === p.work
      ) {
        this.move(p, '途中')
        this.fact('depart', p.name + '从石街出发')
      }
    } else if (e.id === 'arrive' && p.location === '途中') {
      d.visits++
      this.move(p, '邻镇')
      p.work = 0
      p.site = '客居'
      p.promises = p.promises.filter((x) => x !== travel)
      this.fact('arrive', p.name + '抵达邻镇')
      if (this.active.has(p.id)) {
        this.learn('visit', '与' + p.name + '在邻镇见面')
        p.memories.push('邻镇重逢')
      }
    }
  }
  advance(to: number) {
    if (!Number.isSafeInteger(to) || to < this.now || to > limit)
      throw RangeError('超出合成历')
    while (this.now < to) {
      // Visit only actual nearby pay / meal boundaries, midnight and queued events.
      const midnight = Math.floor(this.now / day) * day
      let next = Math.min(
        to,
        midnight + day,
        this.clock.queue[this.clock.s.cursor]?.at ?? Infinity,
      )
      const breakfast = midnight + 360 * minute
      if (breakfast > this.now) next = Math.min(next, breakfast)
      for (const id of this.active) {
        const p = this.ids.get(id)!
        const pay = midnight + (p.shift + p.work) * minute
        if (p.work && pay > this.now) next = Math.min(next, pay)
      }
      const before = this.stats.due
      this.clock.advance(next - this.now)
      this.stats.peak = Math.max(this.stats.peak, this.stats.due - before)
      for (const id of this.active) this.settle(this.ids.get(id)!)
      if (next % day === 0) this.recover()
    }
  }
  // Optional rotating household batches. Events still settle their entire family first.
  private batches?: string[][]
  private visibleBatch = 0
  partition(count = 32) {
    this.visibleBatch = 0
    const groups = new Map<string, number>()
    this.batches = Array.from({ length: count }, () => [])
    for (const p of this.ids.values()) {
      const key = this.homes.has(p.home) ? 'family/' + p.home : 'person/' + p.id
      if (!groups.has(key)) groups.set(key, groups.size % count)
      this.batches[groups.get(key)!]!.push(p.id)
    }
  }
  visitBatch(i: number) {
    if (!this.batches?.[i]) throw RangeError('街区未登记')
    this.visibleBatch = i
    for (const id of this.batches[i]!) this.settle(this.ids.get(id)!)
  }
  private recover() {
    if (this.batches) {
      const visible = this.visibleBatch
      this.visitBatch(Math.floor(this.now / day) % this.batches.length)
      this.visitBatch(visible)
      return
    }
    for (const id of this.regions[this.data.region])
      this.settle(this.ids.get(id)!)
  }
  relocate(region: Region, near = true) {
    if (this.data.region !== region) this.recover()
    this.data.region = region
    this.data.near = near
    this.focus()
    this.recover()
    if (!near) return
    const p = this.ids.get(this.data.worker)!
    if (this.active.has(p.id) && p.memories.includes('木坊停业转行'))
      this.learn('job', '重逢得知' + p.name + '已转到粮行')
    const visitor = this.ids.get(this.data.visitor)!
    if (
      this.active.has(visitor.id) &&
      this.data.visits &&
      !visitor.memories.includes('邻镇重逢')
    ) {
      this.learn('visit', '与' + visitor.name + '在邻镇见面')
      visitor.memories.push('邻镇重逢')
    }
  }
}
