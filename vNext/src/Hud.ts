import Phaser from 'phaser'
import type { Area, Target } from './MapLoader'
import { lampKey } from './Scenery'
import { catalog } from './scenes'
import type { MovementSystem } from './MovementSystem'

export class Hud {
  private readonly use = document.querySelector<HTMLButtonElement>('#use')!
  private readonly action = this.use.querySelector('span')!
  private readonly msg = document.querySelector<HTMLOutputElement>('#message')!
  private readonly toggle = document.querySelector<HTMLButtonElement>('#debug')!
  private readonly metrics = document.querySelector<HTMLPreElement>('#metrics')!
  private readonly shapes: Phaser.GameObjects.Graphics
  private timer = 0
  private picker?: HTMLSelectElement
  private stats = ''
  private nextStats = 0
  private labels: Phaser.GameObjects.Text[] = []
  private layer = 0
  private readonly cycle = (e: KeyboardEvent) => {
    if (this.metrics.hidden || e.repeat || e.code !== 'KeyP' || e.ctrlKey || e.altKey || e.metaKey)
      return
    this.layer = (this.layer + 1) % 3
    this.refreshLabels()
  }
  private refreshLabels() {
    for (const text of this.labels) text.destroy()
    this.labels = []
    if (!this.layer || this.metrics.hidden) return
    const mark = (p: { x: number; y: number }, text: string) => {
      this.labels.push(
        this.scene.add
          .text(p.x, p.y, text, {
            fontSize: '15px',
            color: '#f9e1a5',
            backgroundColor: '#152628df',
            padding: { x: 3, y: 2 },
          })
          .setDepth(2800),
      )
    }
    if (this.layer === 1) {
      for (const t of this.area.targets) mark(t, [t.connection, t.uid].filter(Boolean).join(' '))
      for (const [id, p] of this.area.entries) mark(p, '→ ' + id)
    } else {
      for (const [uid, p] of this.area.life.groups) mark(p, uid)
      for (const { role, point } of this.area.life.points) mark(point, role)
    }
  }
  constructor(
    private scene: Phaser.Scene,
    private area: Area,
    private movement: MovementSystem,
    use: () => void,
    change: (id: string) => void,
    private cacheCount: number,
  ) {
    this.shapes = scene.add.graphics().setDepth(area.height + 1000)
    document.querySelector('#location strong')!.textContent = area.region
    document.querySelector('#place')!.textContent = area.name
    if (import.meta.env.DEV) {
      window.addEventListener('keydown', this.cycle)
      const picker = (this.picker = document.createElement('select'))
      picker.id = 'scene-picker'
      picker.setAttribute('aria-label', '调试切换场景')
      for (const spec of catalog.values())
        if (spec.id !== 'roof') picker.add(new Option(spec.name, spec.id))
      picker.value = area.key
      picker.onchange = () => {
        picker.blur()
        change(picker.value)
      }
      this.toggle.before(picker)
    }
    this.use.onclick = use
    this.toggle.hidden = !import.meta.env.DEV
    this.toggle.onclick = () => this.debug()
    this.syncDebug()
  }
  private syncDebug() {
    const active = Boolean(this.scene.registry.get('debug'))
    this.toggle.setAttribute('aria-pressed', String(active))
    this.metrics.hidden = !active
    if (this.picker) this.picker.hidden = !active
    if (!active) delete this.metrics.dataset.stats
    this.nextStats = 0
    this.refreshLabels()
    this.shapes.clear()
  }
  debug() {
    if (!import.meta.env.DEV) return
    this.scene.registry.set('debug', !this.scene.registry.get('debug'))
    this.syncDebug()
  }
  notice(text: string) {
    this.msg.hidden = false
    this.msg.textContent = text
    clearTimeout(this.timer)
    this.timer = window.setTimeout(() => (this.msg.hidden = true), 2400)
  }
  update(
    target: Target | undefined,
    seated: boolean,
    active: string | undefined,
    sleeping: boolean,
    clean: boolean,
    actionLabel?: string,
  ) {
    this.use.hidden = !target
    if (target) {
      const label = actionLabel ?? (active
        ? target.action === 'sit'
          ? '起身'
          : '结束' + target.name
        : sleeping && target.kind === 'seat'
          ? '夜铺 · 休息中'
          : target.kind === 'seat'
            ? seated
              ? '起身'
              : '在长桌坐下'
            : target.kind === 'lamp'
              ? this.scene.registry.get(lampKey(this.area, target.uid))
                ? '熄灭花灯'
                : '点亮花灯'
              : target.kind === 'inspect'
                ? target.action
                  ? target.name
                  : '查看' + target.name
                : target.label)
      if (this.action.textContent !== label) this.action.textContent = label
    }
    if (!import.meta.env.DEV || this.metrics.hidden) return
    this.metrics.style.visibility = clean ? 'hidden' : ''
    this.shapes.setVisible(!clean)
    for (const label of this.labels) label.setVisible(!clean)
    const pen = this.shapes.clear(),
      p = this.movement.position,
      c = this.scene.cameras.main
    pen.lineStyle(2, 0x65ffe1)
    for (const f of this.area.floors) pen.strokeRect(f.x, f.y, f.width, f.height)
    pen.fillStyle(0xd82b35, 0.55)
    for (const w of this.area.walls) pen.fillRect(w.x, w.y, w.width, w.height)
    pen.lineStyle(1, 0x99edff)
    for (const item of this.area.art) {
      pen.lineBetween(item.x - 5, item.y, item.x + 5, item.y)
      pen.lineBetween(item.x, item.y - 5, item.x, item.y + 5)
    }
    pen.lineStyle(2, 0xdba3ff)
    for (const npc of this.area.npcs) {
      const r = npc.zone
      pen.strokeRect(r.x, r.y, r.width, r.height)
      pen.strokeCircle(npc.spawn.x, npc.spawn.y, 8)
    }
    pen.lineStyle(3, 0xff994d)
    for (const point of this.area.entries.values()) pen.strokeCircle(point.x, point.y, 10)
    for (const t of this.area.targets) {
      pen.lineStyle(2, t.kind === 'door' ? 0xff994d : 0xffdc72)
      pen.strokeRect(t.x, t.y, t.width, t.height)
      for (const stand of t.stands) pen.strokeCircle(stand.x, stand.y, 7)
    }
    if (this.layer === 2) {
      pen.fillStyle(0xb172fc, 0.4)
      for (const r of this.area.life.walls) pen.fillRect(r.x, r.y, r.width, r.height)
      pen.lineStyle(2, 0x62fbd8)
      for (const { point } of this.area.life.points) pen.strokeCircle(point.x, point.y, 5)
      for (const [uid, root] of this.area.life.groups) {
        pen.strokeCircle(root.x, root.y, 9)
        for (const a of this.area.life.points)
          if (a.uid === uid) pen.lineBetween(root.x, root.y, a.point.x, a.point.y)
      }
      for (const { box } of this.area.life.pens) pen.strokeRect(box.x, box.y, box.width, box.height)
    }
    pen.lineStyle(3, 0x00ffe6).strokeCircle(p.x, p.y, 12)
    if (this.movement.path.length) pen.strokePoints([p, ...this.movement.path])
    const el = this.scene.game.canvas
    if (this.scene.time.now >= this.nextStats) {
      const s = this.scene
      const info = {
        area: this.area.key,
        objects: s.children.length,
        npcs: s.children.list.filter((item) => item.name.startsWith('npc:')).length,
        textures: s.textures.getTextureKeys().length,
        cached: this.cacheCount,
        audio: s.cache.audio.getKeys().length,
        sounds: s.sound.getAll('').length,
        playing: s.sound.getAllPlaying().length,
        tweens: s.tweens.getTweens().length,
        updates: s.events.listenerCount('update'),
        pointers: s.input.listenerCount('pointerdown'),
      }
      this.metrics.dataset.stats = JSON.stringify(info)
      this.stats =
        '对象 ' +
        info.objects +
        '  NPC ' +
        info.npcs +
        '  动画 ' +
        info.tweens +
        '\n纹理 ' +
        info.textures +
        '  缓存 ' +
        info.cached +
        '  声音 ' +
        info.sounds
      this.nextStats = s.time.now + 250
    }
    const lines = [
      this.area.key + '   ' + (this.scene.registry.get('online') ? 'SQLite ✓' : 'API …'),
      'CSS ' + el.clientWidth + '×' + el.clientHeight + '   DPR ' + devicePixelRatio,
      'BUF ' + el.width + '×' + el.height + '   ×' + c.zoom.toFixed(2),
      'XY  ' +
        p.x.toFixed(1) +
        ' / ' +
        p.y.toFixed(1) +
        '   ' +
        Math.round(this.scene.game.loop.actualFps) +
        ' FPS',
      'CAM ' + c.midPoint.x.toFixed(1) + ' / ' + c.midPoint.y.toFixed(1),
      this.stats,
      '青 通行 / 路径  红 占地  金 热区',
      '橙 门 / 落点  紫 居民  ＋ 锚点',
    ]
    const pointer = this.scene.input.activePointer
    const cursor = c.getWorldPoint(pointer.x, pointer.y)
    const item = this.area.art.find(
      (a) =>
        a.npcId &&
        Math.abs(cursor.x - a.x) <= a.width / 2 &&
        cursor.y <= a.y &&
        cursor.y >= a.y - a.height,
    )
    if (item) lines.push(item.npcId + '  ' + item.x.toFixed(1) + ' / ' + item.y.toFixed(1))
    else lines.push('鼠标 ' + cursor.x.toFixed(1) + ' / ' + cursor.y.toFixed(1))
    const message = lines.join('\n') + (this.metrics.dataset.extra ?? '')
    if (this.metrics.textContent !== message) this.metrics.textContent = message
  }
  destroy() {
    window.removeEventListener('keydown', this.cycle)
    clearTimeout(this.timer)
    this.picker?.remove()
    delete this.metrics.dataset.stats
    this.metrics.textContent = ''
    this.use.onclick = this.toggle.onclick = null
    this.msg.hidden = this.use.hidden = this.metrics.hidden = true
  }
}
