import Phaser from 'phaser'
import type { Point } from './MapLoader'

interface Actions {
  click: (p: Point) => void
  hover: (p: Point) => void
  use: () => void
  debug: () => void
  interrupt: () => void
}
export class InputController {
  private keys = new Set<string>()
  private onKeyDown = (e: KeyboardEvent) => {
    if (e.code === 'F3' && !import.meta.env.DEV) return
    if (e.target instanceof HTMLSelectElement && e.code !== 'F3') return
    if (e.ctrlKey || e.metaKey || e.altKey) return
    if (['ArrowUp', 'ArrowLeft', 'ArrowRight', 'ArrowDown', 'F3'].includes(e.code)) e.preventDefault()
    if (!e.repeat && /^(Key[WASD]|Arrow(Left|Right|Up|Down))$/.test(e.code)) this.actions.interrupt()
    this.keys.add(e.code)
    if (!e.repeat && e.code === 'KeyE') this.actions.use()
    if (!e.repeat && e.code === 'F3' && import.meta.env.DEV) this.actions.debug()
  }
  private onKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code)
  }
  private clear = () => {
    this.keys.clear()
  }
  private world = (p: Phaser.Input.Pointer) => this.scene.cameras.main.getWorldPoint(p.x, p.y)
  private down = (p: Phaser.Input.Pointer) => {
    if (p.leftButtonDown()) this.actions.click(this.world(p))
  }
  private move = (p: Phaser.Input.Pointer) => this.actions.hover(this.world(p))
  private abort = new AbortController()
  constructor(
    private scene: Phaser.Scene,
    private actions: Actions,
  ) {
    const signal = this.abort.signal
    window.addEventListener('keydown', this.onKeyDown, { signal })
    window.addEventListener('keyup', this.onKeyUp, { signal })
    window.addEventListener('blur', this.clear, { signal })
    document.addEventListener('visibilitychange', this.clear, { signal })
    scene.input.on('pointerdown', this.down)
    scene.input.on('pointermove', this.move)
  }
  axis() {
    const held = (key: string, arrow: string) =>
      Number(this.keys.has('Key' + key) || this.keys.has('Arrow' + arrow))
    return { x: held('D', 'Right') - held('A', 'Left'), y: held('S', 'Down') - held('W', 'Up') }
  }
  destroy() {
    this.abort.abort()
    this.scene.input.off('pointerdown', this.down)
    this.scene.input.off('pointermove', this.move)
  }
}
