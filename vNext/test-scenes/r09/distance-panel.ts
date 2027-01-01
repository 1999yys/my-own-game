import { District, newYear, type Mail } from './distance'
import { calendar, day, minute } from './calendar'
import './distance.css'
function date(ms: number) {
  const d = calendar(ms)
  return (
    '成化' +
    d.era +
    '年 ' +
    (d.leap ? '闰' : '') +
    d.month +
    '月' +
    d.date +
    '日 ' +
    d.time.slice(0, 5)
  )
}
export function mount() {
  if (document.querySelector('#c5')) return
  const box = document.createElement('details')
  box.open = true
  box.id = 'c5'
  box.innerHTML = `<summary>故人行迹　·　C5</summary>
 <div><select aria-label="人口"><option>100</option><option>1000</option><option>10000</option></select> 人　
 <select aria-label="信件"><option>及时</option><option>迟到</option><option>失联</option></select>
 <label><input type="checkbox"> 密集到期</label> <button>重置</button></div>
 <div><button>同镇走远</button><button>离开去邻镇</button><button>返回石街</button><button>下一事件</button></div>
 <div><button>＋一天</button><button>＋30天</button><button>到次年正月</button><button>存快照</button><button>读快照</button></div>
 <section></section><small>两地均为逻辑位置 · 合成历 · 更改选项从头开始</small><div class="cost"></div>`
  document.body.append(box)
  const [size, mail] = box.querySelectorAll('select')
  const dense = box.querySelector('input')!
  const body = box.querySelector('section')!,
    footer = box.querySelector<HTMLElement>('.cost')!
  let w = new District(),
    saved = ''
  const draw = () => {
    const d = w.data
    const list = (rows: typeof d.facts) =>
      rows
        .map((x) => '<p>' + date(x.at).slice(5) + '<br>' + x.text + '</p>')
        .join('') || '<p>暂无记录</p>'
    const rows = ['he', 'ning', 'zhou']
      .map((id) => {
        const p = w.ids.get(id)!
        const mins = (w.now % day) / minute
        const work = p.work && mins >= p.shift && mins < p.shift + p.work
        const action =
          p.location === '途中'
            ? '赶路'
            : w.tier(p) === '异地休眠'
              ? '上次结算 ' + date(p.through).slice(5)
              : work
                ? '工作 ' + Math.floor(w.progress(p)) + '/' + p.work + ' 分'
                : p.work
                  ? p.job
                  : '客居'
        return (
          '<div><b>' +
          p.name +
          '</b>　' +
          p.location +
          ' · ' +
          w.tier(p) +
          '　' +
          action +
          '<br><small>' +
          p.site +
          ' / ' +
          p.job +
          '　已结 ' +
          p.paid +
          ' 次 · ' +
          p.earned +
          ' 文　' +
          (p.promises.join('、') || p.memories.at(-1) || '') +
          '</small></div>'
        )
      })
      .join('')
    const h = w.homes.get('陈家')!
    body.innerHTML =
      '<h3>' +
      date(w.now) +
      '　' +
      d.region +
      '</h3>' +
      rows +
      '<p>陈家已结 ' +
      h.money +
      ' 文 · 余粮 ' +
      h.food +
      '　到期 ' +
      w.stats.due +
      ' · 唤醒 ' +
      w.stats.woken.size +
      '</p>' +
      '<article><div><b>世界事实 · 调试</b>' +
      list(d.facts) +
      '</div><div><b>玩家所知 · 获知时间</b>' +
      list(d.known) +
      '</div></article>'
  }
  function run(i: number) {
    const t = performance.now()
    let msg = ''
    const before = w.stats.settled
    if (i === 0)
      w = new District(
        Number(size!.value),
        mail!.value as Mail,
        dense.checked ? 0.8 : 0.04,
      )
    if (i === 1) w.relocate(w.data.region, false)
    if (i === 2) w.relocate('邻镇')
    if (i === 3) w.relocate('石街')
    if (i === 4) {
      const next = w.clock.queue[w.clock.s.cursor]
      if (next) w.advance(next.at)
      else msg = '无后续重要事件'
    }
    if (i === 5 || i === 6 || i === 7) {
      const to = i === 7 ? newYear : w.now + (i === 5 ? day : 30 * day)
      if (to <= w.now || to > w.clock.end) msg = '目标已过或超出合成历'
      else w.advance(to)
    }
    if (i === 8) {
      saved = w.save()
      msg = '本页内存已保存'
    }
    if (i === 9) {
      if (!saved) msg = '尚无快照'
      else {
        w = District.load(saved)
        size!.value = String(w.ids.size)
        mail!.value = w.data.mail
        dense.checked = w.data.density === 0.8
        msg = '已恢复 · 统计重新计数'
      }
    }
    const elapsed = performance.now() - t
    footer.dataset.ms = String(elapsed)
    footer.textContent =
      msg +
      '　逻辑 ' +
      elapsed.toFixed(2) +
      ' ms' +
      (i === 3 ? ' · 补算 ' + (w.stats.settled - before) + ' 人次' : '')
    draw()
  }
  box.querySelectorAll('button').forEach((b, i) => (b.onclick = () => run(i)))
  box.onchange = () => run(0)
  draw()
  const dispose = () => box.remove()
  import.meta.hot?.dispose(dispose)
  return dispose
}
