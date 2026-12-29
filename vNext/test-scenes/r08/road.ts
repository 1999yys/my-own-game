import type Phaser from 'phaser'
import type { Area } from '../../src/MapLoader'
import { scenery } from '../../src/Scenery'
import { connect, segments } from './path'

export function road(scene: Phaser.Scene, source: Area) {
  const start = performance.now()
  const { area, tile, movement, index } = connect(source)
  const navMs = performance.now() - start
  type Pack = Parameters<typeof scenery>[3]
  const chunks = new Map<
    number,
    { view: ReturnType<typeof scenery>; objects: Phaser.GameObjects.GameObject[]; ground: string }
  >()
  const lamps: ReturnType<typeof scenery>['lamps'] = new Map()
  const w = tile.width,
    feet = movement.position
  const metrics = document.getElementById('metrics')!
  const marks = scene.add.graphics().setDepth(3000).lineStyle(3, 0xffcb66)
  for (let i = 1; i < segments.length; i++) marks.lineBetween(i * w, 0, i * w, tile.height)
  let pack: Pack,
    prev = feet.x,
    dir = 1
  function record(event: string, i: number, ms: number) {
    const data = {
      event,
      id: segments[i],
      x: feet.x,
      ms,
      navMs,
      resident: [...chunks.keys()].map((j) => segments[j]),
      objects: scene.children.length,
      textures: scene.textures.getTextureKeys().length,
      exclusive: scene.textures.getTextureKeys().filter((k) => k.startsWith('r08:')),
      shared: [pack.ground, pack.shadow, ...new Set(pack.pages.values())],
    }
    window.dispatchEvent(new CustomEvent('road-sample', { detail: data }))
  }
  function enter(i: number) {
    const t = performance.now(),
      ground = 'r08:' + segments[i] + ':ground'
    // One offscreen draw batch, no per-section canvas upload. The tile source is shared.
    const sheet = scene.textures.get(pack.ground)
    const sourceWidth = sheet.getSourceImage().width
    const grid = tile.ground!
    const floor = scene.textures.addDynamicTexture(ground, tile.width, tile.height)!
    floor.beginDraw()
    grid.data.forEach((gid, n) => {
      const frame = 'tile-' + gid
      const offset = (gid - 1) * grid.w
      if (!sheet.has(frame))
        sheet.add(frame, 0, offset % sourceWidth, Math.floor(offset / sourceWidth) * grid.h, grid.w, grid.h)
      floor.batchDrawFrame(pack.ground, frame, (n % grid.columns) * grid.w, Math.floor(n / grid.columns) * grid.h)
    })
    floor.endDraw()
    const count = scene.children.length
    const local = {
      ...tile,
      targets: tile.targets.map((target) => ({ ...target, uid: segments[i] + '-' + target.uid })),
    }
    const view = scenery(scene, local, feet, { ...pack, ground })
    const objects = scene.children.list.slice(count)
    for (const obj of objects) {
      const sprite = obj as Phaser.GameObjects.Image
      sprite.x += i * w
      sprite.name = segments[i] + '-' + sprite.name
    }
    for (const [id, set] of view.lamps) lamps.set(id, set)
    chunks.set(i, { view, objects, ground })
    record('load', i, performance.now() - t)
  }
  function leave(i: number) {
    const t = performance.now(),
      chunk = chunks.get(i)!
    for (const obj of chunk.objects) {
      scene.tweens.killTweensOf(obj)
      obj.destroy()
    }
    for (const id of chunk.view.lamps.keys()) lamps.delete(id)
    chunks.delete(i)
    if (scene.textures.exists(chunk.ground)) scene.textures.remove(chunk.ground)
    record('release', i, performance.now() - t)
  }
  function update() {
    const c = scene.cameras.main,
      half = c.width / (2 * c.zoom)
    const left = c.scrollX + c.width / 2 - half,
      right = left + half * 2
    if (feet.x !== prev) dir = Math.sign(feet.x - prev)
    prev = feet.x
    segments.forEach((_, i) => {
      const gap = Math.max(left - (i + 1) * w, i * w - right)
      if (chunks.has(i)) {
        if (gap > 320) leave(i)
      } else if (gap <= (Math.sign(i * w + w / 2 - feet.x) === dir ? 200 : 48)) enter(i)
    })
    marks.visible = !!scene.registry.get('debug')
    if (marks.visible)
      metrics.dataset.extra =
        '\n街段 ' +
        segments[index(feet.x)] +
        ' · ' +
        segments.map((id, i) => id + (chunks.has(i) ? ' 已载' : ' 未载')).join(' / ') +
        '\n导航 ' +
        navMs.toFixed(1) +
        ' ms'
  }
  function mount(p: Pack) {
    pack = p
    enter(0)
    scene.events.once('shutdown', () => {
      for (const i of chunks.keys()) leave(i)
      delete metrics.dataset.extra
    })
    return {
      lamps,
      occluder: () => Math.max(0, ...Array.from(chunks.values(), (c) => c.view.occluder())),
    }
  }
  return { area, movement, mount, update }
}
