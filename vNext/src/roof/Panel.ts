import type Phaser from 'phaser'
import { advance, ask, fresh, guests, invite, reason, session, share, type Night } from './State'
import { choices, pool, talk } from './Topics'
import './night.css'

type Action = [string, () => void]
export function panel(scene: Phaser.Scene, area: string, leave: (together: boolean) => void) {
  const roof = area === 'roof',
    kitchen = area === 'kitchen'
  const root = document.createElement('div')
  root.id = 'night'
  document.body.append(root)
  root.innerHTML =
    '<div class="night-bar"></div><div class="night-card"></div><details><summary>房顶试演</summary><div></div><small></small></details>'
  const bar = root.firstElementChild!,
    card = bar.nextElementSibling!,
    details = root.querySelector('details')!
  let at = false,
    debug = false,
    ending = false
  const buttons = (el: Element, items: Action[]) => {
    el.replaceChildren()
    for (const [name, fn] of items) {
      const b = document.createElement('button')
      b.textContent = name
      b.onclick = () => {
        if (!b.isConnected || ending) return
        fn()
        session.save()
        refresh()
      }
      el.append(b)
    }
  }
  const hide = () => {
    card.classList.remove('speaker')
    card.replaceChildren()
  }
  function show(line: string, ...items: Action[]) {
    card.classList.toggle('speaker', line.includes('阿禾') || line.includes('揉面'))
    buttons(card, items)
    const p = document.createElement('p')
    p.textContent = line
    card.prepend(p)
  }
  const notice = (line: string) => show(line, ['知道了', hide])
  function meet() {
    const s = session.state
    if (s.minute >= 1740 || s.minute < 1140)
      return show('天色已亮。', [
        '等到次日晚间',
        () => {
          Object.assign(s, {
            minute: 1200,
            people: [],
            arrival: false,
            said: 0,
            contact: false,
            offer: '无',
            invited: false,
            seed: Math.random(),
            askedAt: -1,
            history: Object.fromEntries(
              Object.entries(s.history).filter(([id]) => ['letter', 'lesson'].includes(id)),
            ),
          })
          hide()
        },
      ])
    if (s.offer === '待答')
      show(
        '阿禾轻声问：“等会儿一起上去看月亮吗？”',
        [
          '好啊',
          () => {
            s.offer = '接受'
            notice('阿禾在木门那边等你。')
          },
        ],
        [
          '晚些吧',
          () => {
            s.offer = '推迟'
            s.expires = s.minute + 20
            hide()
          },
        ],
        [
          '不了',
          () => {
            s.offer = '拒绝'
            hide()
          },
        ],
        ['收起', hide],
      )
    else if (s.offer === '接受')
      show(
        '已约好，去木门边吧。',
        [
          '取消约定',
          () => {
            s.offer = '取消'
            hide()
          },
        ],
        ['收起', hide],
      )
    else if (['忙碌', '推迟', '拒绝'].includes(s.offer) || !s.first)
      show(
        s.offer === '拒绝'
          ? '今晚先各自歇息吧。'
          : s.offer === '忙碌'
            ? '阿禾还在收拾厨房，说稍后再来。'
            : '再等一会儿，兴许有人来。',
        [
          '等一会儿',
          () => {
            advance(s, 20)
            if (s.offer === '拒绝') {
              s.offer = '取消'
              hide()
              return
            }
            if (['无', '过期', '取消'].includes(s.offer)) invite(s, '阿禾')
            meet()
          },
        ],
        ['收起', hide],
      )
    else
      show(
        '想约谁去房顶坐坐？',
        [
          '邀请阿禾',
          () => {
            invite(s, '我')
            meet()
          },
        ],
        ['收起', hide],
      )
  }
  function visit() {
    const s = session.state
    if (s.people.length || s.arrival || s.bond < 1 || s.mood !== '欢迎') return
    s.arrival = true
    show(
      '门后探出一个脑袋。“能坐这儿吗？”',
      [
        '一起坐',
        () => {
          s.people = ['阿禾']
          hide()
        },
      ],
      ['想独处', hide],
    )
  }
  function chat() {
    const s = session.state
    show(
      '和' + s.people[0] + '聊聊',
      ...choices(s).map(
        (t) => [t.title, () => show(talk(s, t.id), ['接着聊', chat], ['静静坐着', hide])] as Action,
      ),
      ['收起', hide],
    )
  }
  function menu() {
    const s = session.state
    const a: Action[] = []
    if (!s.people.length && ['待答', '推迟', '忙碌', '接受'].includes(s.offer))
      a.push([
        '等候赴约',
        () => {
          if (s.offer !== '接受' && s.offer !== '待答') advance(s, 20)
          if (s.offer === '待答') s.offer = '接受'
          if (s.offer === '接受' && s.bond > 0 && s.mood === '欢迎') {
            s.offer = '赴约'
            s.invited = true
            s.people = ['阿禾']
            hide()
          } else notice('今晚没等到人。')
        },
      ])
    if (s.people.length) {
      a.push(['聊聊', chat])
      if (s.cakes)
        a.push(['分块桂花饼', () => notice(share(s) ? '掰开一块饼，一人一半。' : '对方笑着摆摆手。')])
      a.push(['一道下楼', () => leave(true)])
    }
    a.push(
      [
        '等一会儿',
        () => {
          advance(s, 20)
          s.said = 0
          hide()
          if (!s.people.length && !s.arrival && s.seed < 0.5) visit()
        },
      ],
      [
        '等到夜深',
        () => {
          advance(s, Math.max(20, 1500 - s.minute))
          s.said = 0
          hide()
        },
      ],
      ['静看夜空', hide],
    )
    show(s.minute >= 1440 ? '更深了，街上渐渐没了声息。' : '晚风徐来', ...a)
  }
  function settings() {
    const actions: Action[] = []
    function add(name: string, fn: (s: Night) => void) {
      actions.push([
        name,
        () => {
          session.isolate()
          hide()
          fn(session.state)
        },
      ])
    }
    for (const [n, v] of Object.entries({ 白天: 800, 夜晚: 1200, 深夜: 1540, 将晓: 1735, 天亮: 1740 }))
      add(n, (s) => (s.minute = v))
    for (const w of ['晴', '多云', '阴', '下雨', '下雪', '雷暴']) add(w, (s) => (s.weather = w))
    for (let i = 0; i <= 3; i++)
      add('来客' + i, (s) => {
        s.people = guests.slice(0, i)
        s.mood = '欢迎'
      })
    for (const w of ['欢迎', '独处', '私谈'])
      add(w, (s) => {
        s.mood = w
        s.people = guests.slice(0, w === '私谈' ? 2 : 1)
      })
    add('疏远', (s) => (s.bond = 0))
    add('亲近', (s) => (s.bond = 3))
    add('拒食切换', (s) => (s.acceptFood = !s.acceptFood))
    add('私语试种', (s) => {
      for (let i = 1; i < 10000; i++) {
        const copy = { ...s, seed: i / 10000 }
        if (choices(copy).some((t) => t.id === 'letter')) {
          s.seed = copy.seed
          break
        }
      }
    })
    if (roof) {
      add('有人来', (s) => {
        s.arrival = false
        visit()
      })
    } else {
      add('未登顶', (s) => {
        s.first = null
        s.offer = '无'
        s.contact = false
        s.invited = false
      })
      add('已登顶', (s) => (s.first = { host: '阿禾', time: 1200, date: '试演' }))
      add('发来邀请', (s) => {
        invite(s, '阿禾')
        meet()
      })
      for (const r of ['接受', '拒绝', '忙碌', '推迟'])
        add('回应' + r, (s) => {
          s.reply = r
          s.offer = '无'
        })
      add('重置试演', () => (session.state = fresh()))
      actions.push([
        '恢复普通',
        () => {
          session.restore()
          hide()
        },
      ])
    }
    buttons(details.querySelector('div')!, actions)
  }
  function refresh() {
    const s = session.state
    if (!roof)
      buttons(
        bar,
        !at
          ? []
          : kitchen
            ? s.people.includes('阿禾')
              ? []
              : [[s.promise && !s.promise.done ? '找阿禾学揉面' : '向阿禾请教', () => notice(ask(s))]]
            : s.minute >= 1740 || s.contact || s.first || s.offer === '待答'
              ? [['约见', meet]]
              : [],
      )
    if (debug)
      details.querySelector('small')!.textContent = [
        session.sandbox ? '隔离' : '普通',
        s.minute,
        s.weather,
        reason(s) || '可登顶',
        s.first?.host,
        s.first?.time,
        s.offer,
        s.reply,
        s.acceptFood ? '收点心' : '拒食',
        s.people.join('、'),
        s.bond,
        s.promise?.status,
        ...pool(s).map(
          (t) =>
            t.title +
            (t.eligible ? ' ×' + t.weight : ' 不可选') +
            (s.history[t.id] !== undefined
              ? t.once
                ? '·已完成'
                : '·冷却' + Math.max(0, 30 - s.minute + s.history[t.id]!) + '分'
              : ''),
        ),
      ].join(' · ')
  }
  function gate() {
    const s = session.state
    if (!reason(s)) {
      hide()
      return true
    }
    notice(reason(s))
    if (s.minute >= 1140 && s.minute < 1740 && !s.first && !s.contact && s.offer === '无') {
      s.contact = true
      scene.time.delayedCall(1700, () => {
        if (s === session.state && at && s.offer === '无') {
          invite(s, '阿禾')
          meet()
          refresh()
          session.save()
        }
      })
    }
    session.save()
    refresh()
    return false
  }
  if (roof && session.state.seed < 0.32 && !session.state.people.length && !session.state.arrival) {
    const pending = session.state
    scene.time.delayedCall(23500, () => {
      if (pending === session.state && !ending && !card.childElementCount) {
        visit()
        session.save()
      }
    })
  }
  if (roof)
    buttons(bar, [
      ['返回二楼', () => leave(false)],
      ['坐一会儿', menu],
    ])
  details.hidden = true
  if (import.meta.env.DEV) settings()
  function tick(near: boolean) {
    const d = !!(import.meta.env.DEV && scene.registry.get('debug'))
    if (d !== debug || near !== at) {
      debug = d
      at = near
      details.hidden = !debug
      if (!at && !roof) hide()
      refresh()
    }
  }
  scene.events.once('shutdown', () => root.remove())
  return {
    gate,
    tick,
    bar,
    end: (msg: string) => {
      ending = true
      details.hidden = true
      bar.replaceChildren()
      if (msg) show(msg)
      else hide()
    },
  }
}
