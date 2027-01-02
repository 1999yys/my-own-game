import type Phaser from 'phaser'
import type { Area, Target, Point } from '../../src/MapLoader'
import { distance } from '../../src/MapLoader'
import type { MovementSystem } from '../../src/MovementSystem'
import { session, fresh } from '../../src/roof/State'
import { Talk } from './f4'
import { companion, ridgeLines, type Line } from './f4-lines'
import type { Memory } from './e5-ledger'
import './f4.css'

const uid = 'f4-contact'
type Choice = [string, () => void]
function buttons(el: Element, list: Choice[]) {
  for (const [text, run] of list) {
    const b = document.createElement('button')
    b.textContent = text
    b.onclick = () => {
      if (b.isConnected) run()
    }
    el.append(b)
  }
}
export function experiment() {
  let model = new Talk(),
    snapshot = '',
    before = '',
    ending = false
  session.isolate()
  function prepare() {
    const night = (session.state = fresh())
    night.first = { host: companion.id, time: 1200, date: '试演' }
    night.people = model.s.gone ? [] : [companion.id]
    night.shared = true
    night.sharedWith = companion.id
  }
  prepare()
  function street(a: Area): Area {
    const art = a.art.find((x) => x.npcId === 'scholar')!
    const stand = { x: art.x - 50, y: art.y }
    const target: Target = {
      uid,
      kind: 'inspect',
      detail: '',
      action: '',
      face: '',
      private: false,
      connection: '',
      name: '交谈',
      x: art.x - art.width / 2 - 8,
      y: art.y - art.height,
      width: art.width + 16,
      height: art.height,
      stand,
      stands: [stand, { x: art.x + 50, y: art.y }],
    }
    return { ...a, targets: [target, ...a.targets] }
  }
  function controls(
    scene: Phaser.Scene,
    roof: boolean,
    at: Point,
    reset: () => void,
  ) {
    const root = document.createElement('div')
    root.id = 'f4'
    root.innerHTML =
      '<div class="f4-tools"></div><aside hidden></aside><div class="f4-bubble"></div><section></section><div class="f4-bar"></div>'
    document.body.append(root)
    const tools = root.children[0]!,
      debug = root.querySelector('aside')!,
      bubble = root.querySelector<HTMLElement>('.f4-bubble')!,
      menu = root.querySelector('section')!,
      bar = root.lastElementChild!
    let until = 0
    function place() {
      const c = scene.cameras.main,
        ratio = scene.game.canvas.clientWidth / c.width
      const x = (c.width / 2 + (at.x - c.midPoint.x) * c.zoom) * ratio
      const y = (c.height / 2 + (at.y - c.midPoint.y) * c.zoom) * ratio
      return { x, y }
    }
    function tick() {
      if (!bubble.textContent) return
      if (scene.time.now > until) {
        bubble.textContent = ''
        return
      }
      const { x, y } = place()
      const width = bubble.offsetWidth
      bubble.style.left =
        Math.max(8, Math.min(innerWidth - width - 8, x - width / 2)) + 'px'
      bubble.style.top =
        Math.max(
          8,
          Math.min(
            innerHeight - bubble.offsetHeight - 8,
            y - bubble.offsetHeight - 10,
          ),
        ) + 'px'
    }
    function say(text: string) {
      bubble.textContent = text
      until = scene.time.now + Math.max(3600, text.length * 190)
      tick()
    }
    function hide() {
      menu.replaceChildren()
    }
    function close() {
      hide()
      bubble.textContent = ''
    }
    function show(title: string, items: Choice[]) {
      menu.replaceChildren()
      if (title) {
        const p = document.createElement('p')
        p.textContent = title
        menu.append(p)
      }
      buttons(menu, items)
    }
    function report() {
      debug.replaceChildren()
      const s = model.s
      const run = (fn: () => void) => () => {
        close()
        fn()
        report()
      }
      if (!roof) {
        buttons(
          debug,
          model.cast.map((v) => [
            v.id + ' ' + v.job,
            run(() => {
              s.who = v.id
              before = ''
              reset()
            }),
          ]),
        )
        const switches = [
          'archery',
          'bow',
          'hasPast',
          'busy',
          'private',
          'seen',
          'refuse',
        ] as const
        const labels = [
          '偏好弓箭',
          '可见弓',
          '个人往事',
          '正忙',
          '方便私谈',
          '见提兔回镇',
          '婉拒邀饭',
        ]
        buttons(
          debug,
          switches.map((k, i) => [
            labels[i] + (s[k] ? ' ✓' : ' ×'),
            run(() => {
              s[k] = !s[k]
              reset()
            }),
          ]),
        )
        buttons(debug, [
          [
            '淡忘打算',
            run(() => {
              model.forgetPlan()
              reset()
            }),
          ],
          [
            '售出野兔',
            run(() => {
              model.t.s.stock = model.t.s.stock.filter(
                (id) => model.t.d.facts[id]?.item !== '野兔',
              )
            }),
          ],
          [
            '次日',
            run(() => {
              model.t.advance(1440)
              reset()
            }),
          ],
          [
            '隔日 · 去了',
            run(() => {
              model.later(true)
              reset()
            }),
          ],
          [
            '隔日 · 没去',
            run(() => {
              model.later(false)
              reset()
            }),
          ],
          [
            '全新初态',
            run(() => {
              model = new Talk()
              prepare()
              before = ''
              reset()
            }),
          ],
        ])
      } else
        buttons(debug, [
          [
            '动作旁白 ' + (s.aside ? '开' : '关'),
            run(() => (s.aside = !s.aside)),
          ],
        ])
      buttons(debug, [
        [
          '记录快照',
          () => {
            snapshot = model.save()
            report()
          },
        ],
        [
          '读回',
          run(() => {
            if (snapshot) {
              model.load(snapshot)
              before = ''
              prepare()
              if (
                roof &&
                (!model.s.shared ||
                  model.s.who !== companion.id ||
                  model.s.result)
              ) {
                scene.scene.restart({ key: 'street' })
                return
              }
              reset()
            }
          }),
        ],
        ['关闭', () => (debug.hidden = true)],
      ])
      const info = document.createElement('pre')
      info.textContent =
        '第' +
        (model.day + 1) +
        '日 · ' +
        model.s.who +
        ' · ' +
        model.focus +
        ' · ' +
        (snapshot ? '已记录' : '未记录') +
        '\n' +
        model.last +
        '\n候选（分值或淘汰）\n' +
        model
          .journal()
          .map(
            (m) =>
              m.item +
              ' ' +
              model
                .inspect(m)
                .map((r) => r.intent + ':' + (r.reason || r.score))
                .join(' '),
          )
          .join('\n') +
        '\n交谈前 ' +
        before +
        '\n当前 ' +
        JSON.stringify(model.t.d.books[model.s.who] ?? []) +
        '\n约定 ' +
        JSON.stringify(model.t.d.vows) +
        '\n近期 ' +
        JSON.stringify(model.s.history.slice(-5))
      debug.append(info)
    }
    function toggle() {
      debug.hidden = !debug.hidden
      if (!debug.hidden) report()
    }
    buttons(tools, [['F4 核对', toggle]])
    const key = (e: KeyboardEvent) => {
      if (
        !e.repeat &&
        !e.altKey &&
        !e.ctrlKey &&
        debug.hidden &&
        /^Digit[1-9]$/.test(e.code) &&
        menu.childElementCount
      ) {
        menu.querySelectorAll('button')[Number(e.key) - 1]?.click()
        return
      }
      if (e.code === 'F4' && !e.altKey) {
        if (!e.repeat) toggle()
        e.preventDefault()
        return
      }
      if (
        e.code === 'Escape' &&
        (!debug.hidden || menu.childElementCount || bubble.textContent)
      ) {
        if (!debug.hidden) debug.hidden = true
        else close()
        e.stopImmediatePropagation()
        e.preventDefault()
      }
    }
    window.addEventListener('keydown', key, true)
    scene.events.once('shutdown', () => {
      window.removeEventListener('keydown', key, true)
      root.remove()
    })
    return {
      root,
      tools,
      menu,
      bar,
      bubble,
      show,
      say,
      hide,
      close,
      tick,
      place,
      refresh: () => {
        if (!debug.hidden) report()
      },
    }
  }
  function mount(
    scene: Phaser.Scene,
    a: Area,
    move: MovementSystem,
    change: (k: string) => void,
  ) {
    ending = false
    const npc = a.npcs.find((n) => n.uid === 'scholar')!.spawn
    let near = false
    const u = controls(scene, false, { x: npc.x, y: npc.y - 90 }, () => {
      near = false
      update()
    })
    const tag = document.createElement('span')
    tag.className = 'f4-tag'
    u.root.append(tag)
    const update = () => {
      tag.textContent = model.s.who + ' · ' + model.voice.job
    }
    update()
    function switchScene(key: string) {
      if (!ending) {
        ending = true
        u.close()
        change(key)
      }
    }
    buttons(u.tools, [
      [
        '入夜 · 上房顶',
        () => {
          model.s.who = companion.id
          model.drink()
          prepare()
          switchScene('roof')
        },
      ],
      [
        '隔日重逢',
        () => {
          model.s.who = companion.id
          if (!model.s.result) model.later(true)
          switchScene('street')
        },
      ],
    ])
    const stop: Choice = ['告辞', u.close],
      back: Choice = ['换题', start]
    function respond(m: Memory, you: string, l: Line) {
      u.say(l.text)
      const choices: Choice[] = []
      const next = l.follow
      if (next)
        choices.push([
          next[0],
          () => respond(m, next[0], model.say(next[1], m.id)),
        ])
      if (l.code === 'B54')
        choices.push([
          '没记混，就那一趟。',
          () => {
            u.say('记下了。')
            u.show('', [back, stop])
          },
        ])
      if (l.code === 'B05')
        choices.push([
          '不说细处',
          () => {
            u.say('嗯。')
            u.hide()
          },
        ])
      if (l.code === 'S02')
        choices.push([
          '有些累',
          () => {
            u.say('那就先歇歇吧。')
            u.show('', [back, stop])
          },
        ])
      u.show('你　' + you, [...choices, back, stop])
      u.refresh()
    }
    function options(m: Memory): Choice[] {
      return model
        .inspect(m)
        .filter((x) => !x.reason)
        .map((x) => [
          x.intent,
          () => {
            before = JSON.stringify(model.t.d.books[model.s.who] ?? [])
            const r = model.street(m, x.intent)
            respond(m, r.you, r.answer)
          },
        ])
    }
    function book() {
      u.show('江湖见闻录 · 选一件旧事', [
        ...model
          .journal()
          .map(
            (m): Choice => [
              m.place + ' · ' + m.item,
              () =>
                u.show(m.place + ' · ' + m.item, [...options(m), back, stop]),
            ],
          ),
        back,
        stop,
      ])
    }
    function start() {
      u.close()
      if (model.s.busy) {
        u.say('眼下走不开，回头聊。')
        return
      }
      const items: Choice[] = model
        .recommend()
        .map(({ m, intent }) => [
          intent + ' · ' + m.item,
          options(m).find(([label]) => label === intent)![1],
        ])
      if (model.mayAnswer()) {
        const went = model.t.d.facts[model.s.result]?.item === '去了'
        const text = went
          ? '去了。走了大半天，回来脚底磨了个泡。'
          : '没去，家里来了人，一坐就是一天。'
        items.unshift([
          text,
          () => {
            before = JSON.stringify(model.t.d.books[model.s.who] ?? [])
            u.say(model.answer())
            u.show('你　' + text, [back, stop])
            u.refresh()
          },
        ])
        if (!model.s.declined)
          items.unshift([
            '那天的事，我不大想说。',
            () => {
              u.say(model.answer(true))
              u.hide()
            },
          ])
      }
      u.show('和 ' + model.s.who + ' 说几句', [
        ...items,
        ['见闻录', book],
        stop,
      ])
    }
    return {
      close: u.close,
      use(target?: Target) {
        if (target?.uid !== uid || ending) return false
        move.cancel()
        start()
        return true
      },
      tick(target?: Target) {
        const p = u.place()
        tag.style.left = p.x + 'px'
        tag.style.top = p.y - 7 + 'px'
        const dist = distance(npc, move.position)
        if (dist > 150) {
          near = false
          u.close()
        } else if (!near && dist < 108 && !u.menu.childElementCount) {
          near = true
          const line = model.encounter()
          if (line) u.say(line)
          else if (!model.s.busy) u.say('来啦？')
        }
        tag.hidden = !!u.bubble.textContent
        u.tick()
        return target?.uid === uid ? '交谈 · ' + model.s.who : undefined
      },
    }
  }
  function roof(scene: Phaser.Scene, leave: () => void, back: () => void) {
    ending = false
    model.s.who = companion.id
    model.drink()
    prepare()
    const ridge = scene.registry
      .get('areas')
      .get('roof')
      .entries.get('spawn') as Point
    const u = controls(
      scene,
      true,
      { x: ridge.x + 86, y: ridge.y - 186 },
      () => {
        menuBar()
      },
    )
    const quiet: Choice = [
      '静坐',
      () => {
        if (model.s.song) model.s.songEnded = true
        u.close()
      },
    ]
    function menuBar() {
      const slider = u.bar.querySelector('input')
      u.bar.replaceChildren()
      if (!model.s.gone) buttons(u.bar, [['说几句', open]])
      buttons(u.bar, [
        ['返回二楼', leave],
        [
          '回到街口',
          () => {
            if (!ending) {
              ending = true
              back()
            }
          },
        ],
      ])
      if (slider) u.bar.append(slider)
    }
    function speak(k: keyof typeof ridgeLines) {
      const [you, line] = ridgeLines[k]
      if (k === 'song') model.s.song = true
      if (k === 'sing' || k === 'bowl') model.s.songEnded = true
      if (k === 'plan') {
        before = JSON.stringify(model.t.d.books[model.s.who] ?? [])
        model.intend()
      }
      u.say(line)
      open(you)
      u.refresh()
    }
    function open(you = '') {
      if (ending || model.s.gone) return
      const choices: Choice[] = []
      const s = model.s
      if (!s.song && model.has('唱曲'))
        choices.push([ridgeLines.song[0], () => speak('song')])
      if (s.song && !s.songEnded)
        for (const k of ['sing', 'bowl'] as const)
          choices.push([ridgeLines[k][0], () => speak(k)])
      if (!s.plan) choices.push([ridgeLines.plan[0], () => speak('plan')])
      if (!s.song || s.songEnded)
        choices.push([
          '还坐么？',
          () => {
            u.say('我腿坐麻了。等我缓缓……你还坐么？')
            u.show('', [
              [
                '再坐会儿。',
                () => {
                  u.say(ridgeLines.leave[1])
                  u.hide()
                  model.s.gone = true
                  menuBar()
                  scene.time.delayedCall(2400, () => {
                    if (model.s.gone) session.state.people = []
                  })
                },
              ],
              quiet,
            ])
          },
        ])
      u.show(you && s.aside ? '对方把豆子拢到纸包一角。' : '', [
        ...choices,
        quiet,
      ])
    }
    menuBar()
    const key = (e: KeyboardEvent) => {
      if (e.code === 'KeyE' && !e.repeat) open()
    }
    window.addEventListener('keydown', key)
    scene.events.once('shutdown', () =>
      window.removeEventListener('keydown', key),
    )
    return {
      bar: u.bar,
      tick: u.tick,
      end: () => {
        ending = true
        u.close()
        u.root.hidden = true
      },
    }
  }
  return { mount, street, roof }
}
