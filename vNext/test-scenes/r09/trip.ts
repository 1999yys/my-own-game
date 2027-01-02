import type { Area, Point } from '../../src/MapLoader'
import { MovementSystem } from '../../src/MovementSystem'
import { owner } from '../r08d/path'
import { actor, Book, Traffic, dist, type Slot } from './traffic'
import { District, origin } from './distance'

export const street = 'r08-junction',
  room = 'r08-inside'
const porch = { x: 2170, y: 506 },
  threshold = { x: 790, y: 779 }
const pt = (x: number, y: number) => ({ x, y })
type Leg = {
  name: string
  to: Point
  enter?: string
  wait?: number
  seat?: boolean
}
function route(visitor: boolean): Leg[] {
  const road = [
    { name: '西街东行', to: pt(1320, 2020) },
    { name: '岔路向北', to: pt(1860, 1960) },
  ]
  if (visitor)
    return [
      ...road,
      { name: '临时歇脚', to: pt(1910, 1820), wait: 3 },
      { name: '转向东路', to: pt(2640, 1920) },
      { name: '继续远行', to: pt(3770, 2020) },
    ]
  return [
    ...road,
    { name: '北街赴约', to: pt(1950, 1316) },
    { name: '北宅进门', to: porch, enter: room },
    { name: '入座', to: pt(779, 586), seat: true },
    { name: '使用后离开', to: threshold, enter: street },
    { name: '沿街离去', to: pt(1950, 1316) },
  ]
}
const routes = [route(false), route(true)] as const
export class Trip {
  world = new District(100)
  book = new Book()
  nav: Record<string, MovementSystem>
  flows: Record<string, Traffic>
  seats: Slot[]
  a = actor(this.world.data.worker, 740, 1915, 165)
  state = {
    where: street,
    visitor: false,
    leg: 0,
    delay: 0,
    reason: '',
    fail: false,
    done: false,
    uses: 0,
    arrivals: 0,
    carry: 0,
    waiting: 0,
    events: [] as string[],
    direction: '南',
    tier: '附近',
  }
  constructor(
    outside: Area,
    inside: Area,
    existing: MovementSystem,
    visitor = false,
  ) {
    this.nav = { [street]: existing, [room]: new MovementSystem(inside) }
    this.flows = {
      [street]: new Traffic(existing, true),
      [room]: new Traffic(this.nav[room]!, true),
    }
    this.seats = inside.targets
      .filter((t) => t.name.endsWith('凳'))
      .map((t) => ({ uid: t.uid, action: 'sit', stand: t.stand }))
    if (!this.seats.length || !outside.targets.some((t) => t.kind === 'door'))
      throw Error('缺门或座位')
    this.reset(visitor)
  }
  reset(visitor = false) {
    this.world = new District(100)
    this.book = new Book()
    const person = this.world.ids.get(this.world.data.worker)!
    if (visitor) {
      const id = 'traveller'
      this.world.ids.set(id, {
        ...person,
        id,
        name: '旅人',
        job: '',
        home: '',
        site: '途中',
        rate: 0,
        paid: 0,
        meals: 0,
        work: 0,
        temporary: true,
        promises: [],
        memories: [],
        ties: [],
      })
      this.world.regions.石街.add(id)
      this.world.data.residents.push(this.world.ids.get(id)!)
    }
    this.a = actor(
      visitor ? 'traveller' : person.id,
      visitor ? 180 : 740,
      visitor ? 2010 : 1915,
      165,
    )
    Object.assign(this.state, {
      where: street,
      visitor,
      leg: 0,
      delay: 0,
      reason: '',
      fail: false,
      done: false,
      uses: 0,
      arrivals: 0,
      carry: 0,
      waiting: 0,
      events: [],
      direction: '南',
    })
    this.note(visitor ? '过路' : '离家')
  }
  get time() {
    return (this.world.now - origin) / 15000
  }
  get leg() {
    return routes[this.state.visitor ? 1 : 0][this.state.leg]
  }
  get ticket() {
    return this.book.owners.get(this.a.id)
  }
  note(label: string) {
    this.state.events.push(
      this.time.toFixed(2) +
        ' ' +
        label +
        ' ' +
        Math.round(this.a.x) +
        ',' +
        Math.round(this.a.y),
    )
  }
  save() {
    return JSON.stringify({
      world: this.world.save(),
      state: this.state,
      a: this.a,
      t: this.ticket,
    })
  }
  load(raw: string) {
    const x = JSON.parse(raw)
    this.world = District.load(x.world)
    this.state = x.state
    this.a = x.a
    this.book = new Book()
    if (x.t)
      Object.assign(this.book.reserve(this.a.id, x.t.slot, this.time)!, x.t)
  }
  divert() {
    if (!this.state.visitor || this.state.leg >= 3) return
    if (this.ticket) this.book.release(this.ticket)
    this.a.path = []
    this.state.leg = 3
    this.state.delay = 0
    this.state.waiting = 0
    this.state.reason = ''
    this.note('主动改道')
  }
  advance(ms: number, view: string, p: Point) {
    const s = this.state
    s.carry += ms
    while (s.carry >= 20) {
      s.carry -= 20
      this.world.advance(this.world.now + 300)
      if (!s.done && !s.fail) this.step(view, p)
    }
  }
  step(view: string, p: Point) {
    const a = this.a,
      s = this.state,
      t = this.leg!,
      flow = this.flows[s.where]!
    const here = s.where === view,
      near = here && dist(p, a) < 1200
    s.tier = near ? '附近实走' : '远处路网'
    const release = () => {
      if (this.ticket) this.book.release(this.ticket)
    }
    const stop = (reason: string) => {
      release()
      s.fail = true
      s.reason = reason
      this.note(reason)
    }
    const wait = (reason: string) => {
      s.reason = reason
      s.waiting++
      if (s.waiting >= 350) stop(reason + ' · 超时')
    }
    const next = () => {
      s.leg++
      s.reason = ''
      s.waiting = 0
      if (!this.leg) {
        s.done = true
        this.note('结束')
      }
    }
    if (s.delay) {
      if (--s.delay === 0) {
        release()
        this.note('结束停留')
        next()
      }
      return
    }
    if (t.seat && !this.ticket) {
      const seat = this.seats.find((o) =>
        this.book.available(o, here ? [p] : []),
      )
      if (!seat) return wait('空座站位受阻')
      this.book.reserve(a.id, seat, this.time)
      this.note('预约 ' + seat.uid)
    }
    if (this.ticket && this.time >= this.ticket.end) return stop('预约超时')
    if (t.seat && here && this.ticket && dist(p, this.ticket.slot.stand) < 36) {
      release()
      a.path = []
      return wait('站位被挡，重新选座')
    }
    const dest = this.ticket?.slot.stand ?? t.to
    if (!a.path.length && dist(a, dest) > 0.01 && !flow.route(a, dest))
      return stop('不可达')
    const from = { x: a.x, y: a.y }
    if (a.path.length) {
      if (near) {
        flow.index([p])
        const result = flow.step(a, 0.02, this.time, false)
        if (result === 'blocked') return stop('堵塞未解除')
        s.reason = result === 'waiting' ? '行人挡路' : ''
      } else {
        const b = a.path[0]!,
          r = dist(a, b),
          k = Math.min(1, (a.speed * 0.02) / (r || 1))
        a.x += (b.x - a.x) * k
        a.y += (b.y - a.y) * k
        if (k === 1) a.path.shift()
      }
      if (dist(from, a) > 0)
        s.direction =
          Math.abs(a.x - from.x) > Math.abs(a.y - from.y)
            ? a.x > from.x
              ? '东'
              : '西'
            : a.y > from.y
              ? '南'
              : '北'
      if (!flow.nav.free(a)) throw Error('非法脚点')
      if (a.path.length) return
    }
    if (t.enter) {
      const entry = t.enter === room ? threshold : porch
      if (t.enter === view && dist(p, entry) < 40) return wait('对面门口有人')
      this.note(t.name)
      s.where = t.enter
      Object.assign(a, entry)
      s.arrivals++
      next()
      return
    }
    if (t.seat) {
      if (!this.ticket || !this.book.arrive(this.ticket, a, this.time))
        return stop('预约失效')
      s.uses++
      s.delay = 200
      this.note('入座')
      return
    }
    this.note(t.name)
    if (t.wait) s.delay = t.wait * 50
    else next()
  }
  get location() {
    return this.state.where === room ? '歇脚处' : owner(this.a).name
  }
}
