import { defaults, stamp, Village } from './residents'
import { calendar } from './calendar'
import './residents.css'

export function mount() {
  if (document.querySelector('#c234')) return
  const el = document.createElement('details')
  el.id = 'c234'
  el.open = true
  el.innerHTML = `<summary>邻里一日　·　<time></time></summary>
 <nav><button>播放</button><button>下一事件</button><button>快进一天</button><button>重置</button><button>存档</button><button>读档</button></nav><button id='meet-at'>到约定时刻</button>　<small>陈禾的愿望与传信条件可调</small>
 <form>
 <label><input name="ill" type="checkbox">家人生病</label>
 <select name="post" aria-label="传信"><option>及时</option><option>不通</option><option>迟到</option></select>
 <label><input name="early" type="checkbox">提前上工</label>
 <select name="goal" aria-label="陈禾愿望"><option>读书</option><option>练拳</option></select>
 <br>照料意愿 <select name="care" aria-label="照料意愿"><option>140</option><option>80</option><option>40</option></select>
 <br><label><input name="food" type="checkbox">陈家仅一份饭</label>
 <label><input name="alert" type="checkbox">木坊险情</label>
 <label><input name="close" type="checkbox">木坊停工</label>
 </form>
 <small>改条件重开 · 30分/秒 · 模拟地点 · <span>隔离快照</span></small>
 <div id="life-body"></div>
 <details><summary>决策依据与记事 · 调试</summary><div id="life-log"></div></details>`
  document.body.append(el)
  const q = (s: string) => el.querySelector<HTMLElement>(s)!
  const form = el.querySelector('form')!,
    buttons = el.querySelectorAll<HTMLButtonElement>('nav button')
  const key = 'qixia.c234.v1'
  let v = new Village(),
    running = false,
    last = performance.now(),
    frame = 0
  const info = (txt: string) => (q('span').textContent = txt)
  function draw() {
    const actors = v.residents
    const { stores, meeting: m, history, decisions } = v.s,
      d = calendar(v.clock.s.now)
    if (v.now >= 1800) running = false
    buttons[0]!.textContent = running ? '暂停' : '播放'
    q('time').textContent =
      d.month +
      '月' +
      d.date +
      '日　' +
      d.time.slice(0, 5) +
      ' ' +
      d.branch +
      '时'
    ;(q('#meet-at') as HTMLButtonElement).disabled = v.now >= m.at
    const elapsed = v.now - v.s.last
    q('#life-body').innerHTML =
      `<header>陈家余粮 ${stores.陈家} 份　周家 ${stores.周家} 份　·　决策 ${decisions} 次</header>` +
      actors
        .map(
          (
            a,
          ) => `<article><img alt="" src="/artifacts/r09-b5-4/frames/${a.face}-front.png"><div><b>${a.name}</b>　${a.job}　${a.sick ? '生病' : a.task?.kind === '照料' ? '牵挂家人' : a.hunger > 65 ? '焦躁' : '平和'}<br>
 ${a.task ? a.task.place + ' · ' + a.task.kind + '　余 ' + Math.ceil(a.task.left - elapsed) + ' 分' : '次日清晨'}${a.paused ? ' / 余工 ' + a.paused.left : ''}
 <br><small>饥饿 ${Math.floor(a.hunger)}　精力 ${Math.floor(a.energy)}　完工 ${a.paid} 次</small></div></article>`,
        )
        .join('') +
      `<header>玩家所见 · 茶摊</header>${
        history
          .filter((e) => e.public)
          .map((e) => stamp(e.at) + ' ' + e.text)
          .join('<br>') || '暂无可见动静'
      }
 <header>约定实况 · 调试</header>16:00 至 16:20　${m.reply} · ${m.fact}<br>真实缘由　${m.reason || '—'}<br>发信 ${m.sent ? stamp(m.sent) : '—'}　送达 ${m.received ? stamp(m.received) : '—'}<br>周平所知　${m.known || (m.fact === '缺席' ? '未到，原因不明' : m.fact === '到场' ? '如约见面' : '—')}`
    q('#life-log').innerHTML =
      actors
        .map(
          (a) =>
            `<p>${a.name} · ${a.reason}　重评 ${v.now >= 1800 ? '结束' : stamp(a.next)}<br><small>${a.alternatives.join(' / ')}</small></p>`,
        )
        .join('') +
      history
        .slice()
        .reverse()
        .map((e) => stamp(e.at) + ' ' + e.text)
        .join('<br>')
  }
  function reset() {
    const data = new FormData(form)
    v = new Village({
      ...defaults,
      care: Number(data.get('care')),
      food: data.has('food') ? 1 : 8,
      ill: data.has('ill'),
      post: String(data.get('post')),
      goal: String(data.get('goal')),
      early: data.has('early'),
      alert: data.has('alert'),
      close: data.has('close'),
    })
    running = false
    info('独立样本')
    draw()
  }
  q('#meet-at').onclick = () => {
    running = false
    v.advance(Math.max(0, v.s.meeting.at - v.now))
    draw()
  }
  form.onchange = reset
  buttons.forEach(
    (b, i) =>
      (b.onclick = () => {
        last = performance.now()
        running = i === 0 && !running
        if (i === 1) v.advance(v.next - v.now)
        if (i === 2) v.advance(1440)
        if (i === 3) reset()
        if (i === 4) {
          sessionStorage.setItem(key, JSON.stringify(v.s))
          info('已存当前标签页')
        }
        if (i === 5) {
          const raw = sessionStorage.getItem(key)
          if (!raw) return info('暂无快照')
          v = new Village(defaults, JSON.parse(raw))
          for (const [k, value] of Object.entries(v.s.config)) {
            const field = form.elements.namedItem(k) as HTMLInputElement
            if (field.type === 'checkbox')
              field.checked = k === 'food' ? value === 1 : !!value
            else field.value = String(value)
          }
          info('快照已恢复')
        }
        draw()
      }),
  )
  function loop() {
    const now = performance.now()
    if (running && !document.hidden && now - last >= 150) {
      v.advance((now - last) * 0.03)
      last = now
      draw()
    }
    frame = requestAnimationFrame(loop)
  }
  const sync = () => {
    last = performance.now()
  }
  document.addEventListener('visibilitychange', sync)
  draw()
  loop()
  const dispose = () => {
    cancelAnimationFrame(frame)
    document.removeEventListener('visibilitychange', sync)
    el.remove()
  }
  import.meta.hot?.dispose(dispose)
  return dispose
}
