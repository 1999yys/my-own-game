import type Phaser from 'phaser'
import type { Area } from '../MapLoader'
import { CameraController } from '../CameraController'
import { panel } from './Panel'
import { conditions, enter, reason, session } from './State'
import { sound } from './Audio'
import { seats } from './Seats'

export function preloadRoof(scene: Phaser.Scene, id: string) {
  for (const key of id === 'gallery' ? ['doorart'] : id === 'roof' ? ['air', 'poses'] : []) {
    if (!scene.textures.exists(key)) scene.load.image(key, '/inn/roof/' + key + '.png')
  }
}
function frame(
  scene: Phaser.Scene,
  key: string,
  name: string,
  x: number,
  y: number,
  w: number,
  h: number,
) {
  const t = scene.textures.get(key)
  if (!t.has(name)) t.add(name, 0, x, y, w, h)
}
export function corridor(scene: Phaser.Scene, a: Area) {
  if (!['gallery', 'kitchen'].includes(a.key)) return
  const ui = panel(scene, a.key, () => {})
  const door = a.targets.find((t) => t.connection === 'C08')
  let gate: Phaser.GameObjects.Image | undefined
  if (door) {
    frame(scene, 'doorart', 'closed', 48, 8, 541, 1240)
    frame(scene, 'doorart', 'open', 663, 8, 541, 1240)
    gate = scene.add
      .image(door.stand.x, door.y + door.height, 'doorart', 'closed')
      .setOrigin(0.5, 1)
      .setScale(0.347)
      .setDepth(10)
  }
  return {
    gate: ui.gate,
    update(uid?: string) {
      ui.tick(uid === 'ridge-door' || uid === 'fire' || uid === 'cut')
      const name = session.state.people.length ? 'open' : 'closed'
      if (gate && gate.frame.name !== name) gate.setFrame(name)
    },
  }
}
export function mountRoof(scene: Phaser.Scene, a: Area, ground: string, rehearsal?: (scene: Phaser.Scene, leave: () => void, back: () => void) => Pick<ReturnType<typeof panel>, 'bar'|'end'|'tick'>) {
  const exit = a.targets.find((t) => t.connection === 'C08')!
  if (exit.kind !== 'door') throw Error('C08')
  const back = () => scene.scene.restart({ key: exit.to, entry: exit.entry })
  if (reason(session.state)) {
    back()
    return
  }
  document.body.classList.add('ridge')
  const camera = new CameraController(scene, a, { x: a.width / 2, y: a.height / 2 })
  scene.add.image(0, 0, ground).setOrigin(0)
  const air = (n: string, x: number, y: number, w: number, h: number) => {
    frame(scene, 'air', n, x, y, w, h)
    return scene.add.image(0, 0, 'air', n)
  }
  const cloud = air('mist', 0, 0, 804, 428).setScale(0.68).setAlpha(0.13)
  const vapor = air('vapor', 848, 0, 824, 428).setScale(0.51).setAlpha(0.095)
  const bamboo = air('leaf', 0, 482, 800, 459).setOrigin(0, 0.1).setPosition(-25, 280).setScale(0.42)
  const food = air('food', 1110, 625, 280, 195).setPosition(830, 509).setScale(0.19)
  const shade = scene.add.rectangle(836, 470, 1672, 941, 0x071533, 0.02)
  const actors = seats(scene, a.entries.get('spawn')!)
  let leaving = false
  function leave(together = false, msg = '') {
    if (leaving) return
    leaving = true
    ui.end(msg)
    session.state.met ||= session.state.people.includes('阿禾')
    const clearGuests = () => {
      if (!together && !msg) return
      session.state.people = []
      session.state.invited = false
      session.state.shared = false
      session.save()
    }
    session.save()
    scene.time.delayedCall(msg ? 2100 : 0, () => {
      quiet?.()
      scene.cameras.main.fadeOut(320, 12, 20, 29)
      scene.time.delayedCall(340, () => {
        clearGuests()
        back()
      })
    })
  }
  const ui = rehearsal?.(scene, () => leave(), () => scene.scene.restart({key:'street'})) ?? panel(scene, 'roof', leave)
  const quiet = sound(scene, ui.bar)
  scene.cameras.main.fadeIn(420, 12, 20, 29)
  const key = (e: KeyboardEvent) => {
    if (e.repeat) return
    if (e.code === 'Escape') leave()
    if (import.meta.env.DEV && e.code === 'F3') {
      e.preventDefault()
      scene.registry.set('debug', !scene.registry.get('debug'))
    }
  }
  window.addEventListener('keydown', key)
  let time = 0
  const tick = (_: number, ms: number) => {
    time += ms / 1000
    const s = session.state
    camera.update(ms / 1000)
    cloud.setPosition(440 + Math.sin(time * 0.017) * 280, 227)
    vapor.setPosition(1210 - Math.sin(time * 0.021) * 230, 188)
    bamboo.angle = Math.sin(time * 0.84) * 0.85
    shade.alpha = s.minute >= 1440 ? 0.16 : 0.02
    food.visible = s.shared && s.people.includes(s.sharedWith)
    actors(time, ms, ['我', ...s.people])
    if (!leaving) {
      ui.tick(true)
      const msg = conditions(s)
      if (msg) leave(true, msg)
    }
  }
  enter(session.state)
  session.save()
  scene.events.on('update', tick)
  scene.events.once('shutdown', () => {
    scene.events.off('update', tick)
    camera.destroy()
    window.removeEventListener('keydown', key)
    document.body.classList.remove('ridge')
  })
}
