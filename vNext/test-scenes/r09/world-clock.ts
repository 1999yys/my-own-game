export type Occurrence = {
  id: string
  at: number
  label: string
  place: string
  priority?: number
}
type Action = { id: string; kind: string; left: number; total: number }
export function initial(now = 0) {
  return {
    now,
    carry: 0,
    cursor: 0,
    serial: 0,
    action: null as Action | null,
    blocked: false,
    pending: [] as { id: string; left: number; label: string }[],
    log: [] as Occurrence[],
    counts: {} as Record<string, number>,
    flags: {} as Record<string, string>,
  }
}
export type State = ReturnType<typeof initial>
// The event catalog is immutable for the lifetime of a snapshot.
// Order: catalog priority, stable ID, then completion.
export class WorldClock {
  readonly queue: Occurrence[]
  readonly end: number
  readonly s: State
  readonly apply: (event: Occurrence, state: State) => void
  constructor(
    events: Occurrence[],
    end: number,
    apply: WorldClock['apply'],
    state = initial(),
  ) {
    this.queue = [...events].sort(
      (a, b) =>
        a.at - b.at ||
        (a.priority ?? 0) - (b.priority ?? 0) ||
        a.id.localeCompare(b.id, 'en'),
    )
    if (
      new Set(events.map((e) => e.id)).size !== events.length ||
      events.some((e) => !Number.isSafeInteger(e.at) || e.at < 0 || e.at > end)
    )
      throw Error('事件编号重复或越界')
    this.s = state
    state.pending ??= [] // C1 snapshots before nested interruptions
    this.end = end
    this.apply = apply
    if (
      !Number.isSafeInteger(state.now) ||
      state.now < 0 ||
      state.now > end ||
      state.cursor < 0 ||
      state.cursor > events.length
    )
      throw Error('快照越界')
  }
  start(kind: string, total: number) {
    const s = this.s
    if (
      s.action ||
      s.blocked ||
      !Number.isSafeInteger(total) ||
      total <= 0 ||
      s.now + total > this.end
    )
      return false
    s.action = { kind, total, left: total, id: 'action/' + ++s.serial }
    return true
  }
  advance(delta: number) {
    const s = this.s
    if (!Number.isSafeInteger(delta) || delta < 0)
      throw RangeError('推进量无效')
    const target = Math.min(s.now + delta, this.end)
    while (!s.blocked) {
      const a = s.action
      const to = Math.min(
        target,
        this.queue[s.cursor]?.at ?? Infinity,
        a ? s.now + a.left : Infinity,
      )
      if (to < s.now) throw Error('事件游标落后')
      if (a) a.left -= to - s.now
      s.now = to
      while (this.queue[s.cursor]?.at === to) {
        const event = this.queue[s.cursor++]!
        s.log.push(event)
        this.apply(event, s)
      }
      if (s.blocked) return
      if (a && a.left === 0) {
        s.log.push({ at: to, id: a.id, place: '本人', label: a.kind + '完成' })
        s.counts[a.kind] = (s.counts[a.kind] ?? 0) + 1
        s.action = null
      }
      if (to === target) return
    }
  }
  resolve(cost: number, resume: boolean) {
    const s = this.s
    if (!s.blocked || !Number.isSafeInteger(cost) || cost < 0) return false
    const a = resume ? s.action : null
    const handling = s.pending.reduce((sum, item) => sum + item.left, cost)
    const work = a?.left ?? 0
    const required = a?.kind === '等待' ? Math.max(handling, work) : handling + work
    if (required > this.end - s.now) return false

    s.pending.push({
      id: 'resolve/' + s.cursor,
      left: cost,
      label: resume ? '处理完毕' : '放弃行动',
    })
    s.blocked = false
    s.action = null
    // Resolve the newest incident first. Only elapsed time counts toward waiting.
    while (s.pending.length) {
      const item = s.pending.at(-1)!
      const before = s.now
      this.advance(item.left)
      const elapsed = s.now - before
      item.left -= elapsed
      if (a?.kind === '等待') a.left = Math.max(0, a.left - elapsed)
      if (s.blocked) break
      s.pending.pop()
      s.log.push({ id: item.id, place: '附近', at: s.now, label: item.label })
    }
    s.action = a
    this.advance(0)
    return true
  }
  tick(realMs: number, ratio: number, speed: number, fast = 1800) {
    const s = this.s
    if (s.blocked || !speed || s.now === this.end) return
    if ([realMs, ratio, speed, fast].some((n) => !Number.isFinite(n) || n < 0))
      throw RangeError('倍率无效')
    const raw = s.carry + realMs * (s.action ? fast : ratio * speed)
    const ms = Math.floor(raw + 1e-7)
    s.carry = Math.max(0, raw - ms)
    // Discard unspent accelerated time on arrival or interruption.
    const stop = s.action && ms >= s.action.left
    this.advance(Math.min(ms, s.action?.left ?? Infinity))
    if (stop || s.blocked) s.carry = 0
  }
}
