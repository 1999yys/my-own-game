import { minute } from './calendar'
import { WorldClock, initial } from './world-clock'
import { start } from './clock-sample'

export const people = [
  {
    id: 'he',
    name: '陈禾',
    face: 'A1',
    home: '陈家',
    job: '木工',
    site: '木坊',
    shift: 480,
    work: 240,
    bed: 1320,
    care: 140,
    social: 40,
    goal: '读书',
    friend: '',
    ties: 0,
  },
  {
    id: 'ning',
    name: '陈宁',
    face: 'B2',
    home: '陈家',
    job: '织工',
    site: '织坊',
    shift: 510,
    work: 180,
    bed: 1290,
    care: 60,
    social: 32,
    goal: '练拳',
    friend: '',
    ties: 0,
  },
  {
    id: 'zhou',
    name: '周平',
    face: 'C3',
    home: '周家',
    job: '店伙',
    site: '铺面',
    shift: 540,
    work: 150,
    bed: 1320,
    care: 50,
    social: 78,
    goal: '读书',
    friend: 'he',
    ties: 12,
  },
]
export const defaults = {
  care: 140,
  food: 8,
  ill: false,
  post: '及时',
  early: false,
  goal: '读书',
  alert: false,
  close: false,
}
type Config = typeof defaults
type Task = { kind: string; place: string; left: number; total: number }
const base = start - 180 * minute
const meetingTime = 960
const promiseScore = 115
const continuity = 5
const inputs = {
  patient: 'ning',
  door: 'he',
  site: '木坊',
  subject: 'he',
}
function fresh(config: Config) {
  return {
    config,
    clock: initial(base),
    last: 360,
    decisions: 0,
    closed: false,
    stores: { 陈家: config.food, 周家: 4 } as Record<string, number>,
    actors: people.map((p) => ({
      ...p,
      care: p.id === inputs.subject ? (config.care ?? p.care) : p.care,
      shift: config.early && p.id === inputs.subject ? 420 : p.shift,
      goal: p.id === inputs.subject ? config.goal : p.goal,
      hunger: 60,
      energy: 90,
      sick: false,
      known: false,
      paid: 0,
      meals: 0,
      borrowed: 0,
      chat: 0,
      task: null as Task | null,
      paused: null as Task | null,
      reason: '',
      alternatives: [] as string[],
      next: 360,
    })),
    meeting: {
      host: '',
      guest: '',
      at: meetingTime,
      deadline: meetingTime + 20,
      reply: '未邀',
      arrival: null as number | null,
      reason: '',
      sent: 0,
      delivery: 0,
      received: 0,
      known: '',
      fact: '待定',
    },
    history: [] as { at: number; text: string; public: boolean }[],
  }
}
export type Life = ReturnType<typeof fresh>
type Actor = Life['actors'][number]
export const stamp = (t: number) =>
  (t >= 1440 ? '次日 ' : '') +
  [Math.floor(t / 60) % 24, t % 60]
    .map((n) => String(n).padStart(2, '0'))
    .join(':')
const place = (a: Actor) => a.task?.place ?? a.home
const task = (kind: string, place: string, left: number) => ({
  kind,
  place,
  left,
  total: left,
})
function needs(a: Actor, dt: number) {
  const kind = a.task?.kind
  return {
    hunger: Math.min(100, a.hunger + dt * (kind === '睡觉' ? 0.035 : 0.15)),
    energy: Math.max(
      0,
      Math.min(
        100,
        a.energy +
          dt *
            (['睡觉', '休息', '养病'].includes(kind ?? '')
              ? 0.2
              : kind === '工作'
                ? -0.12
                : -0.06),
      ),
    ),
  }
}
const night = (a: Actor, t: number) => t % 1440 >= a.bed || t % 1440 < 360
const stop = 1800
export class Village {
  s: Life
  clock: WorldClock
  constructor(config = { ...defaults }, saved?: Life) {
    this.s = saved ?? fresh({ ...config })
    const c = this.s.config
    // External inputs only. All task deadlines and decisions are derived from state.
    const events = [
      { id: 'knock', t: 365 },
      { id: 'knock-night', t: 1350 },
    ]
    if (c.ill) events.push({ id: 'ill', t: 945 })
    if (c.alert) events.push({ id: 'alarm', t: 540 })
    if (c.close) events.push({ id: 'close', t: 550 })
    this.clock = new WorldClock(
      events.map(({ id, t }) => ({
        id,
        at: base + (t - 360) * minute,
        label: id,
        place: '试验',
      })),
      base + dayLength * minute,
      () => {},
      this.s.clock,
    )
    if (!saved) this.evaluate(360, [])
  }
  get residents() {
    return this.s.actors.map((a) => ({
      ...a,
      ...needs(a, this.now - this.s.last),
    }))
  }
  get now() {
    return 360 + (this.s.clock.now - base) / minute
  }
  private add(text: string, visible = false) {
    this.s.history.push({ at: this.now, text, public: visible })
  }
  private contact(a: Actor, invite: boolean) {
    const kind = a.task?.kind
    if (kind === '睡觉') {
      this.add(a.name + '熟睡，未听见叩门')
      return false
    }
    if (kind === '用餐') {
      a.chat++
      this.add(a.name + '边吃边聊，继续用餐')
    }
    if (invite && ['工作', '应急', '照料', '养病'].includes(kind ?? ''))
      return false
    return true
  }
  private choose(a: Actor, t: number) {
    const { stores, meeting: m, actors, closed } = this.s
    const h = t % 1440
    const current = a.task
    const candidates: { job: Task; score: number; why: string }[] = []
    a.alternatives = []
    const offer = (job: Task, deny: string, score: number, why: string) => {
      if (deny) a.alternatives.push(job.kind + ' · ' + deny)
      else
        candidates.push({
          job,
          score: score + (current?.kind === job.kind ? continuity : 0),
          why,
        })
    }
    const need = actors.some((b) => b.home === a.home && b.sick && b !== a)
    const onDuty = h >= a.shift && h < 750 && !a.paid
    const scheduled =
      m.reply === '接受' &&
      [m.host, m.guest].includes(a.id) &&
      !(a.id === m.host ? m.received : m.reason) &&
      t >= m.at &&
      t < m.deadline
    offer(
      task('睡觉', a.home, 1800 - t),
      night(a, t) ? '' : '未到就寝时间',
      190,
      '作息',
    )
    offer(task('养病', a.home, 60), a.sick ? '' : '身体无恙', 170, '身体不适')
    offer(
      task('照料', a.home, 60),
      need && a.known ? '' : '无已知病人',
      a.care,
      '同住家人患病',
    )
    offer(
      task('赴约', '茶摊', m.deadline - t),
      scheduled ? '' : '无到期约定',
      promiseScore,
      '守约',
    )
    const hungry = a.hunger >= 55
    offer(
      task('用餐', a.home, 20),
      !hungry ? '尚饱' : !stores[a.home] ? '余粮耗尽' : '',
      (a.hunger >= 75 ? 171 : 80) + a.hunger / 4,
      '饥饿',
    )
    offer(
      task('求助邻里', '邻里', 35),
      hungry && !stores[a.home] ? '' : '无需借饭',
      92,
      '家中无粮',
    )
    const work = a.paused ?? task('工作', a.site, a.work)
    const unavailable =
      closed && a.site === inputs.site
        ? '工坊关闭'
        : !onDuty
          ? '非工时或已完工'
          : a.sick
            ? '身体不适'
            : ''
    if (a.paused && unavailable) {
      this.add(a.name + '放弃复工 · ' + unavailable)
      a.paused = null
    }
    offer(work, unavailable, 108, a.paused ? '补完余工' : a.job + '当值')
    offer(
      task('休息', a.home, 45),
      '',
      a.energy < 30 ? 85 : 15,
      '精力 ' + Math.floor(a.energy),
    )
    offer(
      task('邀邻喝茶', a.home, 10),
      !a.friend || m.host || h < 420 || h >= 600 ? '无邀约机会' : '',
      a.social + a.ties,
      '性格与交情',
    )
    for (const k of ['读书', '练拳'])
      offer(task(k, a.home, 60), '', a.goal === k ? 50 : 20, '愿望 · ' + a.goal)
    offer(task('闲逛', '街上', 45), '', a.social / 2, '喜热闹')
    candidates.sort((x, y) => y.score - x.score)
    const best = candidates[0]!
    const care = candidates.find((x) => x.job.kind === '照料')
    const visit = candidates.find((x) => x.job.kind === '赴约')
    if (care && visit && a.id === m.guest && !m.arrival)
      this.add(
        `${a.name}权衡 · 照料 ${care.score} / 赴约 ${visit.score}，选择${best.job.kind}（${best.why}）`,
      )
    a.reason = best.why + ' ' + Math.round(best.score)
    a.alternatives.unshift(
      ...candidates.slice(1).map((x) => x.job.kind + ' ' + Math.round(x.score)),
    )
    this.s.decisions++
    // Before the appointment only commit if continuing care would outrank
    // keeping the promise. Otherwise leave both choices open until it is due.
    if (
      best.job.kind === '照料' &&
      a.id === m.guest &&
      m.reply === '接受' &&
      !m.arrival &&
      !m.reason &&
      t < m.deadline
    ) {
      const left =
        current?.kind === best.job.kind ? current.left : best.job.left
      const projected = a.care + continuity
      if (t < m.at && t + left > m.at)
        this.add(
          `${a.name}预判 · 照料 ${projected} / 赴约 ${promiseScore}，${projected > promiseScore ? '照料优先，取消约定' : '先照料，保留约定'}`,
        )
      if (t >= m.at || (t + left > m.at && projected > promiseScore)) {
        m.reason = best.why
        if (this.s.config.post !== '不通') {
          m.sent = t
          m.delivery = t + (this.s.config.post === '及时' ? 5 : 50)
          this.add(a.name + '托人传话')
        }
      }
    }
    if (current?.kind === best.job.kind) return
    if (current?.kind === '工作') this.add(a.name + '停工，未结算')
    a.task = best.job
    if (a.task.kind === '工作') a.paused = null
    this.add(a.name + ' · ' + a.task.kind + '（' + a.reason + '）')
    if (a.task.kind === '用餐') {
      stores[a.home] = stores[a.home]! - 1
      a.meals++
      a.hunger -= 55
    }
    if (a.task.kind === '赴约' && a.id === m.guest) {
      m.arrival = t
      m.fact = '到场'
      this.add(a.name + '到茶摊赴约', true)
    }
  }
  private discover(a: Actor, location = place) {
    if (a.known || a.sick || a.task?.kind === '睡觉') return false
    const patient = this.s.actors.find(
      (b) => b.sick && b.home === a.home && location(b) === location(a),
    )
    if (!patient) return false
    a.known = true
    this.add(a.name + '发现' + patient.name + '生病')
    return true
  }
  private interactions(events: string[]) {
    const { actors, meeting: m } = this.s
    if (events.some((e) => e.startsWith('knock')))
      this.contact(actors.find((a) => a.id === inputs.door)!, false)
    if (m.host) return
    const host = actors.find((a) => a.task?.kind === '邀邻喝茶')
    if (!host) return
    const guest = actors.find((a) => a.id === host.friend)!
    m.host = host.id
    m.guest = guest.id
    m.reply = this.contact(guest, true) ? '接受' : '拒绝'
    if (m.reply === '拒绝') m.fact = '未成约'
    this.add(
      `${host.name}邀${guest.name}喝茶，${guest.task?.kind}中 · ${m.reply}`,
    )
  }
  private evaluate(t: number, events: string[]) {
    const s = this.s,
      m = s.meeting,
      dt = t - s.last
    s.last = t
    const previous = new Map(s.actors.map((a) => [a, place(a)]))
    for (const a of s.actors) {
      const j = a.task
      if (!j) continue
      Object.assign(a, needs(a, dt))

      j.left -= dt
      if (j.left === 0) {
        if (j.kind === '工作') {
          a.paid++
          this.add(a.name + '完工结算')
        }
        if (j.kind === '求助邻里') {
          a.borrowed++
          a.hunger = Math.max(0, a.hunger - 45)
        }
        a.task = null
      }
    }
    for (const e of events) {
      if (e === 'close') s.closed = true
      if (e === 'ill') {
        const patient = s.actors.find((a) => a.id === inputs.patient)!
        patient.sick = true
        this.add(patient.name + '生病')
      }
      if (e === 'alarm')
        for (const a of s.actors)
          if (a.task?.kind === '工作' && place(a) === inputs.site) {
            a.paused = a.task
            a.task = task('应急', place(a), 20)
            this.add(a.name + '应急，余工 ' + a.paused.left + ' 分')
          }
    }
    if (m.delivery === t) {
      m.received = t
      m.known = m.reason
      this.add('传话送达 · ' + m.reason)
    }
    if (t === m.deadline && m.reply === '接受' && !m.arrival) {
      m.fact = '缺席'
      this.add('约期已过，未见来人', !m.received)
    }
    if (t === stop) return
    // Resolve shared food claims by need, then stable ID on ties.
    const order = [...s.actors].sort(
      (a, b) => b.hunger - a.hunger || a.id.localeCompare(b.id),
    )
    const locked = (a: Actor) =>
      ['应急', '用餐', '求助邻里'].includes(a.task?.kind ?? '')
    const witnesses = events.includes('ill')
      ? order.filter((a) => this.discover(a, (b) => previous.get(b)!))
      : []
    for (const a of order) {
      if (
        !locked(a) &&
        (!a.task ||
          a.next <= t ||
          witnesses.includes(a) ||
          (events.includes('close') &&
            a.task.kind === '工作' &&
            a.site === inputs.site) ||
          t === m.at ||
          t === m.deadline)
      )
        this.choose(a, t)
    }
    // Observe only committed locations, never a transient null task between jobs.
    if (order.some((a) => previous.get(a) !== place(a))) {
      const newlyAware = order.filter((a) => this.discover(a))
      for (const a of newlyAware) {
        if (!locked(a)) {
          this.choose(a, t)
          this.add(a.name + '重评 · ' + a.task!.kind)
        } else this.add(a.name + '继续' + a.task!.kind + '，结束后重评')
      }
    }
    this.interactions(events)
    for (const a of s.actors) {
      const end = t + a.task!.left
      const threshold =
        a.hunger < 55 ? t + Math.ceil((55 - a.hunger) / 0.15) : Infinity
      a.next = ['应急', '睡觉', '用餐', '求助邻里'].includes(a.task!.kind)
        ? end
        : Math.min(
            end,
            threshold,
            ...[a.shift, a.bed, 420, m.at, m.deadline].filter((v) => v > t),
          )
    }
  }
  get next() {
    const e = this.clock.queue[this.s.clock.cursor]
    const m = this.s.meeting
    return Math.min(
      stop,
      e ? 360 + (e.at - base) / minute : Infinity,
      m.delivery && !m.received ? m.delivery : Infinity,
      ...this.s.actors.map((a) => a.next),
    )
  }
  advance(minutes: number) {
    if (!Number.isFinite(minutes) || minutes < 0) throw RangeError('时间无效')
    const target = Math.min(
      this.clock.end,
      this.s.clock.now + Math.round(minutes * minute),
    )
    while (this.s.clock.now < target) {
      const next = this.next,
        cursor = this.s.clock.cursor
      const at = base + (next - 360) * minute
      this.clock.advance(Math.min(target, at) - this.s.clock.now)
      if (this.s.clock.now === at)
        this.evaluate(
          next,
          this.clock.queue.slice(cursor, this.s.clock.cursor).map((e) => e.id),
        )
    }
  }
}
const dayLength = stop - 360
