import { District } from './distance'
import type Phaser from 'phaser'
import type { Area, Point, Target } from '../../src/MapLoader'
import type { MovementSystem } from '../../src/MovementSystem'
import {
  actor,
  Book,
  Traffic,
  order,
  params,
  type Actor,
  type Slot,
} from './traffic'
import { actions } from './action-sheet'
import { gait, lookKey, frames } from './motion'

export function trafficArea(area: Area) {
  const walls = [...area.walls],
    art = [...area.art]
  const stool = art.find((o) => o.frame === 'stool')!
  for (const y of [590, 670]) {
    walls.push({ x: 720, y: y - 6, width: 180, height: 12 })
    for (let x = 738; x < 900; x += 36)
      art.push({ ...stool, x, y: y + 7, depth: y + 7 })
  }
  return { ...area, walls, art }
}
const names = ['相遇', '窄口', '争座', '争井', '无人', '10 人', '30 人']
const player = '玩家'
export function trafficLab(
  scene: Phaser.Scene,
  area: Area,
  nav: MovementSystem,
  walker: Phaser.GameObjects.Image[],
) {
  const q = new URLSearchParams(location.search),
    modern = q.has('d24')
  let stagger = false,
    arrivals = 0,
    peak = 0,
    started = 0,
    lastStart = 0,
    boundary = 0,
    back = 0,
    peakFrame = 0
  const recovering = new Set<string>()
  let east = 0,
    west = 0,
    recovered = 0
  const completed = new Set<string>()
  let world = modern ? new District(Number(q.get('pop') || 100)) : undefined
  world?.partition()
  const waiting = new Map<string, number>()
  let serial = 0
  const panel = document.createElement('div')
  panel.id = 'd13'
  panel.style.cssText =
    'position:fixed;z-index:201;bottom:4px;left:50%;transform:translateX(-50%);color:#ffe5bd;background:#291f19ed;font:14px/1.7 serif;border:1px solid #967448;border-radius:6px;padding:6px 12px;width:min(94vw,780px);text-align:center;white-space:nowrap'
  document.body.append(panel)
  const info = document.createElement('div')
  const button = (name: string, fn: () => void) => {
    const b = document.createElement('button')
    b.textContent = name
    b.style.cssText =
      'background:#573b28;color:#ffe5bd;border:1px solid #987650;border-radius:3px;margin:2px;padding:4px 7px;cursor:pointer'
    b.onclick = () => {
      b.blur()
      fn()
    }
    panel.append(b)
  }
  let ready = false,
    dead = false,
    mode = 0,
    time = 0,
    book = new Book(),
    flow = new Traffic(nav, modern && !q.has('legacy')),
    people: Actor[] = [],
    gate = '',
    message = '',
    passed = 0
  const logs: string[] = []
  const log = (s: string) => {
    message = s
    logs.push(s)
    if (logs.length > 60) logs.shift()
  }
  const images = new Map<
    Actor,
    { sprite: Phaser.GameObjects.Image; walk: ReturnType<typeof gait> }
  >()
  const seats = area.targets
    .filter((t) => t.action === 'sit' && t.stand.x < 700)
    .sort((a, b) => b.stand.y - a.stand.y)
    .slice(0, 2)
  const well = area.targets.find((t) => t.action === 'water')!
  let pending: { slot: Slot; end: number } | undefined
  const p = nav.position
  let violations = 0,
    activeFrames = 0
  const samples: number[] = []
  const cancel = (id = player) => {
    const t = book.owners.get(id)
    if (t) {
      book.release(t)
      log(id + ' 释放 ' + t.slot.uid)
    }
    waiting.delete(id)
    if (id === player) {
      pending = undefined
      nav.cancel()
    }
  }
  function request(id: string, s: Slot, a?: Actor) {
    if (book.owners.get(id)?.slot.uid === s.uid) return true
    if (modern && id === player) {
      cancel()
      pending = { slot: s, end: time + 12 }
      waiting.set(id, time)
      return true
    }
    if (book.slots.has(s.uid)) {
      if (id === player) {
        cancel()
        pending = { slot: s, end: time + 12 }
      }
      log(s.uid + ' 已有人预约或使用')
      return false
    }
    cancel(id)
    const ticket = book.reserve(id, s, time)!
    if (!(a ? flow.route(a, s.stand) : nav.go(s.stand))) {
      book.release(ticket)
      log('站位不可达')
      return false
    }
    if (a) {
      a.phase = 'claim'
      a.intent = '赴 ' + s.uid
    }
    log(id + ' 预约 ' + s.uid)
    return true
  }
  function use(t?: Target) {
    if (pending || book.owners.has(player)) cancel()
    else if (t && ['sit', 'water', 'grind'].includes(t.action))
      request(player, t)
  }
  function click(point: Point, t?: Target) {
    if (t) {
      request(player, t)
      return
    }
    if (nav.go(point)) {
      waiting.delete(player)
      pending = undefined
      const old = book.owners.get(player)
      if (old) book.release(old)
    }
  }
  function send(a: Actor, phase: string, x: number, y: number) {
    cancel(a.id)
    a.phase = phase
    a.intent = phase
    if (!flow.route(a, { x, y })) {
      a.phase = '结束'
      log(a.id + ' 不可达')
    } else if (flow.lanes && phase === '往返')
      flow.strip(a, 211, 297, { left: 80, right: 1580 })
  }
  function add(id: string, x: number, y: number, speed = params.slow) {
    const a = actor(id, x, y, speed)
    people.push(a)
    return a
  }
  function reset(n: number) {
    violations = activeFrames = next = last = 0
    // Keep the interaction prompt clear during facility trials.
    panel.style.top = n === 2 || n === 3 ? '8px' : 'auto'
    panel.style.bottom = n === 2 || n === 3 ? 'auto' : '4px'
    waiting.clear()
    completed.clear()
    recovering.clear()
    east = west = recovered = 0
    arrivals = peak = started = lastStart = boundary = back = peakFrame = 0
    if (world && n >= 4 && n <= 8 && !dead) {
      world = new District(world.ids.size)
      world.partition()
    }
    mode = n
    cancel()
    book = new Book()
    flow = new Traffic(nav, modern && !q.has('legacy'))
    time = passed = 0
    gate = ''
    message = ''
    logs.length = samples.length = 0
    for (const { sprite } of images.values()) sprite.destroy()
    images.clear()
    people = []
    if (n === 0) {
      send(add('过客', 105, 270), '歇脚', 660, 270)
      send(add('甲', 1500, 270, 142), '西行', 110, 270)
      send(add('乙', 72, 225, params.fast), '东行', 1530, 270)
      send(add('丙', 630, 740, 148), '北行', 630, 204)
      send(add('丁', 1080, 205, 122), '南行', 1080, 737)
    } else if (n === 1) {
      for (const [id, x] of [
        ['A', 205],
        ['B', 1440],
      ] as const) {
        const a = add(id, x, 630, 144)
        send(a, '候门', x < 800 ? 645 : 980, 630)
      }
      log('点「堵口」走入凳阵，移开后观察通行')
    } else if (n === 2 || n === 3) {
      for (let i = 0; i < 4; i++) {
        const a = add('客' + (i + 1), 125 + i * 160, 723, 145)
        a.phase = '排队'
        a.wake = 14
      }
      log('点凳或井参与，点地或按 E 取消')
    } else {
      const count = [0, 10, 30, 60, 100][n - 4] ?? 0
      for (let i = 0; i < count; i++) {
        const cols = Math.max(10, Math.ceil(count / 3)),
          row = Math.floor(i / cols)
        const a = add(
          '行' + i,
          120 + ((i % cols) * 1368) / (cols - 1),
          211 + row * 43,
          params.slow + (i % 4) * 18,
        )
        if (modern) {
          a.phase = '待发'
          a.goal = { x: i % 2 ? 80 : 1580, y: a.y }
        } else send(a, '往返', i % 2 ? 80 : 1580, a.y)
      }
    }
    people = order(people)
  }
  function divert() {
    const a =
      people.find((a) => book.owners.has(a.id)) ??
      people.find((a) => a.id === '过客')
    if (a) {
      send(a, '离场', 1560, 715)
      log(a.id + ' 改道离场')
    }
  }
  names.forEach((s, i) => button(s, () => reset(i)))
  if (modern) {
    button('60 人', () => reset(7))
    button('100 人', () => reset(8))
    button('错峰/齐发', () => {
      stagger = !stagger
      reset(mode)
    })
    button('候补', () => {
      const x = [275, 355, 435, 515].find((x) =>
        [p, ...people].every(
          (b) => Math.hypot(x - b.x, 735 - b.y) > params.gap,
        ),
      )
      if (x === undefined) return log('候位区已满')
      const a = add('候' + ++serial, x, 735, 145)
      a.phase = '排队'
      a.wake = time + 12
    })
  }
  if (modern) {
    for (const [name, index] of [
      ['双席', 9],
      ['单席', 10],
      ['井边', 11],
    ] as const)
      button(name, () => reset(index))
    panel.style.whiteSpace = 'normal'
  }

  button('堵口', () => click({ x: 810, y: 630 }))
  button('改道', divert)
  button('重置', () => reset(mode))
  panel.append(info)
  const report = () => ({
    arrivals,
    east,
    west,
    recovered,
    unique: completed.size,
    peak,
    peakFrame,
    lastStart,
    started,
    stagger,
    boundary,
    back,
    due: world?.stats.due,
    woken: world?.stats.woken.size,
    violations,
    activeFrames,
    mode,
    ready,
    time,
    passed,
    gate,
    logs: [...logs],
    stats: { ...flow.stats },
    samples: [...samples],
    p: { ...p },
    people: people.map(({ id, x, y, phase, intent }) => ({
      id,
      x,
      y,
      phase,
      intent,
    })),
    tickets: [...book.slots.values()],
    slots: [...seats, well],
    walls: area.walls,
    screen: scene.cameras.main.worldView,
    zoom: scene.cameras.main.zoom,
    invalid: people.filter((a) => !nav.free(a)).length,
  })
  Object.assign(panel, { report })

  void actions()
    .then(async (make) => {
      for (let i = 0; i < 4; i++) {
        const sheet = await make(lookKey(i, true))
        if (dead) return
        const tex = scene.textures.createCanvas(
          'd13-' + i,
          sheet.width,
          sheet.height,
        )!
        tex.getContext().drawImage(sheet, 0, 0)
        tex.refresh()
        frames.forEach((_, j) => tex.add(String(j), 0, j * 184, 0, 184, 320))
      }
      ready = true
    })
    .catch((e) => {
      info.textContent = String(e)
      console.error(e)
    })
  function done(a: Actor) {
    switch (a.phase) {
      case '往返':
        arrivals++
        if (a.goal.x > 810) east++
        else west++
        if (recovering.delete(a.id)) recovered++
        completed.add(a.id)
        if (modern && !q.has('legacy')) {
          a.goal = { x: a.goal.x === 80 ? 1580 : 80, y: a.goal.y }
          a.phase = '续行'
          a.wake = time
        } else send(a, '往返', a.goal.x === 80 ? 1580 : 80, a.goal.y)
        break
      case '歇脚':
        a.phase = '暂歇'
        a.intent = '暂歇'
        a.wake = time + 2
        break
      case '离场':
        a.phase = '移除'
        cancel(a.id)
        log(a.id + ' 已离场')
        break
      case '候门':
        a.phase = '让行'
        a.wake = time + 11
        break
      case '过门':
        gate = ''
        passed++
        send(a, '离场', a.x > 810 ? 1550 : 95, 700)
        break
      case 'claim': {
        const t = book.owners.get(a.id)
        if (t && book.arrive(t, a, time)) {
          a.phase = '使用'
          a.intent = '使用 ' + t.slot.uid
          log(a.id + ' 使用 ' + t.slot.uid)
        } else send(a, '离场', 100, 735)
        break
      }
      default:
        a.phase = '结束'
        a.intent = '抵达'
    }
  }
  function update(a: Actor, dt: number) {
    if (a.phase === '折返' && time >= a.wake)
      send(a, '往返', a.goal.x === 80 ? 1580 : 80, a.goal.y)
    if (a.phase === '暂歇' && time >= a.wake) send(a, '离场', 1560, 290)
    if (modern && a.phase === '排队') return
    if (a.phase === '排队') {
      const slot = (mode === 2 ? seats : [well]).find(
        (s) => !book.slots.has(s.uid),
      )
      if (time >= a.wake) send(a, '离场', 100, 735)
      else if (!slot) {
        a.intent = '满位等候'
        return
      } else if (!request(a.id, slot, a)) {
        send(a, '离场', 100, 735)
        return
      }
    }
    if (a.phase === '让行') {
      if (
        modern &&
        a.x > 810 &&
        people.some(
          (o) => o.x < 810 && o.phase === '候门' && time < a.wake - 10,
        )
      )
        return
      if (time >= a.wake) {
        send(a, '离场', a.x < 800 ? 105 : 1540, 720)
        log(a.id + ' 久候离开')
        return
      }
      if (gate) {
        a.intent = '让 ' + gate + ' 先行'
        return
      }
      gate = a.id
      send(a, '过门', a.x < 810 ? 928 : 690, 630)
    }
    if (!a.path.length) return
    const status = flow.step(a, dt, time, a.phase === '过门')
    if (status === 'arrived') done(a)
    else if (status === 'blocked') {
      if (gate === a.id) {
        gate = ''
        send(a, '离场', a.goal.x > 810 ? 100 : 1550, 630)
        log(a.id + ' 退回')
        return
      }
      if (a.phase === '往返') {
        if (modern && !q.has('legacy')) {
          recovering.add(a.id)
          a.phase = '续行'
          a.wake = time + 0.25 + (a.speed % 17) * 0.03
          a.intent = '受阻稍候'
          log(a.id + ' 受阻超时')
          return
        }
        a.phase = '折返'
        a.intent = '受阻改道'
        a.wake = time + 0.6
        return
      }
      cancel(a.id)
      a.phase = '结束'
      a.intent = '受阻放弃'
      log(a.id + ' 受阻放弃')
    } else if (status === 'waiting') a.intent = '前方有人，等待'
    else if (a.phase !== 'claim') a.intent = a.phase
  }
  let next = 0,
    last = 0
  reset(0)
  function tick(dt: number) {
    if (!ready) return false
    time += dt
    const stamp = performance.now()
    if (last && samples.length < 20000) samples.push(stamp - last)
    last = stamp
    for (const t of book.expire(time)) {
      if (t.id === player) nav.cancel()
      const a = people.find((a) => a.id === t.id)
      if (a) send(a, '离场', 100, 735)
      log(t.id + (t.using ? ' 完成' : ' 预约超时'))
    }
    const before = flow.stats.plans
    if (world) {
      const prev = time - dt
      if (mode >= 4 && mode <= 8 && time < 60)
        world.advance(world.now + Math.round(dt * 8000000))
      if (prev < 4 && time >= 4) {
        const t = performance.now()
        world.relocate('邻镇')
        boundary = performance.now() - t
      }
      if (prev < 9 && time >= 9) {
        const t = performance.now()
        world.relocate('石街')
        back = performance.now() - t
      }
      let budget = stagger ? 3 : Infinity
      const batch = performance.now()
      for (const a of people)
        if (a.phase === '待发' && budget-- > 0) {
          send(a, '往返', a.goal.x, a.goal.y)
          started++
          lastStart = time
        }
      peak = Math.max(peak, flow.stats.plans - before)
      peakFrame = Math.max(peakFrame, performance.now() - batch)
      // Someone can step into a stand after the reservation was issued.
      for (const ticket of book.slots.values()) {
        if (ticket.using) continue
        const a = people.find((o) => o.id === ticket.id)
        const others = a ? [p, ...people.filter((o) => o !== a)] : people
        if (
          !others.some(
            (o) =>
              Math.hypot(o.x - ticket.slot.stand.x, o.y - ticket.slot.stand.y) <
              params.gap,
          )
        )
          continue
        book.release(ticket)
        if (a) {
          a.path = []
          a.phase = '排队'
          a.intent = '站位受阻'
        } else {
          nav.cancel()
          pending = { slot: ticket.slot, end: ticket.end }
        }
        waiting.set(ticket.id, ticket.end - params.lease)
      }
      for (const a of people)
        if (a.phase === '排队' && !waiting.has(a.id)) waiting.set(a.id, time)
      if (!pending) waiting.delete(player)
      for (const [id] of [...waiting].sort(
        ([a, t], [b, u]) => t - u || a.localeCompare(b),
      )) {
        const a = people.find((p) => p.id === id)
        const choices = a
          ? mode === 3 || mode === 11
            ? [well]
            : mode === 10
              ? seats.slice(0, 1)
              : seats
          : pending
            ? [pending.slot]
            : []
        const spot = choices.find((slot) =>
          book.available(slot, [
            ...people.filter((o) => o !== a),
            ...(a ? [p] : []),
          ]),
        )
        if (time >= (a?.wake ?? pending?.end ?? 0)) {
          cancel(id)
          if (a) send(a, '离场', 100, 735)
          log(id + ' 站位受阻超时')
        } else if (spot) {
          if (a) request(id, spot, a)
          else {
            cancel()
            if (nav.go(spot.stand)) book.reserve(id, spot, time)
          }
        } else if (a) a.intent = '等候空位/让开'
      }
    }
    if (!modern && pending) {
      if (pending.end <= time) {
        pending = undefined
        log('等候超时')
      } else if (!book.slots.has(pending.slot.uid))
        request(player, pending.slot)
    }
    const mine = book.owners.get(player)
    if (mine && !mine.using && !nav.path.length && book.arrive(mine, p, time))
      log('玩家 使用 ' + mine.slot.uid)
    if (modern && !q.has('legacy')) {
      flow.budget = 3
      for (const a of people
        .filter((o) => o.phase === '续行' && o.wake <= time)
        .sort((a, b) => a.wake - b.wake)) {
        if (!flow.budget) break
        flow.budget--
        send(a, '往返', a.goal.x, a.goal.y)
      }
    }
    flow.index([p, ...people])
    for (const [i, a] of people.entries()) {
      update(a, dt)
      if (!nav.free(a)) violations++
      if (a.path.length) activeFrames++
      if (a.phase === '移除') {
        images.get(a)?.sprite.destroy()
        images.delete(a)
        continue
      }
      if (!images.has(a))
        images.set(a, {
          sprite: scene.add
            .image(a.x, a.y, 'd13-' + (i % 4), '0')
            .setScale(area.player.scale / 2),
          walk: gait(a.x, a.y),
        })
      const { sprite, walk } = images.get(a)!
      const t = book.owners.get(a.id),
        sit = t?.using && t.slot.action === 'sit'
      const frame = walk(a.x, a.y, area.player.stepLength)
      sprite
        .setFrame(String(sit ? 12 : frame))
        .setOrigin(0.5, (sit ? 408 : 632) / 640)
        .setPosition(a.x, a.y)
        .setDepth(a.y + (sit ? 38 : 0))
    }
    people = people.filter((a) => a.phase !== '移除')
    if (time >= next) {
      next = time + 0.15
      const summary = [...book.slots.values()]
        .map(
          (t) =>
            t.slot.uid +
            ' ' +
            t.id +
            (t.using ? ' 使用' : ' 预约') +
            ' ' +
            Math.ceil(t.end - time) +
            's',
        )
        .join(' · ')
      info.innerText =
        (names[mode] ?? ['60 人', '100 人', '双席', '单席', '井边'][mode - 7]) +
        (modern && mode >= 4 ? (stagger ? ' 错峰' : ' 齐发') : '') +
        '  ｜  ' +
        people.length +
        ' 人  ' +
        people
          .slice(0, 4)
          .map(
            (a) =>
              a.id + ' ' + (a.intent.startsWith('使用 ') ? '使用中' : a.intent),
          )
          .join(' · ') +
        '\n' +
        (pending ? '玩家候位 · ' : '') +
        (summary || message || '点地行走 · 点磨凳或井预约 · E 使用 / 取消') +
        '  ｜  寻路 ' +
        flow.stats.plans +
        '  重算 ' +
        flow.stats.replans +
        '  放弃 ' +
        flow.stats.abandon
    }
    return !!mine?.using && mine.slot.action === 'sit'
  }
  let seatedPlayer: Phaser.GameObjects.Image | undefined
  return {
    label() {
      const ticket = book.owners.get(player)
      if (ticket?.using)
        return ticket.slot.action === 'sit' ? '起身' : '结束使用'
      if (pending || ticket) return '取消预约'
      return undefined
    },
    drawPlayer(seated: boolean) {
      if (!seated) {
        seatedPlayer?.setVisible(false)
        walker[0]!.setVisible(true)
        return
      }
      walker.forEach((image) => image.setVisible(false))
      seatedPlayer ??= scene.add
        .image(p.x, p.y, 'd13-0', '12')
        .setOrigin(0.5, 408 / 640)
        .setScale(area.player.scale / 2)
      seatedPlayer
        .setVisible(true)
        .setPosition(p.x, p.y)
        .setDepth(p.y + 38)
    },
    tick,
    click,
    use,
    cancel,
    destroy() {
      seatedPlayer?.destroy()
      dead = true
      reset(4)
      panel.remove()
      for (let i = 0; i < 4; i++)
        if (scene.textures.exists('d13-' + i)) scene.textures.remove('d13-' + i)
    },
  }
}
