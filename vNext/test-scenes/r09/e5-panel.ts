import { Trial } from './e5'
import { Ledger, words } from './e5-ledger'
import { year } from './e5-scale'
import { calendar } from './calendar'
const pageSize = 10
let page = 0
let t = new Trial(),
  selected = 0,
  to = t.s.friend,
  query = '',
  recent = true,
  condition = '如期',
  debug = false,
  viewer = to,
  pressure = 0,
  careful = false
// Keep the fixture outside the timed interactions.
const size = Number(new URLSearchParams(location.search).get('entries'))
if ([100, 1000, 5000].includes(size)) {
  t.s.ageOffset = t.d.day = 365
  for (let i = 1; i <= size; i++) {
    const f = t.fact(
      '猎获',
      t.s.me,
      '',
      '山道' + String(i).padStart(4, '0'),
      '野兔',
      2,
    )
    f.day = Math.floor((i * 365) / size)
    t.see(t.s.me, f, '猎获')
    t.d.books[t.s.me]!.at(-1)!.heard = f.day
  }
}
const main = document.querySelector('main')!
const slots = new Map<string, string>()
function save(label: string) {
  slots.set(
    label,
    JSON.stringify({
      raw: t.save(),
      selected,
      to,
      condition,
      pressure,
      careful,
    }),
  )
}
function restore(label: string) {
  const a = JSON.parse(slots.get(label)!)
  t = Trial.load(a.raw)
  selected = a.selected
  to = a.to
  condition = a.condition
  pressure = a.pressure
  careful = a.careful
  recent = false
  query = ''
  page = Math.max(
    0,
    Math.floor(t.find(t.s.me).findIndex((m) => m.id === selected) / pageSize),
  )
}
function draw() {
  const { s, d } = t,
    { me, friend, guest, contact } = s
  const names = [friend, contact, guest],
    buttons: (() => void)[] = []
  function btn(label: string, fn: () => void, style = '', off = false) {
    return (
      '<button class="' +
      style +
      '" data-i="' +
      (buttons.push(fn) - 1) +
      '" ' +
      (off ? 'disabled' : '') +
      '>' +
      label +
      '</button>'
    )
  }
  const group = (arr: string[]) => arr.join('')
  const matches = t.find(me, query, recent)
  const pages = Math.ceil(matches.length / pageSize)
  page = Math.min(page, Math.max(0, pages - 1))
  const entries = matches.slice(page * pageSize, (page + 1) * pageSize)
  const m = entries.find((x) => x.id === selected)
  if (!m) selected = 0
  const list = () =>
    group(
      entries.map((e) =>
        btn(
          words(e, d.day),
          () => (selected = e.id),
          e.id === selected ? 'active' : '',
        ),
      ),
    ) || '没有符合条件的往事'
  function change(next: number) {
    page = next
    selected = 0
  }
  function filter(value: boolean) {
    recent = value
    change(0)
  }
  function add(id: number) {
    query = ''
    page = 0
    selected = id
  }
  const pager =
    btn('首页', () => change(0), '', page === 0) +
    btn('上一页', () => change(page - 1), '', page === 0) +
    ' ' +
    (pages ? page + 1 : 0) +
    ' / ' +
    pages +
    ' ' +
    btn('下一页', () => change(page + 1), '', page + 1 >= pages) +
    btn('尾页', () => change(pages - 1), '', page + 1 >= pages)
  const hunt = m?.kind === '猎获'
  const held = s.stock.includes(selected)
  const c = calendar(s.now)
  const choice = (label: string, fn: () => void) => btn(label, fn, 'primary')
  const conduct = (mode: string) => btn(mode, () => t.talk(selected, to, mode))
  const vows = d.vows.filter((v) => v.to === me)
  main.innerHTML = `<header><h1>江湖见闻录</h1>试演 · 第${Math.floor(s.now / 86400000) + 1}日　${c.time.slice(0, 5)}　${btn('过一天', () => t.advance(1440))}${btn(
    '重置',
    () => {
      t = new Trial()
      slots.clear()
      page = 0
      selected = 0
      viewer = to = friend
      condition = '如期'
      recent = true
      query = ''
      debug = false
      pressure = 0
      careful = false
    },
  )}</header>
 <section><aside><h2>一　添一段经历</h2>
 ${choice('南山猎鹿', () => add(t.hunt()))}${btn('溪口猎兔', () => add(t.hunt(true)))}${btn('桥亭避雨', () => add(t.rain()))}
 <hr>${btn('近三日', () => filter(true), recent ? 'active' : '')}${btn('全部往事', () => filter(false), !recent ? 'active' : '')}
 <input placeholder="查人物、地点、猎物" aria-label="查往事">
 <div id="list">${list()}</div><small>共 ${matches.length} 条 · ${m ? '选中 #' + m.id : '请选择本页往事'}</small><div id="pager">${pager}</div>
 <hr><h2>约定　${btn(s.remind ? '关闭提醒' : '开启提醒', () => (s.remind = !s.remind))}</h2>
 ${vows.map((v) => d.names[v.from] + ' · ' + v.kind + ' ' + v.place + ' ' + (v.kind === '保密' ? (s.knownLeaks.includes(v.id) ? '得知泄密' : '已答应') : v.result + (v.forgiven ? ' · 已和解' : '') + (v.result === '待履行' && s.remind ? ' · 第' + (Math.floor(v.due / 86400000) + 1) + '日 16:00' : '') + (v.notice ? ' · 迟信称' + v.notice : ''))).join('<br>') || '尚无约定'}
 </aside><article><h2>二　找谁说说</h2>
 ${group(names.map((a, i) => btn(['老友', '熟人', '旅人'][i] + ' · ' + d.names[a], () => (to = a), to === a ? 'active' : '')))}
 <blockquote>${m ? words(m, d.day) + (hunt ? (held ? '　· 食材在手' : '　· 不在手中') : '') : '从左侧选一件事，看看话传到别人耳里会变成什么样。'}</blockquote>
 ${
   m
     ? conduct('如实') +
       (hunt
         ? conduct('隐去地点') +
           conduct('夸大') +
           btn('嘱咐保密', () => t.secret(selected, to)) +
           btn('打听来处', () => t.discover(selected)) +
           btn(
             '卖掉食材',
             () => {
               s.stock = s.stock.filter((i) => i !== selected)
               t.note('食材已售。')
             },
             '',
             !held,
           )
         : '')
     : ''
 }
 ${
   m?.kind === '避雨'
     ? btn(
         '赠伞',
         () => {
           const i = d.items['伞-' + selected]!
           if (i.owner === me) {
             i.owner = to
             t.note('伞已赠予' + d.names[to])
             save('转手')
           }
         },
         '',
         d.items['伞-' + selected]?.owner !== me,
       ) +
       group(
         ['伞-' + selected, '同款'].map((k) =>
           btn('看' + k, () =>
             t.note(t.recall(k, me)?.view ?? '手中没有这件信物。'),
           ),
         ),
       ) +
       btn('十年后重逢', () => {
         if (s.queue.length) return t.note('先处理约定。')
         s.ageOffset += 3650
         d.day += 3650
         t.compact()
         t.note('只推演记忆年龄。选全部往事，与旅人或老友谈起。')
       })
     : ''
 }
 ${btn('赠点心', () => t.gift(to))}${btn('试探私事', () => t.note(t.confide(to) ? '好，找个清静地方细说。' : '私事还是改天聊吧。'))}
 <hr><h2>三　约下一回</h2>
 <small>赴约条件</small>${group(['如期', '照料', '爽约'].map((a) => btn(a, () => (condition = a), a === condition ? 'active' : '')))}<br>
 ${btn('改天聚聚', () => t.note('寒暄几句，没定日子。'))}${group(
   ['约去茶摊', '用猎物设宴'].map((a, i) =>
     btn(
       a,
       () => {
         const n = d.vows.length
         t.invite(selected, to, !!i, condition)
         if (d.vows.length > n) save('立约')
       },
       '',
       !hunt || (!!i && !held),
     ),
   ),
 )}
 <br>${choice('推进到结果', () => {
   const e = s.queue.find((x) => x.label === '赴约')
   if (!e) return t.note('暂无待赴的约。')
   t.advance((e.at - s.now) / 60000)
   save('结果')
 })}${btn('再等半时辰', () => t.advance(60))}${btn('听解释', () => t.excuse(to, false))}${btn('接受道歉', () => t.excuse(to, true))}
 <hr><div id="log">${s.notes.slice(-2).join('<br>') || '静候下文。'}</div></article></section>
 <footer>${btn('记下分支', () => save('手动'))} ${group([...slots.keys()].map((k) => btn('回读 · ' + k, () => restore(k))))} <small>仅本页有效　·　R09-E5</small></footer>
 <details ${debug ? 'open' : ''}><summary>核对区 · 包含旁人隐情与实验条件</summary>
 ${btn('普通压力', () => (pressure = 1), pressure === 1 ? 'active' : '')}${btn('重压', () => (pressure = 5), pressure === 5 ? 'active' : '')}${btn(careful ? '性格 · 谨慎' : '性格 · 普通', () => (careful = !careful))}
 ${btn('模拟所选人物接触旅人', () => t.relay(selected, to, guest, pressure, careful ? 5 : 1), '', to === guest || !hunt)}
 ${btn(
   '切至万人样本（重开）',
   () => {
     const extra = new Ledger()
     year(extra, 10000, 1)
     extra.deliver()
     extra.compact()
     t = new Trial()
     Object.assign(extra.d.names, t.d.names)
     Object.assign(extra.d.edges, t.d.edges)
     t = new Trial({ ...t.s, d: extra.d })
     selected = 0
     query = ''
     recent = true
     t.s.ageOffset = 365
     t.s.queue = []
     t.note('已装入合成街坊。')
   },
   '',
   !!d.names.p0,
 )}
 <hr>切换视角 ${group([me, ...names].map((a) => btn(d.names[a]!, () => (viewer = a), a === viewer ? 'active' : '')))}
 <pre>${s.traces.join('\n')}
 所知与判断（所选事件或最近十条）　${JSON.stringify(d.books[viewer]?.filter((x) => !selected || x.id === selected).slice(-10) ?? [], null, 1)}
 单向关系　${JSON.stringify(d.edges[viewer])}
 真实事件　${JSON.stringify(d.facts[selected])}
 约定与送信　${JSON.stringify([d.vows, s.queue, s.plans, s.claims, s.disclosures])}
 信物　${JSON.stringify(d.items['伞-' + selected])}　临时旅人　${s.visitor.temporary}</pre></details>`
  const input = main.querySelector('input')!
  input.value = query
  input.addEventListener('compositionend', () =>
    input.dispatchEvent(new Event('input')),
  )
  input.oninput = (e) => {
    if ((e as InputEvent).isComposing) return
    query = input.value
    const pos = input.selectionStart
    change(0)
    draw()
    const next = main.querySelector('input')!
    next.focus({ preventScroll: true })
    next.setSelectionRange(pos, pos)
  }
  main.querySelector('details')!.ontoggle = (e) =>
    (debug = (e.target as HTMLDetailsElement).open)
  main.onclick = (e) => {
    const i = (e.target as HTMLElement).dataset.i
    if (i !== undefined) {
      const before = page,
        oldQuery = query,
        scroll = main.querySelector('#list')!.scrollTop
      buttons[+i]!()
      draw()
      if (page === before && query === oldQuery)
        main.querySelector('#list')!.scrollTop = scroll
    }
  }
}
draw()
