import { sample, until, start } from './clock-sample'
import { calendar, day, minute, limit } from './calendar'
import './clock.css'

const key = 'qixia.c1.sample.1'
export function mount() {
  if (document.querySelector('#c1')) return
  const box = document.createElement('div')
  box.id = 'c1'
  box.innerHTML = `<details open><summary>七侠镇　·　时序试验　 C1</summary>
 <div id="date"></div><strong id="hour"></strong>
 <div><select aria-label="基础流速"><option value="15">1 : 15</option><option value="10">1 : 10</option></select>
 <button data-x="0">暂停</button><button data-x=".5">半速</button><button data-x="1">正常</button><button data-x="3">三倍</button></div>
 <hr><div id="state"></div><progress max="1"></progress>
 <div><button id="practice">练武一时辰</button><label><input type="checkbox"> 附近失火</label></div>
 <div id="resolve"><button>继续</button><button>处理 15 分再续</button><button>放弃</button></div>
 <div><input type="time" value="11:00"><button id="wait">等到</button><button id="next">跨日</button><button id="jump">＋30日</button></div>
 <hr><div id="market"></div><pre></pre>
 <div><button id="reset">重置 09:00</button><button id="save">存快照</button><button id="load">读快照</button></div>
 <small>合成历 · 独立快照 · <span>门前按 E 进出</span></small></details>`
  document.body.append(box)
  const q = (id: string) => box.querySelector<HTMLElement>(id)!
  const ratio = box.querySelector('select')!,
    fire = box.querySelector('input')!
  const progress = box.querySelector('progress')!
  let clock = sample(),
    speed = 1,
    last = performance.now(),
    frame = 0,
    paint = -1
  const notice = (t: string) => (q('span').textContent = t)
  function draw() {
    const s = clock.s,
      d = calendar(s.now),
      a = s.action
    q('#date').textContent =
      '成化' +
      d.era +
      '年 ' +
      (d.leap ? '闰' : '') +
      d.month +
      '月' +
      d.date +
      '日　·　西历 ' +
      d.year
    q('#hour').textContent = d.time + '　' + d.branch + '时'
    box
      .querySelectorAll<HTMLButtonElement>('[data-x]')
      .forEach((b) => b.classList.toggle('on', Number(b.dataset.x) === speed))
    q('#state').textContent =
      (s.blocked
        ? '失火 · '
        : s.now === limit
          ? '历表已尽'
          : speed === 0
            ? '暂停 · '
            : '') +
      (a
        ? a.kind +
          ' ' +
          Math.floor((a.total - a.left) / minute) +
          ' 分，余 ' +
          Math.ceil(a.left / minute) +
          ' 分'
        : '闲行') +
      '　结算 ' +
      (s.counts.练武 ?? 0)
    progress.value = a ? 1 - a.left / a.total : 0
    fire.checked = s.flags.fire === 'on'
    fire.disabled = s.now >= start + 75 * minute
    q('#resolve').hidden = !s.blocked
    for (const id of ['practice', 'wait', 'jump', 'next'])
      (q('#' + id) as HTMLButtonElement).disabled = !!a || s.blocked
    q('#market').textContent =
      '石街 · ' + (s.flags.石街 ?? '平日') + '　／　最近记事'
    q('pre').textContent =
      s.log
        .filter((e) => !['京城'].includes(e.place))
        .slice(-4)
        .map((e) => {
          const c = calendar(e.at)
          return (
            c.month +
            '/' +
            c.date +
            ' ' +
            c.time.slice(0, 5) +
            '  ' +
            e.place +
            ' · ' +
            e.label
          )
        })
        .join('\n') || '尚无新事'
    if (s.now === limit) notice('超出历表，请重置')
  }
  function update() {
    const now = performance.now()
    if (
      !document.hidden &&
      !(
        document.querySelector('#home-lab') &&
        document.querySelector('#keys[hidden]')
      )
    )
      clock.tick(now - last, +ratio.value, speed)
    last = now
  }
  function loop() {
    update()
    if (last - paint > 80) {
      draw()
      paint = last
    }
    frame = requestAnimationFrame(loop)
  }
  const sync = () => {
    last = performance.now()
  }
  for (const event of ['visibilitychange','freeze','resume']) document.addEventListener(event, sync)
  window.addEventListener('pageshow', sync)
  const act = (selector: string, fn: () => void) =>
    (q(selector).onclick = () => {
      update()
      fn()
      draw()
    })
  const begin = (kind: string, ms: number) => {
    if (!clock.start(kind, ms)) notice('超出合成历或时刻无效')
    else {
      if (!speed) speed = 1
      notice('门前按 E 进出')
    }
  }
  for (const b of box.querySelectorAll<HTMLButtonElement>('[data-x]'))
    b.onclick = () => {
      update()
      speed = Number(b.dataset.x)
      draw()
    }
  fire.onchange = () => {
    clock.s.flags.fire = fire.checked ? 'on' : 'off'
  }
  act('#practice', () => begin('练武', 120 * minute))
  act('#wait', () =>
    begin(
      '等待',
      until(
        clock.s.now,
        box.querySelectorAll('input')[1]!.valueAsNumber / minute,
      ),
    ),
  )
  act('#next', () => clock.advance(day - (clock.s.now % day)))
  act('#jump', () => clock.advance(30 * day))
  box.querySelectorAll<HTMLButtonElement>('#resolve button').forEach(
    (b, i) =>
      (b.onclick = () => {
        sync()
        if (!clock.resolve(i === 1 ? 15 * minute : 0, i !== 2))
          notice('历表剩余时间不足，请直接继续或放弃')
        else notice('门前按 E 进出')
        draw()
      }),
  )
  act('#reset', () => {
    clock = sample()
    speed = 0
    notice('门前按 E 进出')
  })
  act('#save', () => {
    sessionStorage.setItem(
      key,
      JSON.stringify({ state: clock.s, ratio: ratio.value, speed }),
    )
    notice('已存入当前标签页')
  })
  act('#load', () => {
    try {
      const data = JSON.parse(sessionStorage.getItem(key) ?? 'null')
      if (!data) return notice('尚未保存')
      clock = sample(data.state)
      ratio.value = data.ratio
      speed = data.speed
      notice('已恢复')
    } catch {
      notice('快照不可用')
    }
  })
  draw()
  loop()
  const dispose = () => {
    cancelAnimationFrame(frame)
    box.remove()
    for (const event of ['visibilitychange','freeze','resume']) document.removeEventListener(event, sync)
    window.removeEventListener('pageshow', sync)
  }
  import.meta.hot?.dispose(dispose)
  return dispose
}
