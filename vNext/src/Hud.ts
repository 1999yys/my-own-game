import Phaser from 'phaser'
import type { Area, Target } from './MapLoader'
import type { MovementSystem } from './MovementSystem'

export class Hud {
  private readonly use = document.querySelector<HTMLButtonElement>('#use')!
  private readonly action = this.use.querySelector('span')!
  private readonly msg = document.querySelector<HTMLOutputElement>('#message')!
  private readonly toggle = document.querySelector<HTMLButtonElement>('#debug')!
  private readonly metrics = document.querySelector<HTMLPreElement>('#metrics')!
  private readonly shapes: Phaser.GameObjects.Graphics
  private timer = 0
  constructor(
    private scene: Phaser.Scene,
    private area: Area,
    private movement: MovementSystem,
    use: () => void,
  ) {
    this.shapes = scene.add.graphics().setDepth(999)
    document.querySelector('#place')!.textContent =
      area.key === 'street' ? '灯市街 · 客栈前' : '同福客栈 · 大堂'
    this.use.onclick = use
    this.toggle.hidden = !import.meta.env.DEV
    this.toggle.onclick = () => this.debug()
    this.syncDebug()
  }
  private syncDebug() {
    const active = Boolean(this.scene.registry.get('debug'))
    this.toggle.setAttribute('aria-pressed', String(active))
    this.metrics.hidden = !active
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
  update(target: Target | undefined) {
    this.use.hidden = !target
    if (target) {
      const label =
        target.kind === 'lamp'
          ? this.scene.registry.get('lit')
            ? '熄灭花灯'
            : '点亮花灯'
          : target.kind === 'inspect'
            ? '查看' + target.name
            : target.to === 'room'
              ? '进入同福客栈'
              : '返回灯市街'
      if (this.action.textContent !== label) this.action.textContent = label
    }
    if (!import.meta.env.DEV || this.metrics.hidden) return
    const pen = this.shapes.clear(),
      p = this.movement.position,
      c = this.scene.cameras.main
    pen.lineStyle(2, 0x65ffe1)
    for (const f of this.area.floors) pen.strokeRect(f.x, f.y, f.width, f.height)
    pen.fillStyle(0xd82b35, 0.55)
    for (const w of this.area.walls) pen.fillRect(w.x, w.y, w.width, w.height)
    pen.lineStyle(2, 0xffdc72)
    for (const t of this.area.targets) {
      pen.strokeRect(t.x, t.y, t.width, t.height)
      for (const stand of t.stands) pen.strokeCircle(stand.x, stand.y, 7)
    }
    pen.lineStyle(3, 0x00ffe6).strokeCircle(p.x, p.y, 12)
    if (this.movement.path.length) pen.strokePoints([p, ...this.movement.path])
    const el = this.scene.game.canvas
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
      '青 通行   红 占地   金 热区 / 站位',
    ]
    this.metrics.textContent = lines.join('\n')
  }
  destroy() {
    clearTimeout(this.timer)
    this.use.onclick = this.toggle.onclick = null
    this.msg.hidden = this.use.hidden = this.metrics.hidden = true
  }
}
