import {tripView} from '../test-scenes/r09/trip-view'
import { trafficArea, trafficLab } from '../test-scenes/r09/traffic-view'
import { components } from '../test-scenes/r09/lab'
import {junction,preload as prepareRoad} from '../test-scenes/r08d/view'
import { road } from '../test-scenes/r08/road'
import { visit } from '../test-scenes/r07/visit'
import { home } from '../test-scenes/r06/home'
import { seatLab } from '../test-scenes/r02/e1/SeatLab'
import { mountRoof, preloadRoof, corridor } from './roof/View'
import { Life } from './Life'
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
  private arrival='spawn'
  init({ key,entry='spawn' }: Arrival) {
    this.arrival=entry
    const maps: Map<string, Area> = this.registry.get('areas')
    const area = maps.get(key)
    if (!area) throw new Error('找不到场景 ' + key)
    this.area = area
  }
  preload() {
    if(import.meta.env.DEV && this.area.key==='r08-junction')prepareRoad(this,this.area.entries.get(this.arrival)!)
    this.assets.preload(this, this.area)
    preloadRoof(this, this.area.key)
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
    const lab = import.meta.env.DEV ? (area.key === 'r02-home' ? home(this,area) : visit(this,area)) : undefined
    const f4: ReturnType<typeof import('../test-scenes/r09/f4-view').experiment> | undefined =
      import.meta.env.DEV ? this.registry.get('f4') : undefined
    const source = area
    if (f4 && area.key === 'street') area = f4.street(area)
    if (lab) area = lab.area
    const journey = import.meta.env.DEV && new URLSearchParams(location.search).has('d24') && ['r08-junction','r08-inside'].includes(area.key)
    const spawn = journey && area.key==='r08-inside'?{x:851,y:742,face:'back'}:journey && entry==='porch'?{x:2240,y:532,face:'front'}:area.entries.get(entry)
    if (!spawn) throw new Error('缺少入口 ' + area.key + '/' + entry)
    if (area.key === 'roof') return mountRoof(this, area, this.assets.enter(this, area).ground, f4?.roof)
    const street = import.meta.env.DEV && area.key === 'r08-road' ? road(this, area) : import.meta.env.DEV && area.key==='r08-junction' ? junction(this,area,spawn) : undefined
    if (street) area = street.area
    const traffic = import.meta.env.DEV && area.key === 'r04-mills' && /\b(d13|d24)\b/.test(location.search)
    if (traffic) area = trafficArea(area)
    const movement = street?.movement ?? new MovementSystem(area, spawn)
    const interaction = new InteractionSystem(area, movement)
    const pack = this.assets.enter(this, source, !!street)
    const world = street?.mount(pack) ?? scenery(this, area, movement.position, pack)
    if (import.meta.env.DEV && area.key.startsWith('r02-')) {
      const images = this.children.list.filter((s): s is Phaser.GameObjects.Image =>
        s instanceof Phaser.GameObjects.Image)
      const apply = (on: boolean) => {
        for (const sprite of images) {
          if (sprite.name.startsWith('sun-') || sprite.name.endsWith('-lit')) sprite.setVisible(on)
          if (sprite.name.endsWith('-base')) sprite.setVisible(!on)
        }
      }
      let lit = true
      apply(lit)
      const toggle = (e: KeyboardEvent) => {
        if (e.code === 'KeyL' && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey) apply(lit = !lit)
      }
      window.addEventListener('keydown', toggle)
      this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => window.removeEventListener('keydown', toggle))
    }
    const camera = new CameraController(this, area, movement.position)
    const walker = this.player.attach(this, movement.position, area.player, spawn.face)

    const sample = import.meta.env.DEV ? components(this, area.key, walker, movement, area.player.stepLength) : undefined
    const preview = import.meta.env.DEV && area.key.startsWith('r02-e1-')
      ? seatLab(this, area, pack.pages, walker)
      : undefined
    const room = lab?.mount(movement,pack.pages,interaction)
    let seated = false
    let approachingSeat = false
    let leaving = false
    const change = (key: string, entry = 'spawn') => {
      if (leaving) return
      leaving = true
      this.scene.restart({ key, entry })
    }
    const trip = journey ? tripView(this,area,movement) : undefined
    const crowd = traffic ? trafficLab(this, area, movement, walker) : undefined
    const chat = area.key === 'street' ? f4?.mount(this, area, movement, change) : undefined
    const night = corridor(this, area)
    const use = () => {
      const target = interaction.nearby()
      if (chat?.use(target)) return
      if (crowd) return crowd.use(target)
      if (room?.use()) return
      if (room && target) interaction.release()
      if (leaving || !target) return
      if (life.active) {
        life.cancel()
        return
      }
      if (target.action) {
        if (movement.go(target.stand)) life.request(target)
        return
      }
      movement.cancel()
      if (target.kind === 'seat') {
        if (life.sleeping) return hud.notice('桌上已经铺好被褥。')
        if (
          !seated &&
          Math.hypot(target.stand.x - movement.position.x, target.stand.y - movement.position.y) > 2
        ) {
          approachingSeat = movement.go(target.stand)
          return
        }
        seated = !seated
      } else if (target.kind === 'door') {
        if (trip?.yieldDoor()) return hud.notice('请稍让开，等里面的人出来再按 E')
        if (target.connection === 'C08' && !night?.gate()) return
        if (target.private && !(import.meta.env.DEV && this.registry.get('debug')))
          hud.notice('轻叩门扉，屋内无人应答。')
        else if (target.reserved) hud.notice(target.label)
        else change(target.to, target.entry)
      } else if (target.kind === 'inspect') hud.notice(target.detail)
      else {
        const key = lampKey(area, target.uid)
        const lit = !this.registry.get(key)
        this.registry.set(key, lit)
        world.lamps.get(target.uid)?.(lit)
        hud.notice(lit ? '花灯已点亮' : '花灯已熄灭')
      }
    }
    const hud = new Hud(this, area, movement, use, change, this.assets.size)
    const life = new Life(this, area, movement.position, pack, (s) => hud.notice(s))
    const controls = new InputController(this, {
      click: (p) => {
        chat?.close()
        trip?.manual()
        if (crowd) return crowd.click(p, interaction.hit(p))
        if(room?.click(p))return
        if (life.occupied(interaction.hit(p))) return hud.notice('这个位置已经有人了')
        if (interaction.click(p)) {
          seated = approachingSeat = false
          life.cancel()
          const hit = interaction.hit(p)
          if (hit?.action) life.request(hit)
        } else hud.notice('请点选街面或入口')
      },
      hover: (p) => this.input.setDefaultCursor(interaction.hit(p) ? 'pointer' : 'default'),
      use,
      debug: () => hud.debug(),
      interrupt: () => {
        chat?.close()
        trip?.manual()
        crowd?.cancel()
        room?.interrupt()
        life.cancel()
        movement.cancel()
        interaction.release()
        seated = approachingSeat = false
      },
    })
    const tick = (_time: number, delta: number) => {
      const dt = Math.min(0.05, delta / 1000)
      const axis = room?.paused ? {x:0,y:0} : controls.axis()
      if (axis.x || axis.y) {
        trip?.manual()
        crowd?.cancel()
        room?.interrupt()
        seated = approachingSeat = false
        life.cancel()
        interaction.release()
      }
      movement.update(dt, axis)
      trip?.tick(dt)
      if (crowd) seated = crowd.tick(dt)
      if (approachingSeat && !movement.path.length) {
        approachingSeat = false
        seated = interaction.nearby()?.kind === 'seat'
      }
      const pose = life.update(dt, !!movement.path.length)
      if (life.sleeping) seated = approachingSeat = false
      if (!preview || !seated) this.player.sync(movement.position, world.occluder(), seated, pose)
      crowd?.drawPlayer(seated)
      sample?.()
      camera.update(dt)
      street?.update()
      night?.update(interaction.nearby()?.uid)
      const target = interaction.nearby()
      const label = chat?.tick(target) ?? crowd?.label() ?? preview?.(target, seated, dt)
      hud.update(target, seated, life.active, life.sleeping, life.cleanPreview, label)
      room?.tick()
    }
    this.events.on(Phaser.Scenes.Events.UPDATE, tick)
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.events.off(Phaser.Scenes.Events.UPDATE, tick)
      life.cancel()
      crowd?.destroy()
      controls.destroy()
      camera.destroy()
      hud.destroy()
      this.input.setDefaultCursor('default')
    })
  }
}
