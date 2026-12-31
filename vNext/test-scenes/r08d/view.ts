import type Phaser from 'phaser'
import { type Area, type Point } from '../../src/MapLoader'
import { scenery } from '../../src/Scenery'
import { blocks, navigate, owner } from './path'
type Block = (typeof blocks)[number]
const key = (b: Block) => 'r08d:' + b.i
const url = (b: Block) => '/test-scenes/r08d/' + b.i + '.webp'
export function preload(scene: Phaser.Scene, p: Point) {
  for (const b of blocks)
    if (b.y === owner(p).y && Math.abs(b.x + 660 - p.x) < 1800) scene.load.image(key(b), url(b))
}
export function junction(scene: Phaser.Scene, area: Area, spawn: Point) {
  const gates: (Point & { a: number; b: number })[] = []
  const start = performance.now(),
    movement = navigate(area, spawn, gates),
    navMs = performance.now() - start
  const feet = movement.position,
    metrics = document.getElementById('metrics')!
  const pen = scene.add.graphics().setDepth(3000).lineStyle(3, 0xffcc77)
  for (const b of blocks) pen.strokeRect(b.x, b.y, b.width, b.height)
  for (const g of gates) pen.strokeCircle(g.x, g.y, 33)
  const live = new Map<
    Block,
    { objects: Phaser.GameObjects.GameObject[]; occluder: () => number }
  >()
  const pending = new Map<Block, AbortController>()
  const bitmaps = new Map<Block, ImageBitmap>()
  let pack: Parameters<typeof scenery>[3],
    prev = { ...feet }
  function log(event: string, b: Block, t: number) {
    window.dispatchEvent(
      new CustomEvent('junction-sample', {
        detail: {
          event,
          id: b.i,
          x: feet.x,
          y: feet.y,
          navMs,
          ms: performance.now() - t,
          resident: Array.from(live.keys(), (b) => b.i),
          objects: scene.children.length,
          textures: scene.textures.getTextureKeys().length,
          exclusive: scene.textures.getTextureKeys().filter((k) => k.startsWith('r08d:')),
        },
      }),
    )
  }
  function enter(b: Block, t: number) {
    const n = scene.children.length
    const view = scenery(
      scene,
      { ...area, art: area.art.filter((a) => owner(a) === b), targets: [] },
      feet,
      { ...pack, ground: key(b) },
    )
    const objects = scene.children.list.slice(n)
    ;(objects[0] as Phaser.GameObjects.Image).setPosition(b.x, b.y)
    live.set(b, { objects, occluder: view.occluder })
    log('load', b, t)
  }
  async function request(b: Block) {
    const task = new AbortController(),
      t = performance.now()
    pending.set(b, task)
    try {
      const response = await fetch(url(b), { signal: task.signal })
      const bitmap = await createImageBitmap(await response.blob())
      if (pending.get(b) !== task) return bitmap.close()
      bitmaps.set(b, bitmap)
      // Phaser's WebGL upload accepts TexImageSource but its TS signature only names Image.
      scene.textures.addImage(key(b), bitmap as unknown as HTMLImageElement)
      enter(b, t)
    } catch (error) {
      if (!task.signal.aborted) console.error(error)
    } finally {
      if (pending.get(b) === task) pending.delete(b)
    }
  }
  function leave(b: Block) {
    const t = performance.now()
    pending.get(b)?.abort()
    pending.delete(b)
    const chunk = live.get(b)
    if (!chunk) return
    for (const obj of chunk.objects) {
      scene.tweens.killTweensOf(obj)
      obj.destroy()
    }
    live.delete(b)
    scene.textures.remove(key(b))
    bitmaps.get(b)?.close()
    bitmaps.delete(b)
    log('release', b, t)
  }
  function update() {
    const c = scene.cameras.main,
      x = c.scrollX + c.width / 2,
      y = c.scrollY + c.height / 2
    for (const b of blocks) {
      const dx = b.x + 660 - x,
        dy = b.y + 658 - y
      const gap = Math.max(
        Math.abs(dx) - 660 - c.width / (2 * c.zoom),
        Math.abs(dy) - 658 - c.height / (2 * c.zoom),
      )
      const ahead = dx * (feet.x - prev.x) + dy * (feet.y - prev.y) > 0
      if (gap > 402) leave(b)
      else if (gap < (ahead ? 360 : 285) && !live.has(b) && !pending.has(b)) request(b)
    }
    prev = { ...feet }
    pen.visible = !!scene.registry.get('debug')
    if (pen.visible)
      metrics.dataset.extra =
        '\n当前 ' +
        owner(feet).name +
        ' · 已载 ' +
        Array.from(live.keys(), (b) => b.name).join(' ') +
        '\n准备 ' +
        Array.from(pending.keys(), (b) => b.name).join(' ') +
        ' · 导航 ' +
        navMs.toFixed(1) +
        ' ms'
  }
  function mount(p: typeof pack) {
    pack = p
    for (const b of blocks) if (scene.textures.exists(key(b))) enter(b, performance.now())
    scene.events.once('shutdown', () => {
      blocks.forEach(leave)
      delete metrics.dataset.extra
    })
    return {
      lamps: new Map<string, (on: boolean) => void>(),
      occluder: () => Math.max(0, ...Array.from(live.values(), (v) => v.occluder())),
    }
  }
  return { area, movement, mount, update }
}
