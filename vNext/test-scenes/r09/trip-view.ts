import type Phaser from 'phaser'
import type { Area } from '../../src/MapLoader'
import type { MovementSystem } from '../../src/MovementSystem'
import { Trip, room, street } from './trip'
import { dist } from './traffic'
import { actions } from './action-sheet'
import { gait, frames, lookKey } from './motion'

type Session = { trip: Trip; rate: number; snapshot: string; follow: boolean }
export function tripView(scene: Phaser.Scene, area: Area, nav: MovementSystem) {
  const maps: Map<string, Area> = scene.registry.get('areas')
  let session: Session = scene.registry.get('trip-session')
  if (!session) {
    if (area.key !== street) return
    session = {
      trip: new Trip(area, maps.get(room)!, nav),
      rate: 0,
      snapshot: '',
      follow: false,
    }
    scene.registry.set('trip-session', session)
  }
  const t = session.trip
  const panel = document.createElement('div')
  panel.id = 'd24'
  panel.style.cssText =
    'position:fixed;z-index:190;top:8px;left:50%;transform:translateX(-50%);background:#251c16ed;color:#ffebbd;padding:7px 10px;font:14px/1.8 serif;text-align:center;border:1px solid #b99260;border-radius:6px;white-space:nowrap'
  const info = document.createElement('div')
  const btn = (s: string, f: () => void) => {
    const b = document.createElement('button')
    b.innerText = s
    b.onclick = () => {
      b.blur()
      f()
    }
    b.style.cssText =
      'background:#553925;border:1px solid #a58354;border-radius:4px;color:#ffebbd;padding:5px 8px;margin:2px;cursor:pointer'
    panel.append(b)
  }
  const manual = () => {
    session.follow = false
  }
  function restart(visitor: boolean) {
    manual()
    nav.cancel()
    t.reset(visitor)
    session.rate = 1
  }
  btn('居民出发', () => restart(false))
  btn('过路人', () => restart(true))
  btn('临时改道', () => t.divert())
  btn('跟行', () => {
    session.follow = !session.follow
    if (!session.follow) nav.cancel()
    if (!session.rate) session.rate = 1
  })
  btn(area.key === street ? '前往北宅' : '走到出口', () => {
    manual()
    nav.go(area.targets.find((o) => o.kind === 'door')!.stand)
  })
  for (const r of [0, 0.5, 1, 3])
    btn(r ? r + '×' : '暂停', () => (session.rate = r))
  btn('快照', () => (session.snapshot = t.save()))
  btn('恢复', () => {
    if (session.snapshot) {
      nav.cancel()
      manual()
      t.load(session.snapshot)
    }
  })
  btn('争用与压测', () => (location.search = '?d24&bench'))
  panel.append(info)
  document.body.append(panel)
  let dead = false,
    body: Phaser.GameObjects.Image | undefined
  const key = 'd24-seat'
  async function prepare() {
    if (!scene.textures.exists(key)) {
      const make = await actions(),
        sheet = await make(lookKey(3, true))
      if (dead) return
      const tex = scene.textures.createCanvas(key, sheet.width, sheet.height)!
      tex.getContext().drawImage(sheet, 0, 0)
      tex.refresh()
      frames.forEach((_, i) => tex.add(String(i), 0, i * 184, 0, 184, 320))
    }
    body = scene.add
      .image(0, 0, key, '0')
      .setVisible(false)
      .setScale(area.player.scale / 2)
  }
  void prepare()
  let walk = gait(t.a.x, t.a.y),
    lastTime = t.time,
    frame = 0
  let prev = 0,
    stamp = 0,
    lead = { x: 0, y: 0 }
  const report = () => ({
    ready: !!body,
    ...t.state,
    place: area.key,
    id: t.a.id,
    x: t.a.x,
    y: t.a.y,
    at: t.time,
    owner: t.ticket?.id,
    p: nav.position,
    visible: !!body?.visible,
    count: scene.children.list.filter(
      (o) =>
        o instanceof Object &&
        'texture' in o &&
        (o.texture as Phaser.Textures.Texture).key === key,
    ).length,
    follow: session.follow,
    updates: scene.events.listenerCount('update'),
    inputs: scene.input.listenerCount('pointerdown'),
  })
  Object.assign(panel, { report })
  function tick(dt: number) {
    if (!body) return
    t.advance(dt * 1000 * session.rate, area.key, nav.position)
    const { state: s, a } = t,
      same = s.where === area.key,
      sit = !!t.ticket?.using
    // Render frames between fixed clock ticks must not reset stride.
    if (t.time < lastTime) {
      walk = gait(a.x, a.y)
      frame = 0
    }
    if (t.time !== lastTime) frame = walk(a.x, a.y, area.player.stepLength)
    lastTime = t.time
    const chair = sit
      ? area.targets.find((o) => o.uid === t.ticket?.slot.uid)
      : undefined
    body
      .setVisible(same)
      .setPosition(a.x, chair ? chair.y + chair.height * 0.17 : a.y)
      .setDepth(a.y + (sit ? 40 : 0))
      .setOrigin(0.5, (sit ? 408 : 632) / 640)
      .setFrame(String(sit ? 12 : frame))
    if (session.follow && session.rate && area.key === street) {
      const goal = same ? a : area.targets.find((o) => o.kind === 'door')!.stand
      if ((!same || dist(a, nav.position) > 135) && dist(lead, goal) > 55) {
        if (nav.go({ x: goal.x, y: goal.y })) lead = { x: goal.x, y: goal.y }
      }
      if (!same && dist(goal, nav.position) < 45) manual()
    }
    if (s.done || s.fail) manual()
    stamp += dt
    if (stamp >= prev) {
      prev = stamp + 0.12
      info.innerText =
        [
          t.world.ids.get(a.id)?.name + ' · ' + a.id,
          t.location,
          s.direction,
          s.fail
            ? '不可达'
            : s.done
              ? '行程结束'
              : sit
                ? '歇脚中'
                : t.leg?.name,
          s.tier,
          t.time.toFixed(1) + ' 秒 ×' + session.rate,
          session.follow ? '跟行中' : '自由行动',
          t.ticket ? (sit ? '使用 ' : '预约 ') + t.ticket.slot.uid : '无预约',
          session.snapshot ? '已快照' : '',
        ]
          .filter(Boolean)
          .join(' ｜ ') +
        '\n' +
        (s.reason ||
          (!same
            ? area.key === street
              ? '人在北宅，走到门口按 E 进屋'
              : '人在街上，走到出口按 E 回街'
            : '点地或方向键接管 · E 进出门 · 快照只保存在本页'))
    }
  }
  scene.events.once('shutdown', () => {
    panel.remove()
    dead = true
    manual()
  })
  let yieldSince: number | undefined
  function yieldDoor() {
    if (
      area.key !== street ||
      t.state.where !== room ||
      t.leg?.enter !== street ||
      dist(t.a, { x: 790, y: 779 }) > 120 ||
      !session.rate
    ) {
      yieldSince = undefined
      return false
    }
    yieldSince ??= t.time
    if (t.time - yieldSince > 1.4) return false

    return true
  }
  return { manual, tick, yieldDoor }
}
