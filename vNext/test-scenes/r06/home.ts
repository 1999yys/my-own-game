import type Phaser from 'phaser'
import { type Area, type Point, distance, contains } from '../../src/MapLoader'
import type { MovementSystem } from '../../src/MovementSystem'
import {
  build,
  goods,
  keys as goodsIds,
  type Good,
  initial,
  ids,
  names,
  position,
  storage,
  drop,
  table,
  type Id,
  type Layout,
} from './model'

const message = (e: unknown) =>
  String(e).includes('站位') ? '请留出家具前的站位' : String(e).replace(/^Error: /, '')
export function home(scene: Phaser.Scene, base: Area) {
  let saved = initial(base)
  try {
    const data = JSON.parse(localStorage.getItem(storage) ?? 'null')
    if (data) {
      if (!data.sew) {
        for (const [x, y] of [
          [477, 714],
          [1100, 705],
          [650, 530],
          [870, 490],
          [380, 660],
        ] as const) {
          data.sew = { on: 'floor', x, y }
          try {
            build(base, data)
            break
          } catch {
            continue
          }
        }
      }
      build(base, data)
      saved = data
    }
  } catch {
    console.warn('住宅测试记录无效，使用初始布局')
  }
  const { area, placed } = build(base, saved)
  const feet = scene.registry.get(storage) as Point | undefined
  if (feet) {
    scene.registry.remove(storage)
    area.entries.set('resume', feet)
  }
  function mount(
    nav: MovementSystem,
    pages: Map<string, string>,
    interaction: import('../../src/InteractionSystem').InteractionSystem,
  ) {
    const player = nav.position
    const panel = document.createElement('section')
    panel.id = 'home-lab'
    panel.style.cssText =
      'position:fixed;top:15px;left:50%;transform:translateX(-50%);background:#142e2ef5;border:1px solid #c6a474;border-radius:9px;padding:9px 15px;text-align:center;z-index:4;max-width:80vw;box-shadow:0 4px 16px #0005;font-size:14px'
    document.body.append(panel)
    const info = document.createElement('div')
    info.style.cssText = 'color:#ffe2ab;margin-top:6px;line-height:1.5'
    const button = (label: string, fn: () => void) => {
      const b = document.createElement('button')
      b.textContent = label
      b.style.cssText =
        'background:#385750;border:1px solid #be9e67;border-radius:5px;padding:5px 12px;margin:2px;color:#fff3d8'
      b.onclick = () => {
        b.blur()
        fn()
      }
      panel.append(b)
    }
    const canvas = scene.game.canvas
    const abort = new AbortController(),
      options = { signal: abort.signal }
    let holding: Good | undefined,
      intent: Good | 'furniture' | undefined,
      destination: Point | undefined,
      placing = false,
      draft: Layout | undefined,
      selected: Id | undefined,
      drag: Point | undefined
    let cursor = { x: 0, y: 0 },
      shift = false,
      offset = { x: 0, y: 0 },
      valid = false
    const sprites = scene.children.list.filter((o) =>
      [...goodsIds, 'table', 'stool', 'table-shade', 'stool-shade'].includes(o.name),
    ) as Phaser.GameObjects.Image[]
    const previews = new Map<string, Phaser.GameObjects.Image>()
    function draw(key: string, frame: string, p: Point, depth: number, alpha = 1, bad = false) {
      let s = previews.get(key)
      if (!s) {
        const a = area.art.find((o) => o.frame === frame)!
        s = scene.add.image(0, 0, pages.get(frame)!, frame).setOrigin(0.5, 1)
        s.setScale(a.width / s.width)
        previews.set(key, s)
      }
      s.setVisible(true)
        .setPosition(p.x, p.y)
        .setDepth(depth)
        .setAlpha(alpha)
        .setTint(bad ? 0xff6860 : 0xffffff)
    }
    function paint(state?: Layout, bad = false) {
      for (const s of previews.values()) s.setVisible(false)
      for (const s of sprites) s.setVisible(!draft && !(holding && s.name === holding))
      if (!state) return
      if (draft)
        for (const id of ids) {
          const p = state.items[id]
          if (!p) continue
          const f = table(id) ? 'table' : 'stool'
          draw(id + '-shade', f + '-shade', { x: p.x, y: p.y + 44 }, 10)
          draw(
            id,
            f,
            p,
            p.y - (table(id) ? 16 : 10),
            selected === id ? 0.72 : 1,
            bad && selected === id,
          )
        }
      for (const key of goodsIds) {
        if (!draft && key !== holding) continue
        const pos = position(state, key),
          t = state[key]
        draw(
          key,
          key,
          pos,
          holding ? 1800 : t.on === 'floor' ? pos.y : state.items[t.on]!.y - 15,
          holding ? 0.76 : 1,
          bad && !!holding,
        )
      }
    }
    function save(s: Layout, reset = false) {
      try {
        build(base, s, reset ? base.spawn : player)
        if (reset) localStorage.removeItem(storage)
        else {
          localStorage.setItem(storage, JSON.stringify(s))
          scene.registry.set(storage, { ...player })
        }
        scene.scene.restart({ key: base.key, entry: reset ? 'spawn' : 'resume' })
      } catch (e) {
        info.textContent = message(e)
      }
    }
    function cancel() {
      interrupt()
      if (placing) {
        placing = false
        ui()
        paint()
        return
      }
      holding = undefined
      draft = undefined
      selected = undefined
      drag = undefined
      nav.cancel()
      ui()
      paint()
    }
    function ui() {
      document.getElementById('keys')!.hidden = !!draft
      panel.replaceChildren()
      if (draft) {
        for (const id of ids)
          button((draft.items[id] ? '收起 ' : '取出 ') + names[id], () => {
            if (!draft) return
            const load = goodsIds.find((k) => draft?.[k].on === id)
            if (load) {
              info.textContent = '请先移走桌上的' + goods[load].name
              return
            }
            selected = undefined
            drag = undefined
            if (!draft.items[id]) {
              selected = id
              offset = { x: 0, y: 0 }
              info.textContent = '移动鼠标，点击放回'
              return
            }
            draft.items[id] = null
            paint(draft)
            ui()
          })
        button('确认', () => {
          if (draft && !selected) save(draft)
          else info.textContent = '请先放好家具'
        })
        button('取消', cancel)
        info.textContent = '拖动桌凳 · Shift 自由摆放 · 右键或 Esc 撤销本次布置'
      } else if (holding) {
        button(placing ? '返回手持' : '放回原处', cancel)
        info.textContent =
          '手持' + goods[holding].name + ' · 点地走动 · 点桌靠近 · E 或下方按钮放置'
      } else {
        button('布置住宅', () => {
          nav.cancel()
          interrupt()
          draft = structuredClone(saved)
          ui()
          paint(draft)
        })
        button('重置', () => {
          if (confirm('恢复本间测试住宅的初始摆放？')) save(initial(base), true)
        })
        info.textContent = '点击茶盘或针线篮走近 · E 或下方按钮拿起 · 点击桌腿查看'
      }
      panel.append(info)
    }
    function interrupt() {
      if(destination && holding && !placing)ui()
      destination = undefined
      intent = undefined
      interaction.release()
    }
    function nearby() {
      if (intent === 'furniture') return
      const candidates = intent ? [intent] : goodsIds
      return candidates
        .filter((k) => {
          const p = placed.get(k)!.stand
          return distance(player, p) < 50 && nav.clear(player, p)
        })
        .sort(
          (a, b) => distance(player, placed.get(a)!.stand) - distance(player, placed.get(b)!.stand),
        )[0]
    }
    function begin() {
      nav.cancel()
      interrupt()
      placing = true
      ui()
      preview()
    }
    function use() {
      if (draft || placing) return true
      if (holding) {
        begin()
        return true
      }
      const key = nearby()
      if (key) {
        nav.cancel()
        interrupt()
        holding = key
        ui()
        paint()
        return true
      }
      if (intent === 'furniture' && interaction.nearby()) intent = undefined
      return false
    }
    let lastX = 0,
      lastY = 0
    function preview(commit = false) {
      valid = false
      if (holding && placing) {
        lastX = player.x
        lastY = player.y
        let next = structuredClone(saved)
        next[holding] = { on: 'floor', x: cursor.x, y: cursor.y + 16 }
        try {
          next = drop(saved, cursor, player, shift, holding)
          build(base, next, player)
          paint(next)
          valid = true
          const on=next[holding].on
          info.textContent =
            goods[holding].name +
            ' · 左键放到' +
            (on === 'floor' ? '地面' : names[on]) +
            (shift ? ' · 自由' : ' · Shift 暂停吸附')
          if (commit) save(next)
        } catch (e) {
          paint(next, true)
          info.textContent = goods[holding].name + ' · ' + message(e) + ' · 右键返回手持'
        }
      } else if (draft && selected) {
        const id = selected,
          next = structuredClone(draft)
        const p = { x: cursor.x + offset.x, y: cursor.y + offset.y }
        if (!shift) {
          const others = ids.filter((k) => k !== id).flatMap((k) => draft!.items[k] ?? [])
          for (const axis of ['x', 'y'] as const)
            p[axis] = others.find((b) => Math.abs(p[axis] - b[axis]) < 8)?.[axis] ?? p[axis]
        }
        next.items[id] = p
        try {
          build(base, next, player)
          valid = true
          info.textContent = names[id] + (shift ? ' · 自由摆放' : ' · 松开放置 · Shift 暂停对齐')
        } catch (e) {
          info.textContent = message(e)
        }
        paint(next, !valid)
        if (commit && valid) {
          draft = next
          selected = undefined
          drag = undefined
          paint(draft)
          ui()
        }
      }
    }
    function click(p: Point) {
      if (!placing) cursor = p
      if (holding && !placing) {
        const target = area.targets.find(
          (t) => (t.uid === 'table' || t.uid === 'side') && contains(t, p),
        )
        if (target) {
          if (nav.go(target.stand)) {
            destination = target.stand
            info.textContent = '正走向' + target.name + ' · 到达后左键放置'
          }
        } else if (nav.go(p)) {
          destination = undefined
          ui()
        }
        return true
      }
      // Confirm the preview, including the automatic tabletop snap.
      if (placing || selected) {
        preview(true)
        return true
      }
      if (draft) {
        const id = ids
          .filter((k) => draft!.items[k])
          .sort((a, b) => draft!.items[b]!.y - draft!.items[a]!.y)
          .find((k) => {
            const b = draft!.items[k]!
            return (
              Math.abs(p.x - b.x) < (table(k) ? 67 : 30) &&
              p.y <= b.y &&
              p.y >= b.y - (table(k) ? 100 : 60)
            )
          })
        if (id) {
          selected = id
          drag = p
          const b = draft.items[id]!
          offset = { x: b.x - p.x, y: b.y - p.y }
          preview()
        }
        return true
      }
      interrupt()
      for (const key of goodsIds) {
        const { art, stand } = placed.get(key)!
        if (
          contains(
            {
              x: art.x - art.width / 2,
              y: art.y - art.height,
              width: art.width,
              height: art.height,
            },
            p,
          )
        ) {
          if (nav.go(stand)) intent = key
          return true
        }
      }
      if (area.targets.some((t) => contains(t, p))) intent = 'furniture'
      return false
    }
    let lastPointer:Point|undefined
    function pointer(e: PointerEvent) {
      const r = canvas.getBoundingClientRect()
      cursor = scene.cameras.main.getWorldPoint(
        ((e.clientX - r.left) * canvas.width) / r.width,
        ((e.clientY - r.top) * canvas.height) / r.height,
      )
      shift = e.shiftKey
    }
    canvas.addEventListener(
      'pointermove',
      (e) => {
        if(placing && lastPointer?.x===e.clientX && lastPointer.y===e.clientY)return
        lastPointer={x:e.clientX,y:e.clientY}
        pointer(e)
        if (placing || selected) preview()
      },
      options,
    )
    window.addEventListener(
      'pointerup',
      (e) => {
        if (!drag || !draft || e.button !== 0) return
        pointer(e)
        preview(true)
        if (!valid) {
          selected = undefined
          drag = undefined
          paint(draft)
        }
      },
      options,
    )
    canvas.addEventListener(
      'contextmenu',
      (e) => {
        e.preventDefault()
        cancel()
      },
      options,
    )
    const keys = (e: KeyboardEvent) => {
      shift = e.shiftKey
      if (e.key === 'Escape' && !e.repeat) cancel()
      if (e.key === 'Shift') preview()
    }
    window.addEventListener('keydown', keys, options)
    window.addEventListener(
      'keyup',
      (e) => {
        if (e.key === 'Shift') keys(e)
      },
      options,
    )
    scene.events.once('shutdown', () => {
      abort.abort()
      panel.remove()
      document.getElementById('keys')!.hidden = false
    })
    ui()
    return {
      interrupt,
      click,
      use,
      get paused() {
        return !!draft
      },
      tick() {
        if (destination && !nav.path.length && distance(player, destination) < 3) {
          cursor = { x: destination.x, y: destination.y - 138 }
          begin()
        }
        if (placing && (player.x !== lastX || player.y !== lastY)) preview()
        const b = document.getElementById('use')!
        if (placing || draft) {
          b.hidden = true
          return
        }
        const key = holding ?? nearby()
        if (key) {
          b.hidden = false
          b.querySelector('span')!.textContent = (holding ? '放置' : '拿起') + goods[key].name
        }
      },
    }
  }
  return { area, mount }
}
