import Phaser from 'phaser'
import type { Area } from './MapLoader'
import { MovementSystem } from './MovementSystem'
import { CameraController } from './CameraController'
import { InputController } from './InputController'
import { InteractionSystem } from './InteractionSystem'
import { Player } from './Player'
import { Hud } from './Hud'
import { scenery, lampKey } from './Scenery'
import { SceneAssets } from './SceneAssets'

type Arrival = { key: string; entry?: string }

export class TownScene extends Phaser.Scene {
  private readonly assets = new SceneAssets()
  private readonly player = new Player()
  private area!: Area
  constructor() {
    super('town')
  }
  init({ key }: Arrival) {
    const maps: Map<string, Area> = this.registry.get('areas')
    const area = maps.get(key)
    if (!area) throw new Error('找不到场景 ' + key)
    this.area = area
  }
  preload() {
    this.assets.preload(this, this.area)
  }
  create({ entry = 'spawn' }: Arrival) {
    const loading = document.getElementById('loading')!
    try {
      this.mount(this.area, entry)
      loading.hidden = true
    } catch (error) {
      loading.hidden = false
      loading.textContent = '场景载入失败 · ' + String(error)
      throw error
    }
  }
  private mount(area: Area, entry: string) {
    const spawn = area.entries.get(entry)
    if (!spawn) throw new Error('缺少入口 ' + area.key + '/' + entry)
    const movement = new MovementSystem(area, spawn)
    const interaction = new InteractionSystem(area, movement)
    const world = scenery(this, area, movement.position, this.assets.enter(this, area))
    const camera = new CameraController(this, area, movement.position)
    this.player.attach(this, movement.position, area.player)

    let leaving = false
    const change = (key: string, entry = 'spawn') => {
      if (leaving) return
      leaving = true
      this.scene.restart({ key, entry })
    }
    const use = () => {
      const target = interaction.nearby()
      if (leaving || !target) return
      movement.cancel()
      if (target.kind === 'door') change(target.to, target.entry)
      else if (target.kind === 'inspect') hud.notice(target.detail)
      else {
        const key = lampKey(area, target.uid)
        const lit = !this.registry.get(key)
        this.registry.set(key, lit)
        world.lamps.get(target.uid)?.(lit)
        hud.notice(lit ? '花灯已点亮' : '花灯已熄灭')
      }
    }
    const hud = new Hud(this, area, movement, use, change, this.assets.size)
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
      this.player.sync(movement.position, world.occluder())
      camera.update(dt)
      hud.update(interaction.nearby())
    }
    this.events.on(Phaser.Scenes.Events.UPDATE, tick)
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.events.off(Phaser.Scenes.Events.UPDATE, tick)
      controls.destroy()
      camera.destroy()
      hud.destroy()
      this.input.setDefaultCursor('default')
    })
  }
}
