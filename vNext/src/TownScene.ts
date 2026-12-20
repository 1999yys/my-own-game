import Phaser from 'phaser'
import type { Area, MapKey } from './MapLoader'
import { MovementSystem } from './MovementSystem'
import { CameraController } from './CameraController'
import { InputController } from './InputController'
import { InteractionSystem } from './InteractionSystem'
import { Player } from './Player'
import { Hud } from './Hud'
import { scenery } from './Scenery'

export class TownScene extends Phaser.Scene {
  constructor() {
    super('town')
  }
  create({ key, returning }: { key: MapKey; returning?: boolean }) {
    const area: Area = this.registry.get(key)
    const stand = area.targets.find((t) => t.kind === 'door')?.stand
    const movement = new MovementSystem(
      area,
      returning && stand ? { x: stand.x, y: stand.y + 48 } : area.spawn,
    )
    const interaction = new InteractionSystem(area, movement)
    const street = scenery(this, area, movement.position)
    const player = new Player(this, movement.position, area.key === 'street')
    const camera = new CameraController(this, area, movement.position)
    const use = () => {
      const target = interaction.nearby()
      if (!target) return
      movement.cancel()
      if (target.kind === 'door') {
        this.scene.restart({ key: target.to, returning: target.to === 'street' })
      } else if (target.kind === 'inspect') {
        hud.notice(target.detail)
      } else {
        const lit = !this.registry.get('lit')
        this.registry.set('lit', lit)
        street?.light(lit)
        hud.notice(lit ? '花灯已点亮' : '花灯已熄灭')
      }
    }
    const hud = new Hud(this, area, movement, use)
    const controls = new InputController(this, {
      click: (p) => {
        if (!interaction.click(p)) hud.notice('请点选街面或入口')
      },
      hover: (p) => this.input.setDefaultCursor(interaction.hit(p) ? 'pointer' : 'default'),
      use,
      debug: () => hud.debug(),
    })
    const tick = (_time: number, delta: number) => {
      const dt = Math.min(0.05, delta / 1000)
      const axis = controls.axis()
      if (axis.x || axis.y) interaction.release()
      movement.update(dt, axis)
      player.sync(movement.position, street?.occluder())
      camera.update(dt)
      hud.update(interaction.nearby())
    }
    this.events.on(Phaser.Scenes.Events.UPDATE, tick)
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.events.off(Phaser.Scenes.Events.UPDATE, tick)
      controls.destroy()
      camera.destroy()
      hud.destroy()
      this.game.canvas.style.cursor = 'default'
    })
  }
}
