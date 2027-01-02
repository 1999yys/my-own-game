import { Ledger, words } from './e5-ledger'
import { people, Village, defaults } from './residents'
import { District, releaseGuest } from './distance'
import { initial, WorldClock, type Occurrence } from './world-clock'
import { minute, day, limit } from './calendar'

function seed(ids = ['you', people[0]!.id, people[2]!.id, 'traveller']) {
  const [me, friend, contact, guest] = ids as [string, string, string, string]
  const book = new Ledger()
  book.d.names = {
    [me]: '我',
    [friend]: people[0]!.name,
    [contact]: people[2]!.name,
    [guest]: '过路客',
  }
  Object.assign(book.bond(friend, me), {
    like: 4,
    trust: 1,
    close: 5,
    time: -2,
  })
  Object.assign(book.bond(contact, me), { respect: 5, trust: 3, close: 1 })
  Object.assign(book.bond(me, friend), { close: 4, trust: 4 })
  const visitor = {
    ...new District(100).data.residents[0]!,
    id: guest,
    name: '过路客',
    home: '',
    temporary: true,
    ties: [] as string[],
    promises: [] as string[],
    memories: [] as string[],
    job: '',
    site: '',
  }
  return {
    lastReply: null as null | {
      id: number
      to: string
      role: ReturnType<Trial['perspective']>
    },
    ageOffset: 0,
    me,
    friend,
    contact,
    guest,
    visitor,
    now: 9 * 60 * minute,
    queue: [] as Occurrence[],
    d: book.d,
    stock: [] as number[],
    remind: true,
    claims: [] as {
      ref: number
      by: string
      heard: number
      words: string
      belief: string
    }[],
    disclosures: [] as {
      ref: number
      source: string
      listener: string
      place: string
      at: number
    }[],
    knownLeaks: [] as number[],
    notes: [] as string[],
    traces: [] as string[],
    plans: {} as Record<
      number,
      { reason: string; arrival: number | null; at: number; delivery: number }
    >,
  }
}
export class Trial extends Ledger {
  constructor(public s = seed()) {
    super(s.d)
  }
  save() {
    return JSON.stringify({ version: 1, ...this.s })
  }
  static load(raw: string) {
    const { version, ...s } = JSON.parse(raw)
    if (version !== 1) throw Error('版本不符')
    return new Trial(s)
  }
  note(text: string) {
    if (this.s.notes.length >= 40) this.s.notes.shift()
    this.s.notes.push(text)
    return text
  }
  trace(text: string) {
    if (this.s.traces.length >= 80) this.s.traces.shift()
    this.s.traces.push(
      this.d.day +
        1 +
        '日 ' +
        (Math.floor(this.s.now / minute) % 1440) +
        '分 · ' +
        text,
    )
  }
  hunt(rabbit = false) {
    const f = this.fact(
      '猎获',
      this.s.me,
      '',
      rabbit ? '溪口' : '南山',
      rabbit ? '野兔' : '鹿',
      rabbit ? 2 : 1,
    )
    this.see(this.s.me, f, '猎获')
    this.s.stock.push(f.id)
    this.note(words(f, this.d.day))
    return f.id
  }
  rain() {
    const { me, guest, friend, visitor } = this.s
    const f = this.fact('避雨', me, guest, '桥亭', '借伞避雨')
    this.see(me, f, '借伞相助')
    this.see(friend, f, '看见相助')
    this.see(guest, f, '躲雨')
    this.bond(guest, me).like++
    visitor.memories.push(String(f.id))
    releaseGuest(visitor)
    this.d.items['伞-' + f.id] = { owner: me, ref: f.id }
    this.note('桥亭一场急雨，你借伞给旅人，老友也在场。')
    return f.id
  }
  recall(item: string, person: string) {
    const i = this.d.items[item]
    return i?.owner === person
      ? this.d.books[person]?.find((m) => m.id === i.ref)
      : undefined
  }
  perspective(
    id: number,
    to: string,
  ): '当事人' | '目击者' | '曾听闻' | '已淡忘' | '初次听闻' {
    const list = this.d.books[to] ?? []
    const own = list.find((m) => m.id === id && m.via === '亲历')
    if (own) return own.who === to || own.with === to ? '当事人' : '目击者'
    if (list.some((m) => m.id === id)) return '曾听闻'
    const told = this.d.books[this.s.me]?.find((m) => m.id === id)
    return told?.with === to || told?.who === to ? '已淡忘' : '初次听闻'
  }
  talk(id: number, to: string, mode: string) {
    const { me } = this.s
    const role = this.perspective(id, to)
    const previous=this.index.get(JSON.stringify([to,id,me]))?.count
    const l = this.send(me, to, id, mode)
    if (!l) return
    this.deliver(l)
    const text = words(l.story, this.d.day)
    const b = this.bond(to, me)
    this.s.lastReply = { id, to, role }
    const prior = this.index.get(this.key(to, l.story))
    const reply = {
      当事人: '那回的事，我还记得。',
      目击者: '那天我也在旁边，看见了。',
      曾听闻: prior?.correction && previous!==l.story.count
        ? '和先前听的不一样，我先记下这回的说法。'
        : '这件事我听说过。',
      已淡忘: '隔得久了，我记不大清了。',
      初次听闻:
        l.story.kind !== '猎获'
          ? '这事我还是头一回听说。'
          : l.story.belief === '存疑'
            ? '当真？下回带我瞧瞧。'
            : l.story.count > 1
              ? '这么多，可得找人帮忙！'
              : '好身手！',
    }
    const answer = reply[role]
    this.trace(
      this.d.names[to] +
        ' · ' +
        role +
        '听到「' +
        text +
        '」' +
        l.story.belief +
        '，信任 ' +
        b.trust,
    )
    return this.note(
      '你说「' + text + '。」 ' + this.d.names[to] + '道「' + answer + '」',
    )
  }
  gift(to: string) {
    const b = this.bond(to, this.s.me)
    b.like += 1 / (++b.gifts) ** 2
    this.trace('赠礼只影响好感 · ' + b.like.toFixed(2))
    this.note('对方收下了点心。')
  }
  confide(to: string) {
    const b = this.bond(to, this.s.me)
    return b.close >= 3 && b.trust + b.secret >= 3 && b.time >= 0
  }
  secret(id: number, to: string) {
    const { me } = this.s
    if (
      !this.d.books[to]?.some((m) => m.id === id && m.source === me && m.place)
    )
      return this.note('先告诉对方猎场在哪儿。')
    if (
      this.d.vows.some(
        (v) => v.kind === '保密' && v.ref === id && v.from === to,
      )
    )
      return this.note('已经说好。')
    const b = this.bond(to, me)
    if (b.like + b.respect < 3) return this.note('我可不敢保证。')
    this.promise(id, to, me, '保密')
    return this.note('放心，我不往外说。')
  }
  relay(
    id: number,
    from: string,
    to: string,
    pressure: number,
    discretion: number,
  ) {
    if (!this.d.books[from]?.some((m) => m.id === id)) return
    const v = this.d.vows.find(
      (x) => x.kind === '保密' && x.ref === id && x.from === from,
    )
    const hides =
      pressure <
      discretion + (v ? 2 : 0) + (this.bond(from, this.s.me).close >= 4 ? 1 : 0)
    if (v && hides) {
      this.trace('受托后守口，未告知')
      return
    }
    const l = this.send(from, to, id, hides ? '隐去地点' : '如实')
    if (!l) return
    this.deliver(l)
    this.trace(
      this.d.names[from] +
        '向' +
        this.d.names[to] +
        '说「' +
        words(l.story, this.d.day) +
        '」' +
        l.story.belief,
    )
    if (v && l.story.place && from !== to && to !== v.to) {
      v.result = '泄露'
      if (
        !this.s.disclosures.some((x) => x.ref === v.id && x.listener === to)
      ) {
        this.s.disclosures.push({
          ref: v.id,
          source: from,
          listener: to,
          place: l.story.place,
          at: this.s.now,
        })
      }
    }
  }
  discover(id: number) {
    const { guest, me } = this.s
    const v = this.d.vows.find(
      (x) =>
        x.ref === id &&
        x.kind === '保密' &&
        x.result === '泄露' &&
        this.s.disclosures.some(
          (z) => z.listener === guest && z.ref === x.id,
        ) &&
        !this.s.knownLeaks.includes(x.id),
    )
    const m = this.s.disclosures.find(
      (z) => z.listener === guest && z.ref === v?.id,
    )
    if (!v || !m) return this.note('旅人没提起猎场的来处。')
    this.s.knownLeaks.push(v.id)
    this.bond(me, v.from).secret--
    this.trace('旅人指明来源，守密记录 −1')
    return this.note(
      '旅人说「' + this.d.names[v.from] + '告诉我，是在' + m.place + '。」',
    )
  }
  invite(id: number, to: string, meal: boolean, condition: string) {
    const { me, now, queue } = this.s
    if (!this.d.books[me]?.some((m) => m.id === id && m.kind === '猎获'))
      return this.note('先选一段狩猎经历。')
    if (meal && !this.s.stock.includes(id))
      return this.note('食材不在手里了，改约在茶摊吧。')
    const b = this.bond(to, me)
    const start = (Math.floor(now / day) + 1) * day
    // C2–C4 provides the sample guest schedule. Map the role, not the original actor ID.
    const sim = new Village({
      ...defaults,
      ill: condition === '照料',
      post: '迟到',
    })
    sim.advance(850)
    const m = sim.s.meeting
    const due = start + m.at * minute
    if (
      start + day > limit ||
      this.d.vows.some(
        (v) => v.kind === '饭约' && v.due === due && v.result === '待履行',
      )
    )
      return this.note('明日暂时约不开。')
    if (
      b.time <= -5 ||
      m.reply !== '接受' ||
      b.close + b.like + (meal ? 0 : b.respect) < 4
    )
      return this.note('咱们改日再约吧。')
    if (meal) this.s.stock = this.s.stock.filter((i) => i !== id)
    const v = this.promise(id, to, me, '饭约', meal ? '客栈' : '茶摊', due)
    const arrival = condition === '爽约' ? null : m.arrival
    this.s.plans[v.id] = { reason: m.reason, arrival, at: 0, delivery: 0 }
    const add = (label: string, t: number) =>
      queue.push({
        id: v.id + '/' + label,
        at: start + t * minute,
        label,
        place: v.place,
      })
    add('赴约', arrival ?? m.deadline)
    if (m.sent) {
      add('寄信', m.sent)
      add('送达', m.delivery)
    }
    return this.note('说好了，明日申初，在' + v.place + '见。')
  }
  advance(minutes: number) {
    const s = this.s
    const clock = new WorldClock(
      s.queue,
      limit,
      (e) => {
        const v = this.d.vows.find((x) => x.id === Number(e.id.split('/')[0]))!
        const p = s.plans[v.id]!,
          b = this.bond(v.to, v.from)
        s.now = e.at
        this.d.day = s.ageOffset + Math.floor(e.at / day)
        if (e.label === '寄信') {
          p.at = e.at
          this.trace('托人传话 · ' + p.reason)
          return
        }
        if (e.label === '送达') {
          p.delivery = e.at
          v.notice = p.reason
          for (const c of s.claims) if (c.ref === v.id) c.belief = '来信佐证'
          b.time++
          this.trace('迟信佐证，守时判断 +1')
          this.note('迟信送到，原来是' + v.notice + '。')
          return
        }
        v.result = p.arrival === null ? '缺席' : '到场'
        const change = p.arrival === null ? -2 : 1
        b.time += change
        const f = this.fact(
          '饭约',
          s.me,
          v.from,
          v.place,
          this.d.names[v.from] + v.result,
        )
        this.see(s.me, f, v.result)
        this.see(v.from, f, p.reason || v.result)
        this.trace(e.id + ' ' + v.result + ' 守时 ' + change)
        this.note(this.d.names[v.from] + ' · ' + v.place + ' · ' + v.result)
      },
      initial(s.now),
    )
    clock.advance(minutes * minute)
    s.now = clock.s.now
    s.queue = clock.queue.slice(clock.s.cursor)
    this.d.day = s.ageOffset + Math.floor(s.now / day)
  }
  excuse(to: string, forgive: boolean) {
    const v = [...this.d.vows]
      .reverse()
      .find((x) => x.from === to && x.kind === '饭约' && x.result === '缺席')
    if (!v || v.notice || v.forgiven) return this.note('没有待解释的失约。')
    const b = this.bond(this.s.me, to)
    if (forgive) {
      v.forgiven = true
      b.like++
      this.trace('接受道歉，和气 +1，守时不变')
      return this.note('这回就算了。下回记得提前捎信。')
    }
    const claim = '家中有人病了'
    if (!this.s.claims.some((c) => c.ref === v.id))
      this.s.claims.push({
        ref: v.id,
        by: to,
        heard: this.s.now,
        words: claim,
        belief: b.trust + b.time > 0 ? '暂信' : '存疑',
      })
    this.trace(
      claim +
        ' · 实情 ' +
        (this.s.plans[v.id]!.reason || '无故') +
        ' · ' +
        (b.trust + b.time > 0 ? '暂信' : '存疑'),
    )
    return this.note('对方解释「' + claim + '。」 尚无旁证。')
  }
}
export { seed }
