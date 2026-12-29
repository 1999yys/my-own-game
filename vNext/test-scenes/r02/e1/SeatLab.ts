import Phaser from 'phaser'
import type { Area, Target } from '../../../src/MapLoader'
import { actors, chairs, layout, poses, teaEnd, teaFrame, traySize } from './layout'

// One occupied seat. C substitutes a static model in the same slot, never a second NPC.
export function seatLab(
  scene: Phaser.Scene,
  area: Area,
  pages: Map<string, string>,
  walker: Phaser.GameObjects.Image[],
) {
  const art = scene.children.list.filter(
    (s): s is Phaser.GameObjects.Image => s instanceof Phaser.GameObjects.Image,
  )
  const table = art.find((s) => s.name === 'table')
  const tray = art.find((s) => s.name === 'tea')
  // Preserve one sampling position for the pot and right cup, even through stand-up.
  const setTray = (() => {
    if (!tray || !table) return undefined
    tray.setVisible(false)
    const w = traySize[0]!,
      h = traySize[1]!
    const x = table.x - w / 2,
      y = table.y - 78 - h
    const shade = scene.add.ellipse(table.x, table.y - 82, 94, 10, 0x341806, 0.36)
    function section(name: string, left: number, width: number) {
      const img = scene.add.image(x, y, pages.get(name)!, name).setOrigin(0).setDisplaySize(w, h)
      return img.setCrop(left / img.scaleX, 0, width / img.scaleX, img.height)
    }
    // E1-C left cup occupies x=6..27 in the local tray.
    const fixed = section('tray-two', 29, w - 29)
    const full = section('tray-two', 0, 29)
    const empty = section('tray-one', 0, 29)
    function show(drinking = false, depth = tray!.depth) {
      shade.setDepth(depth - 0.1)
      fixed.setDepth(depth)
      full.setDepth(depth).setVisible(!drinking)
      empty.setDepth(depth).setVisible(drinking)
    }
    show()
    return show
  })()
  const alpha = walker.map((s) => s.alpha)
  let current: Target | undefined,
    who = 0,
    chair: keyof typeof chairs = 'a',
    elapsed = -1,
    phase = 'rest'
  const drawn: Phaser.GameObjects.GameObject[] = []
  const hidden: Phaser.GameObjects.Image[] = []
  const button = document.querySelector<HTMLElement>('#use')!

  function clear() {
    for (const obj of drawn.splice(0)) obj.destroy()
    for (const item of hidden.splice(0)) item.setAlpha(1)
  }
  function draw() {
    clear()
    if (!current) {
      setTray?.()
      return
    }
    const { x, y } = area.life.groups.get(current.uid)!
    const actor = actors[who]!,
      dir = current.face === 'right' ? 'side' : current.face
    const key = actor.id + '-' + dir + (actor.tea && dir === 'side' ? '-' + phase : '')
    const pose = poses[key]!
    const { left, top, cx, cy, ox, oy } = layout(x, y, chair, pose)
    const originals = art.filter(
      (s) => s.name.startsWith('stool') && s.name !== 'stool-shade' && s.y === y && s.x === x,
    )
    const depth = originals[0]!.depth
    const sprite = (name: string, u: number, v: number, size: number[], z: number) => {
      const s = scene.add
        .image(u, v, pages.get(name)!, name)
        .setOrigin(0)
        .setDisplaySize(size[0]!, size[1]!)
        .setDepth(z)
      drawn.push(s)
      return s
    }
    const shadow = (u: number, v: number, w: number, h: number, z: number) => {
      drawn.push(scene.add.ellipse(u, v, w, h, 0x341806, 0.36).setDepth(z))
    }
    for (const [u, v] of pose.soles) shadow(ox + u!, oy + v!, 19, 4, depth - 3)
    if (pose.behind) sprite(key + '-behind', ox, oy, pose.size, depth - 2)
    if (chair === 'b') {
      hidden.push(...originals)
      sprite('stool-b', left, top, chairs.b.size, depth)
    }
    shadow(cx, cy + 2, 40, 10, depth + 0.1)
    sprite(key, ox, oy, pose.size, depth + 0.2)
    if (dir === 'side' && table && tray) {
      // The tabletop, apron and near left leg cover knees. Hand and sleeve pass over the edge.
      const tx = table.x - table.displayWidth / 2,
        ty = table.y - table.displayHeight
      const duplicate = (
        s: Phaser.GameObjects.Image,
        z: number,
        x: number,
        y: number,
        w: number,
        h: number,
      ) => {
        const copy = scene.add
          .image(s.x, s.y, s.texture.key, s.frame.name)
          .setOrigin(s.originX, s.originY)
        copy.setDisplaySize(s.displayWidth, s.displayHeight).setDepth(z)
        copy.setCrop(x / copy.scaleX, y / copy.scaleY, w / copy.scaleX, h / copy.scaleY)
        drawn.push(copy)
      }
      duplicate(table, depth + 1, 0, 0, 134, 38)
      duplicate(table, depth + 1, 6, 38, 9, 62)
      setTray?.(phase !== 'rest', depth + 2)
      if (phase !== 'rest') {
        const hand = sprite(key, ox, oy, pose.size, depth + 3)
        hand.setCrop((tx - ox) / hand.scaleX, 0, hand.width, (ty + 28 - oy) / hand.scaleY)
      }
    }
    for (const item of hidden) item.setAlpha(0)
  }
  function key(e: KeyboardEvent) {
    if (
      e.target instanceof HTMLSelectElement ||
      !current ||
      e.repeat ||
      e.ctrlKey ||
      e.altKey ||
      e.metaKey
    )
      return
    if (e.code === 'KeyT' && current.face === 'right' && actors[who]!.tea && elapsed < 0) {
      elapsed = 0
      return
    }
    if (e.code === 'KeyC') who = (who + 1) % actors.length
    else if (e.code === 'KeyB') chair = chair === 'a' ? 'b' : 'a'
    else return
    elapsed = -1
    phase = 'rest'
    draw()
  }
  window.addEventListener('keydown', key)
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
    window.removeEventListener('keydown', key)
    delete button.dataset.pose
  })
  return (target: Target | undefined, seated: boolean, dt: number) => {
    const seat = seated ? target : undefined
    if (seat !== current) {
      current = seat
      who = 0
      chair = 'a'
      phase = 'rest'
      elapsed = -1
      walker.forEach((s, i) => s.setAlpha(current ? 0 : alpha[i]!))
      draw()
      delete button.dataset.pose
    }
    if (current) {
      if (elapsed >= 0) {
        elapsed += dt * 1000
        if (elapsed >= teaEnd) elapsed = -1
        const next = teaFrame(elapsed)
        if (next !== phase) {
          phase = next
          draw()
        }
      }
      const actor = actors[who]!
      const tag = [actor.id, current.face, chair, phase, elapsed >= 0 ? 'playing' : 'idle'].join(
        '/',
      )
      if (button.dataset.pose !== tag) button.dataset.pose = tag
      const drink = current.face === 'right' && actor.tea
      return (
        (who ? '撤下' : '起身') +
        ' · ' +
        actor.name +
        ' · C 换人 · B 凳型 ' +
        chair.toUpperCase() +
        (drink ? ' · T 喝茶' : '')
      )
    } else if (target?.kind === 'seat') return '坐下'
  }
}
