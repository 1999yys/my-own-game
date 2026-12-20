import Phaser from 'phaser'
import { distance, type Point, type Area, type Target, type Rect } from './MapLoader'
import type { SceneAssets } from './SceneAssets'
import { sight } from './Sight'
type Image = Phaser.GameObjects.Image
type Pack = ReturnType<SceneAssets['enter']>
const pens = [
  { frames: ['hen', 'hen', 'hen'], box: { x: 70, y: 452, width: 130, height: 41 }, feed: [166, 466] },
  { frames: ['white', 'tan'], box: { x: 67, y: 603, width: 113, height: 41 }, feed: [141, 636] },
]
const ring = { x: 981, y: 489, width: 282, height: 196 }
const training = [
  [1050, 522],
  [1250, 522],
  [1044, 632],
  [1202, 638],
  [976, 477],
  [1112, 704],
] as const
const sightWalls: Rect[] = [
  { x: 0, y: 273, width: 1672, height: 29 },
  { x: 1460, y: 398, width: 22, height: 75 },
  { x: 760, y: 484, width: 125, height: 92 },
]
export class Life {
  private elapsed = 0
  private started = 0
  private tools = new Map<string, Image>()
  private animals: { sprite: Image; index: number; pen: number; next: number; x: number; y: number }[] =
    []
  private actors: Image[] = []
  private claims = new Map<string, string>()
  private overlay?: Phaser.GameObjects.Graphics
  private debugText = ''
  private clean = false
  private mode = 0
  private reversed = false
  private night = false
  private action: Target | undefined
  private pending: Target | undefined

  private lastDebug = false
  private isYard: boolean
  private nightTable?: Image
  private board?: Image
  private flame?: Image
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
    this.isYard = !!area.effects.hen
    if (this.isYard) {
      for (const [j, pen] of pens.entries())
        pen.frames.forEach((id, i) => {
          const x = pen.box.x + ((i + 0.45) * pen.box.width) / pen.frames.length,
            y = pen.box.y + 20 + i * 6
          const s = sprite(id, x, y, j ? 34 : 38)
          this.animals.push({ sprite: s, index: i, pen: j, next: i * 0.61 + j * 0.27, x, y })
        })
      for (const [id, x, y, w] of [
        ['bucket', 899, 584, 34],
        ['axe', 1393, 404, 62],
        ['lever', 514, 492, 30],
      ] as const)
        this.tools.set(id, sprite(id, x, y, w).setDepth(y + 80))
      this.tools.get('axe')!.setOrigin(0.89, 0.13).setPosition(1433, 375)
      this.tools.get('lever')!.setOrigin(0.1, 0.93).setPosition(497, 481)
      this.actors.push(this.actor(1165, 510))
    }
    if (area.effects.night && import.meta.env.DEV) {
      this.board = scene.children.getByName('feast') as Image
      this.nightTable = sprite('night', 887, 606, 282).setDepth(594).setVisible(false)
    }
    if (area.targets.some((t) => t.uid === 'fire')) {
      this.flame = scene.add
        .image(860, 377, pack.ground)
        .setOrigin(0.5)
        .setPosition(836, 470.5)
        .setCrop(833, 350, 57, 44)
        .setBlendMode(Phaser.BlendModes.ADD)
      for (const [x, y] of [
        [798, 208],
        [884, 256],
        [984, 273],
      ]) {
        const steam = scene.add
          .image(0, 0, pack.ground)
          .setOrigin(0)
          .setCrop(790, 123, 43, 77)
          .setPosition(x! - 811, y! - 190)
          .setBlendMode(Phaser.BlendModes.SCREEN)
          .setAlpha(0.17)
        scene.tweens.add({
          targets: steam,
          y: steam.y - 54,
          x: steam.x + 10,
          alpha: 0,
          duration: 1800 + x!,
          repeat: -1,
        })
      }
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
    if (!this.isYard) return
    if (e.code === 'KeyV') this.reversed = !this.reversed
    if (e.code === 'KeyG') this.group((this.mode + 1) % 3)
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
    for (const a of this.actors.splice(1)) {
      this.scene.tweens.killTweensOf(a)
      a.destroy()
    }
    for (const [k, v] of this.claims) if (v === 'demo') this.claims.delete(k)
    this.mode = mode
    if (mode === 1) {
      for (const [i, [x, y, flip]] of [
        [355, 516, 0],
        [389, 602, 0],
        [504, 635, 1],
        [608, 615, 1],
        [418, 413, 0],
        [596, 446, 1],
      ].entries()) {
        const id = 'stool-' + i
        if (i === 2 || this.claims.has(id)) continue
        const a = this.actor(x!, y!)
          .setFrame(i >= 4 ? 'front0' : 'side0')
          .setFlipX(!!flip)
        if (i < 4) this.claims.set(id, 'demo')
        const destY = y! + (i < 4 ? 14 : 0)
        const destX = x!
        a.x += i === 0 || i === 1 || i === 4 ? -56 : 58
        this.scene.tweens.add({
          targets: a,
          x: destX,
          y: destY,
          duration: 650 + i * 110,
          onUpdate: () => a.setFrame('side' + (Math.floor(this.elapsed * 8) % 4)),
          onComplete: () => {
            a.setFrame(i < 4 ? 'side0' : 'front0')
            if (i < 4) a.setCrop(0, 0, 92, 127)
          },
        })
        this.actors.push(a)
      }
    }
    if (mode === 2) for (const [x, y] of training) this.actors.push(this.actor(x, y).setFlipX(x > 1113))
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
  private stepAnimals(dt: number) {
    for (const a of this.animals) {
      const s = a.sprite,
        p = pens[a.pen]!,
        b = p.box,
        i = a.index,
        feeding = this.action?.action === 'feed' && this.action.uid === (a.pen ? 'rabbits' : 'hens')
      const close = distance(s, this.feet) < 86
      if (feeding) {
        a.x = p.feed[0]! + (i - 1) * 26
        a.y = p.feed[1]! + i * 5
        a.next = this.elapsed + 0.6
      } else if (this.elapsed > a.next) {
        a.x = b.x + ((i + Math.random()) * b.width) / p.frames.length
        a.y = b.y + Math.random() * b.height
        if (close) a.x = b.x + Math.random() * b.width * 0.4
        a.next = this.elapsed + 2 + Math.random() * 3
      }
      const dx = a.x - s.x,
        dy = a.y - s.y,
        d = Math.hypot(dx, dy),
        stride = Math.min(1, (dt * (close ? 58 : 32)) / Math.max(0.1, d))
      if (Math.abs(dx) > 1) s.setFlipX(dx > 0)
      s.x += dx * stride
      s.y += dy * stride
      const phase = this.elapsed * (6 + i * 0.7) + i * 2.1
      s.setDepth(s.y).setAngle(
        (s.flipX ? 1 : -1) * (d > 2 ? Math.sin(phase * 2) * 4 : Math.max(0, Math.sin(phase)) * 16),
      )
      s.setOrigin(0.5, 1 + (a.pen && d > 2 ? 0.12 * Math.abs(Math.sin(phase)) : 0))
    }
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
    this.flame?.setAlpha(0.21 + 0.1 * Math.sin(this.elapsed * 14))
    if (this.isYard) {
      this.stepAnimals(dt)
      this.tools
        .get('bucket')!
        .setPosition(k === 'water' ? 822 : 899, k === 'water' ? 549 - 36 * motion : 584)
      this.tools
        .get('lever')!
        .setVisible(k === 'grind')
        .setAngle(k === 'grind' ? 65 * Math.sin(t * 4) : 0)
      this.tools
        .get('axe')!
        .setPosition(k === 'chop' ? 1417 : 1433, k === 'chop' ? 386 : 375)
        .setAngle(k === 'chop' ? 115 * motion : 0)
      for (const [i, a] of this.actors.entries()) {
        if (!i) continue
        if (this.mode === 2)
          a.setFrame(
            (a.y > 560 ? 'back' : 'front') + Math.floor((this.elapsed * 2.6 + i * 0.76) % 4),
          ).setAngle(Math.sin(this.elapsed * 3 + i) * 5)
      }
      const target = this.actors[0]!
      target
        .setFrame((this.reversed ? 'back' : 'front') + (Math.floor(this.elapsed * 3) % 4))
        .setAngle(Math.sin(this.elapsed * 3) * 5)
      const visible = sight(this.feet, target, sightWalls, 420, this.reversed)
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
        for (const b of [ring, ...pens.map((p) => p.box)]) pen.strokeRect(b.x, b.y, b.width, b.height)
        for (const [x, y] of training) pen.strokeCircle(x, y, 14)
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
      el.dataset.animals = String(this.animals.length)
      el.dataset.claims = String(this.claims.size)
      el.dataset.extra =
        '\n' +
        this.area.targets
          .map((t) => t.connection)
          .filter(Boolean)
          .join(' ') +
        '  占用 ' +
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
