import { Trial, seed } from './e5'
import {
  arrows,
  branches,
  goods,
  mountain,
  voices,
  companion,
  type Voice,
  type Line,
  type Item,
} from './f4-lines'
import type { Memory } from './e5-ledger'
type Intent = '分享' | '诉苦' | '请教' | '邀饭' | '夸大' | '说箭法'
const state = () => ({
  who: companion.id,
  bow: true,
  busy: false,
  private: true,
  hasPast: true,
  archery: false,
  aside: false,
  seen: false,
  refuse: false,
  history: [] as { code: string; group: string; id: number; to: string }[],
  told: [] as string[],
  started: [] as string[],
  shared: 0,
  plan: 0,
  result: 0,
  asked: false,
  declined: false,
  forgot: false,
  song: false,
  songEnded: false,
  gone: false,
})
export class Talk {
  t = new Trial(seed(['you', companion.id, voices[2]!.id, 'traveller']))
  s = state()
  last = ''
  constructor(public cast: Voice[] = voices) {
    this.s.who = cast[0]!.id
    for (const v of cast) {
      this.t.d.names[v.id] = v.id
      Object.assign(this.t.bond(v.id, this.me), { like: 3, close: 3, time: 0 })
    }
    this.catch('鲫鱼')
    this.catch('鲤鱼')
    this.t.advance(1560)
    this.catch('野兔')
  }
  get me() {
    return this.t.s.me
  }
  get voice() {
    return this.cast.find((v) => v.id === this.s.who)!
  }
  get focus() {
    return this.s.archery && this.voice.interest === '吃食'
      ? '弓箭'
      : this.voice.interest
  }
  get day() {
    return this.t.d.day
  }
  save() {
    return JSON.stringify([this.t.save(), this.s])
  }
  load(raw: string) {
    const [world, s] = JSON.parse(raw)
    this.t = Trial.load(world)
    this.s = s
    this.last = '已回读'
  }
  catch(item: Item) {
    const f = this.t.fact('猎获', this.me, '', goods[item].place, item, 2)
    this.t.see(this.me, f, '收获')
    this.t.s.stock.push(f.id)
    return f.id
  }
  journal(q = '') {
    return this.t
      .find(this.me, q)
      .filter((m) => m.kind === '猎获' && Object.hasOwn(goods, m.item))
  }
  memory(id: number, to = this.s.who) {
    return this.t.index.get(JSON.stringify([to, id, this.me]))
  }
  report(id: number, to = this.s.who, mode = '如实') {
    const l = this.t.send(this.me, to, id, mode)
    if (l) this.t.deliver(l)
  }
  inspect(m: Memory) {
    const id = m.id,
      rabbit = m.item === '野兔',
      held = this.t.s.stock.includes(id)
    const discussed = this.memory(id)
    const expert = goods[m.item as Item].trade === this.voice.job
    const choices: [Intent, string, number][] = [
      ['分享', '', discussed ? 6 : 10],
      [
        '诉苦',
        !goods[m.item as Item].wait ? '没有久等依据' : '',
        expert ? 8 : 5,
      ],
      ['请教', !rabbit || this.voice.job !== '猎户' ? '不适用蹲守经验' : '', 9],
      ['邀饭', !held ? '食材不在手中' : '', discussed ? 10 : 7],
      ['说箭法', !rabbit ? '并非弓猎' : '', expert ? 7 : 4],
      ['夸大', !rabbit ? '无对应短句' : '', 1],
    ]
    return choices
      .map(([intent, reason, score]) => ({
        intent,
        reason,
        score:
          score +
          (m.day === this.day ? 4 : 0) -
          (this.s.history
            .slice(-2)
            .some((h) => h.code === '选' + intent && h.id === id)
            ? 5
            : 0),
      }))
      .sort((a, b) => b.score - a.score)
  }
  recommend() {
    return this.journal()
      .filter((m) => this.day - m.day <= 3)
      .flatMap((m) =>
        this.inspect(m)
          .filter((r) => !r.reason && r.intent !== '夸大')
          .map((r) => ({ ...r, m })),
      )
      .sort((a, b) => b.score - a.score)
      .slice(0, 3)
  }
  has(past: string) {
    return this.s.hasPast && this.voice.past.includes(past)
  }
  optional(l: Line, id: number) {
    if (
      l.past &&
      (!this.has(l.past) || this.s.told.includes(this.s.who + '/' + l.code))
    )
      return '无此经历或已讲'
    const recent = this.s.history
      .filter((h) => !h.code.startsWith('选'))
      .slice(-3)
    if (recent.some((h) => h.code === l.code)) return '近期原句'
    if (recent.some((h) => h.group === l.group && h.id === id))
      return '同义重复'
    return ''
  }
  say(l: Line, id: number, required = false) {
    const skip = required ? '' : this.optional(l, id)
    this.last = l.code + ' · ' + (skip || '采用')
    if (skip) return { text: '嗯。', code: 'S05', group: '收住' }
    if (l.past) this.s.told.push(this.s.who + '/' + l.code)
    this.s.history.push({ id, to: this.s.who, code: l.code, group: l.group })
    this.s.history = this.s.history.slice(-16)
    return l
  }
  street(m: Memory, intent: Intent): { you: string; answer: Line } {
    const id = m.id,
      to = this.s.who,
      item = m.item as Item,
      g = goods[item]
    const base = (text: string, code = '短答'): Line => ({
      code,
      text,
      group: code,
    })
    if (
      !this.inspect(m).some((r) => r.intent === intent && !r.reason) ||
      this.s.busy
    )
      return { you: '', answer: base('改日再聊。') }
    const prior = this.memory(id)?.count
    const mode = intent === '夸大' ? '夸大' : '如实'
    const n = m.count + (mode === '夸大' ? 2 : 0)
    const qty = (['零', '一', '两', '三', '四'][n] ?? String(n)) + g.unit
    const harvest = qty + item
    this.s.history.push({ code: '选' + intent, group: '选择', id, to })
    const reply = (you: string, l: Line, required = false) => ({
      you,
      answer: this.say(l, id, required),
    })
    if (intent === '邀饭') {
      const result = this.s.refuse
        ? '明儿不成，改日再聚吧。'
        : this.t.invite(id, to, true, '如期')
      return reply(
        '明日申初，在客栈吃顿' + item + '？',
        base(result, '约定'),
        true,
      )
    }
    if (intent === '请教') {
      return reply(
        '松树底下等了半天，腿都蹲麻了。你平常怎么等？',
        this.has('旧毡') ? mountain : base('先拣个背风的地方。'),
      )
    }
    // These utterances explicitly supply a quantity. Omitted locations are not broadcast.
    const full =
      (intent === '分享' || intent === '夸大') &&
      (prior === undefined || prior === n)
    this.report(id, to, full ? mode : '隐去地点')
    if (prior !== undefined && prior !== n) {
      return reply(
        '那趟我打了' + harvest + '。',
        base(
          '我记着你说的是' +
            (['零', '一', '两', '三', '四'][prior] ?? String(prior)) +
            g.unit +
            '。是我把两趟记混了？',
          'B54',
        ),
        true,
      )
    }
    if (intent === '诉苦') {
      const expert = this.voice.job === g.trade
      const text =
        expert && this.focus !== '体贴'
          ? '我还想问你怎么' + g.verb + '的呢。得，先找个地方坐坐吧。'
          : '那就先歇歇吧。'
      return reply(harvest + '，等得我腰都直不起来了。', {
        code: text.length > 12 ? 'S06' : 'S04短',
        group: '先歇',
        text,
      })
    }
    if (intent === '说箭法')
      return reply(
        '上回打野兔一共放了两箭。瞧，两只！',
        this.voice.job === '猎户' ? arrows : base('好准头！'),
      )
    if (prior === n)
      return reply(
        '还记得我在' + m.place + g.verb + '的那' + harvest + '么？',
        base('记得。上回你说的' + qty + '。', 'B57'),
        true,
      )
    if (mode === '夸大')
      return reply(
        m.place + '那趟，我打了' + harvest + '。',
        base('四只？那可够你拎的。', 'B52'),
      )
    const today = this.day === m.day
    const opening =
      today && item === '野兔'
        ? '今早上南山，打了两只野兔。第二只可叫我好等，日头都晒到后脖颈了。'
        : (today ? '今早' : '上回') +
          '在' +
          m.place +
          '，我' +
          g.verb +
          '了' +
          harvest +
          '。'
    let line =
      item === '野兔' && today ? branches[this.focus] : branches['体贴']
    if (line?.code === 'I01' && !this.s.bow)
      line = base('你倒沉得住气。第二只离你多远？', 'I02')
    return reply(opening, line ?? base('辛苦了。'))
  }
  drink() {
    if (this.s.shared) return
    this.t.advance((1200 - ((this.t.s.now / 60000) % 1440) + 1440) % 1440)
    const f = this.t.fact('共饮', this.me, this.s.who, '房顶', '喝酒')
    for (const a of [this.me, this.s.who]) this.t.see(a, f, '共饮')
    this.s.shared = f.id
  }
  intend() {
    if (!this.s.shared || this.s.gone || this.s.plan) return
    const f = this.t.fact('打算', this.me, '', '房顶', '明日进山')
    this.t.see(this.me, f, '打算')
    this.s.plan = f.id
    this.report(f.id)
  }
  later(went: boolean) {
    const s = this.s
    const planned = this.t.d.facts[s.plan]
    const day = planned ? planned.day + 2 : this.day + 2
    this.t.advance(Math.max(0, day * 1440 + 660 - this.t.s.now / 60000))
    if (s.plan && !s.result) {
      const f = this.t.fact('出行', this.me, '', '', went ? '去了' : '没去')
      f.day = planned!.day + 1
      this.t.see(this.me, f, '结果')
      s.result = f.id
    }
  }
  forgetPlan() {
    const { who, plan } = this.s
    if (!plan || !this.memory(plan)) return
    this.t.d.books[who] = this.t.d.books[who]!.filter((m) => m.id !== plan)
    this.t.reindex()
    this.s.forgot = true
  }
  mayAnswer() {
    return (
      !this.s.busy &&
      this.s.private &&
      this.s.result &&
      !this.s.forgot &&
      !!this.memory(this.s.plan) &&
      !this.memory(this.s.result)
    )
  }
  encounter() {
    const s = this.s
    if (s.busy || !s.private || (s.declined && this.memory(s.plan))) return ''
    const plan = this.memory(s.plan)
    if (
      plan &&
      this.mayAnswer() &&
      !s.asked &&
      !s.declined &&
      this.day - plan.day === 2
    ) {
      s.asked = true
      return '前儿说要进山，去成了没？'
    }
    for (const m of this.t.d.books[s.who] ?? []) {
      if (
        m.kind !== '猎获' ||
        m.item !== '野兔' ||
        this.focus !== '山路' ||
        m.count !== 2 ||
        !m.correction ||
        this.t.d.vows.some((v) => v.ref === m.id && v.kind === '保密')
      )
        continue
      const k = s.who + '/' + m.id
      if (!s.started.includes(k)) {
        s.started.push(k)
        return '上回说的那两只野兔，你是在一处打的么？'
      }
    }
    if (
      s.seen &&
      !this.t.d.books[s.who]?.some((m) => m.item === '野兔') &&
      !s.started.includes('seen/' + s.who)
    ) {
      s.started.push('seen/' + s.who)
      return '我在街口瞧见你拎着兔子。哪儿来的？'
    }
    return ''
  }
  answer(refuse = false) {
    if (!this.mayAnswer()) return ''
    if (refuse) {
      this.s.declined = true
      return '嗯。'
    }
    this.report(this.s.result)
    this.s.declined = false
    return this.memory(this.s.result)?.item === '去了'
      ? '那你先歇歇，脚还疼么？'
      : '这可好，山没爬成，茶倒续了好几壶吧？'
  }
}
