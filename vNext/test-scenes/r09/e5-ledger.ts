export type Fact = {
  id: number
  day: number
  kind: '猎获' | '避雨' | '照面' | '饭约' | '打算' | '出行' | '共饮'
  who: string
  with: string
  place: string
  item: string
  count: number
}
export type Memory = Fact & {
  source: string
  root: string
  via: string
  heard: number
  view: string
  belief: string
  revision?: number
  correction?: { previous: number; source: string; day: number; via: string }
}
export type Bond = {
  like: number
  trust: number
  respect: number
  close: number
  time: number
  secret: number
  gifts: number
}
export type Vow = {
  id: number
  ref: number
  from: string
  to: string
  kind: '保密' | '饭约'
  place: string
  due: number
  result: string
  forgiven: boolean
  notice: string
}
export type Letter = { from: string; to: string; story: Memory }
export function blank() {
  return {
    serial: 0,
    sequence: 0,
    day: 0,
    names: {} as Record<string, string>,
    facts: {} as Record<number, Fact>,
    books: {} as Record<string, Memory[]>,
    edges: {} as Record<string, Record<string, Bond>>,
    vows: [] as Vow[],
    mail: [] as Letter[],
    items: {} as Record<string, { ref: number; owner: string }>,
    impressions: {} as Record<string, number>,
  }
}
export function words(m: Fact, today: number) {
  const age = today - m.day
  const when =
    age === 0 ? '今天' : age === 1 ? '昨天' : age > 365 ? '那年' : age + '天前'
  const what =
    m.kind === '猎获'
      ? '猎到了' +
        (['', '一', '两', '三', '四'][m.count] ?? m.count) +
        (m.item === '鹿' ? '头' : '只') +
        m.item
      : m.item
  return when + (m.place ? '在' + m.place : '') + what
}
export class Ledger {
  constructor(public d = blank()) {
    this.d.sequence ??= 0
    this.reindex()
  }
  // One entry per listener and original source. Forwarding cannot create independent evidence.
  index = new Map<string, Memory>()
  key(person: string, m: Memory) {
    return JSON.stringify([person, m.id, m.root])
  }
  reindex() {
    this.index.clear()
    for (const [id, book] of Object.entries(this.d.books))
      for (const m of book) this.index.set(this.key(id, m), m)
  }
  bond(a: string, b: string) {
    return ((this.d.edges[a] ??= {})[b] ??= {
      like: 0,
      trust: 0,
      respect: 0,
      close: 0,
      time: 0,
      secret: 0,
      gifts: 0,
    })
  }
  fact(
    kind: Fact['kind'],
    who: string,
    other: string,
    place: string,
    item: string,
    count = 1,
  ) {
    const f = {
      id: ++this.d.serial,
      day: this.d.day,
      kind,
      who,
      with: other,
      place,
      item,
      count,
    }
    this.d.facts[f.id] = f
    return f
  }
  record(a: string, m: Memory) {
    const key = this.key(a, m)
    if (this.index.has(key)) return false
    this.index.set(key, m)
    ;(this.d.books[a] ??= []).push(m)
    return true
  }
  see(a: string, f: Fact, view: string) {
    return this.record(a, {
      ...f,
      view,
      root: a,
      source: a,
      via: '亲历',
      heard: this.d.day,
      belief: '确定',
    })
  }
  find(a: string, q = '', recent = false) {
    return (this.d.books[a] ?? [])
      .filter(
        (m) =>
          (!recent || this.d.day - m.heard <= 3) &&
          [
            m.place,
            m.item,
            m.view,
            this.d.names[m.who],
            this.d.names[m.with],
            this.d.names[m.source],
          ].some((x) => x?.includes(q)),
      )
      .reverse()
  }
  send(from: string, to: string, id: number, mode = '如实') {
    const m = this.d.books[from]?.find((x) => x.id === id)
    if (!m || from === to) return
    const story: Memory = {
      ...m,
      source: from,
      via: m.via === '亲历' ? '直接告知' : '转述',
      view: '听闻',
      belief: '待证',
    }
    // Order at the originating speaker, never at a relay or at receipt.
    delete story.correction
    if (m.via === '亲历') story.revision = ++this.d.sequence
    if (mode === '隐去地点') story.place = ''
    if (mode === '夸大' && story.kind === '猎获') story.count += 2
    const l = { from, to, story }
    this.d.mail.push(l)
    return l
  }
  deliver(only?: Letter) {
    const i = only ? this.d.mail.indexOf(only) : 0
    const batch =
      i < 0 ? [] : this.d.mail.splice(i, only ? 1 : this.d.mail.length)
    for (const { to, from, story } of batch) {
      const b = this.bond(to, from)
      story.heard = this.d.day
      story.belief = this.d.books[to]?.some(
        (m) => m.id === story.id && m.via === '亲历' && m.count !== story.count,
      )
        ? '与亲历不符'
        : b.trust > 1
          ? '暂信'
          : '存疑'
      const prior = this.index.get(this.key(to, story))
      if (!prior) {
        this.record(to, story)
        continue
      }
      if (prior.via === '亲历' || (story.revision ?? 0) < (prior.revision ?? 0))
        continue
      // An echo of the same utterance cannot replace a direct account.
      if (
        story.revision === prior.revision &&
        story.via === '转述' &&
        (prior.place || !story.place || prior.count !== story.count)
      )
        continue
      const changed = story.count !== prior.count
      if (changed) {
        prior.correction = {
          previous: prior.count,
          source: from,
          day: this.d.day,
          via: story.via,
        }
        story.belief = '前后矛盾，暂记新说法'
      }
      if (
        changed ||
        (!prior.place && story.place) ||
        story.via === '直接告知'
      ) {
        const belief =
          prior.correction && !changed ? prior.belief : story.belief
        Object.assign(prior, story, {
          place: story.place || prior.place,
          belief,
        })
      } else prior.revision = story.revision ?? 0
    }
    return batch
  }
  promise(
    ref: number,
    from: string,
    to: string,
    kind: Vow['kind'],
    place = '',
    due = 0,
  ) {
    const v = {
      id: ++this.d.serial,
      ref,
      from,
      to,
      kind,
      place,
      due,
      result: '待履行',
      forgiven: false,
      notice: '',
    }
    this.d.vows.push(v)
    return v
  }
  compact() {
    const { books, facts, items, vows, mail, impressions, day } = this.d
    const keep = new Set([
      ...Object.values(items).map((i) => i.ref),
      ...vows.map((v) => v.ref),
      ...mail.map((l) => l.story.id),
    ])
    for (const [id, list] of Object.entries(books)) {
      books[id] = list.filter((m) => {
        if (m.kind === '照面' && day - m.heard > 7) {
          const other = m.who === id ? m.with : m.who
          const key = JSON.stringify([id, other, m.place])
          impressions[key] = (impressions[key] ?? 0) + 1
          return false
        }
        if (
          day - m.heard > 365 &&
          m.view === '躲雨' &&
          (this.d.edges[id]?.[m.who]?.close ?? 0) < 3
        )
          return false
        keep.add(m.id)
        return true
      })
    }
    for (const f of Object.values(facts))
      if (!keep.has(f.id)) delete facts[f.id]
    this.reindex()
  }
}
