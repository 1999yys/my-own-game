import Phaser from 'phaser'
import { Animals } from './Animals'
import { distance, type Point, type Area, type Target } from './MapLoader'
import type { SceneAssets } from './SceneAssets'
import { sight } from './Sight'
type Image = Phaser.GameObjects.Image
type Pack = ReturnType<SceneAssets['enter']>
export class Life {
  private elapsed = 0
  private started = 0
  private tools = new Map<string, Image>()
  private animals: Animals
  private actors: Image[] = []
  private claims = new Map<string, string>()
  private overlay?: Phaser.GameObjects.Graphics
  private debugText = ''
  private clean = false
  private mode = 0
  private readonly circles: string[]
  private reversed = false
  private night = false
  private action: Target | undefined
  private pending: Target | undefined

  private lastDebug = false

  private nightTable?: Image
  private board?: Image

  constructor(
    private scene: Phaser.Scene,
    private area: Area,
    private feet: Point,
    pack: Pack,
    private notice: (s: string) => void,
  ) {
    const sprite = (id: string, x: number, y: number, width: number) => {
      const s = scene.add.image(x, y, pack.pages.get(id)!, id).setOrigin(0.5, 1).setDepth(y)
      return s.setScale(width / s.width)
    }
    this.circles = [...new Set(area.life.circle.map((p) => p.owner))]
    this.animals = new Animals(area.life.pens, sprite)
    for (const tool of area.life.tools) {
      const { rest, frame, size, uid } = tool
      const item = sprite(frame, rest.x, rest.y, size)
      if (frame === 'axe') item.setOrigin(0.89, 0.13)
      if (frame === 'lever') item.setOrigin(0.1, 0.93)
      this.tools.set(uid, item)
    }
    const focus = area.life.practice?.focus
    if (focus) this.actors.push(this.actor(focus.x, focus.y))
    if (area.effects.night && import.meta.env.DEV) {
      this.board = scene.children.getByName('feast') as Image
      const table = area.art.find((a) => a.frame === 'feast')
      if (table)
        this.nightTable = sprite('night', table.x, table.y, table.width)
          .setDepth(table.depth)
          .setVisible(false)
    }
    if (import.meta.env.DEV) {
      this.overlay = scene.add.graphics().setDepth(2200)
      const listener = this.onKey.bind(this)
      window.addEventListener('keydown', listener)
      scene.events.once('shutdown', () => {
        window.removeEventListener('keydown', listener)
        this.cancel()
      })
    }
  }
  private actor(x: number, y: number) {
    return this.scene.add
      .image(x, y, 'props', 'front0')
      .setOrigin(0.5, 1)
      .setScale(0.67)
      .setDepth(y)
      .setTint(0xd6b29c)
  }
  private onKey(e: KeyboardEvent) {
    if (!this.debug || e.repeat || e.ctrlKey || e.altKey || e.metaKey) return
    if (e.code === 'KeyH') this.clean = !this.clean
    if (e.code === 'KeyN' && this.board) this.toggleNight()
    if (!this.area.life.practice && !this.area.life.circle.length) return
    if (e.code === 'KeyV') this.reversed = !this.reversed
    if (e.code === 'KeyG')
      this.group((this.mode + 1) % (1 + this.circles.length + Number(!!this.area.life.practice)))
  }
  private get debug() {
    return import.meta.env.DEV && !!this.scene.registry.get('debug')
  }
  private toggleNight() {
    this.night = !this.night
    this.board?.setVisible(!this.night)
    this.nightTable?.setVisible(this.night)
  }
  get cleanPreview() {
    return this.clean && this.debug
  }
  get sleeping() {
    return this.night
  }
  private group(mode: number) {
    for (const a of this.actors.splice(this.area.life.practice ? 1 : 0)) {
      this.scene.tweens.killTweensOf(a)
      a.destroy()
    }
    for (const [k, v] of this.claims) if (v === 'demo') this.claims.delete(k)
    this.mode = mode
    const owner = this.circles[mode - 1]
    if (owner) {
      for (const [i, { x, y, flip, seat: id, reserve }] of this.area.life.circle
        .filter((p) => p.owner === owner)
        .entries()) {
        if (reserve || this.claims.has(id) || (id && this.pending?.uid === id)) continue
        const a = this.actor(x, y)
          .setFrame(!id ? 'front0' : 'side0')
          .setFlipX(!!flip)
        if (id) this.claims.set(id, 'demo')
        const destY = y! + (id ? 14 : 0)
        const destX = x!
        a.x += !flip ? -56 : 58
        this.scene.tweens.add({
          targets: a,
          x: destX,
          y: destY,
          duration: 650 + i * 110,
          onUpdate: () => a.setFrame('side' + (Math.floor(this.elapsed * 8) % 4)),
          onComplete: () => {
            a.setFrame(id ? 'side0' : 'front0')
            if (id) a.setCrop(0, 0, 92, 127)
          },
        })
        this.actors.push(a)
      }
    }
    const practice = this.area.life.practice
    if (mode > this.circles.length && practice)
      for (const { x, y } of practice.spots)
        this.actors.push(this.actor(x, y).setFlipX(x > practice.focus.x))
  }
  cancel() {
    if (this.action) this.claims.delete(this.action.uid)
    this.action = this.pending = undefined
  }
  request(t: Target) {
    this.cancel()
    if (this.claims.has(t.uid)) {
      this.notice('这个位置已经有人了')
      return
    }
    this.pending = t
  }
  occupied(t: Target | undefined) {
    return t && this.claims.get(t.uid) === 'demo'
  }
  get active() {
    return this.action?.uid
  }
  update(dt: number, walking: boolean) {
    this.elapsed += dt
    if (this.lastDebug && !this.debug) {
      this.clean = false
      this.group(0)
      if (this.night) this.toggleNight()
      this.reversed = false
      this.overlay?.clear()
    }
    this.lastDebug = this.debug
    if (this.pending && !walking) {
      const p = this.pending
      this.pending = undefined
      if (distance(this.feet, p.stand) < 3 && !this.claims.has(p.uid)) {
        this.action = p
        this.started = this.elapsed
        this.claims.set(p.uid, 'player')
      }
    }
    const a = this.action,
      t = this.elapsed - this.started,
      k = a?.action
    const motion = Math.sin(t * 5) ** 2
    this.animals.update(dt, this.feet, k === 'feed' ? a?.uid : undefined)
    for (const tool of this.area.life.tools) {
      const active = a?.uid === tool.uid,
        p = active ? tool.work : tool.rest
      const item = this.tools.get(tool.uid)!
      item.setPosition(p.x, p.y).setDepth(Math.max(tool.rest.y, tool.work.y) + 30)
      if (tool.frame === 'bucket' && active) item.y -= 36 * motion
      if (tool.frame === 'lever')
        item.setVisible(active).setAngle(active ? 65 * Math.sin(t * 4) : 0)
      if (tool.frame === 'axe') item.setAngle(active ? 115 * motion : 0)
    }
    const practice = this.area.life.practice
    if (practice) {
      for (const [i, a] of this.actors.entries()) {
        if (!i) continue
        if (this.mode > this.circles.length)
          a.setFrame(
            (a.y > practice.box.y + practice.box.height / 2 ? 'back' : 'front') +
              Math.floor((this.elapsed * 2.6 + i * 0.76) % 4),
          ).setAngle(Math.sin(this.elapsed * 3 + i) * 5)
      }
      const target = this.actors[0]!
      target
        .setFrame((this.reversed ? 'back' : 'front') + (Math.floor(this.elapsed * 3) % 4))
        .setAngle(Math.sin(this.elapsed * 3) * 5)
      const visible = sight(this.feet, target, this.area.life.walls, practice.range, this.reversed)
      if (k === 'watch' && t < dt * 1.5)
        this.notice(
          visible.clear
            ? visible.facing
              ? '练习者正朝这边。'
              : '可以看清身法，练习者背朝这边。'
            : '看不清练习者。',
        )
      if (this.debug) {
        const pen = this.overlay!.setVisible(!this.clean).clear().lineStyle(2, 0x66e6ff)
        for (const b of [practice.box, ...this.area.life.pens.map((p) => p.box)])
          pen.strokeRect(b.x, b.y, b.width, b.height)
        for (const { x, y } of practice.spots) pen.strokeCircle(x, y, 14)
        for (const s of this.area.targets.filter((s) => ['sit', 'watch'].includes(s.action)))
          pen.strokeCircle(s.stand.x, s.stand.y, 18)
        pen
          .lineStyle(2, visible.clear ? 0x76ff9c : 0xff6666)
          .lineBetween(this.feet.x, this.feet.y, target.x, target.y)
        pen.lineBetween(target.x, target.y, target.x, target.y + (this.reversed ? -60 : 60))
        this.debugText =
          'G 围坐 / 练习  V 转身  H 净景 · ' +
          (visible.clear ? '通视' : '遮挡或过远') +
          (visible.facing ? ' 正面' : ' 背面')
      }
    }
    if (this.debug) {
      const el = document.getElementById('metrics')!
      el.dataset.activity = k ?? ''
      el.dataset.animals = String(this.animals.count)
      el.dataset.claims = String(this.claims.size)
      el.dataset.extra =
        '\n' +
        this.area.targets
          .map((t) => t.connection)
          .filter(Boolean)
          .join(' ') +
        '  P 标识 / 锚点  占用 ' +
        [...this.claims.keys()].join(',') +
        '\n' +
        (this.board ? 'N 餐桌 / 铺床  H 净景' : this.debugText)
    }
    if (!a) return
    const sit = k === 'sit'
    if (!sit && k !== 'train' && k !== 'watch' && t > 3.4) {
      if (a.kind === 'inspect') this.notice(a.detail)
      this.cancel()
      return
    }
    return { face: a.face, sit, motion: sit || k === 'watch' ? 0 : motion }
  }
}
