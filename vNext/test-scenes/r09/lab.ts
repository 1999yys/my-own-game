import { compatLab } from './compat-lab'
import { frames, variants, options, lookKey, motion } from './motion'
const action = import.meta.env.DEV && new URLSearchParams(location.search).has('b56')
import type {} from './worker'
import type Phaser from 'phaser'
import type { MovementSystem } from '../../src/MovementSystem'
const poses = action ? frames : ['正面', '背面', '右站', '右步', '左站', '左步']

const looks = action ? variants : ['A1', 'A2', 'B1', 'B2', 'A1晒', 'A2晒', 'B1晒', 'B2晒']
const state = { look: action ? 0 : 3, pose: 0, count: 1, preview: false }
type Image = Phaser.GameObjects.Image
const prefix = action ? 'b56:' : 'b53:'
let worker: Worker | undefined
const pending = new Map<string, Promise<ImageBitmap>>()
function request(look: string) {
  if (!worker)
    worker = new Worker('/test-scenes/r09/worker.ts' + (action ? '?b56' : ''), { type: 'module' })
  const current = worker
  const job = new Promise<ImageBitmap>((resolve, reject) => {
    const { port1, port2 } = new MessageChannel()
    current.onerror = (e) => reject(Error(e.message))
    port1.onmessage = (e) => {
      port1.close()
      if (current !== worker) {
        e.data.bitmap?.close()
        reject(Error('实验结束'))
        return
      }
      if (e.data.error) reject(Error(e.data.error))
      else resolve(e.data.bitmap)
    }
    current.postMessage({ look, port: port2 }, [port2])
  })
  return job
}
const cache = new Map<string, HTMLCanvasElement>()
export function components(
  scene: Phaser.Scene,
  id: string,
  walker: Image[],
  movement: MovementSystem,
  length: number,
) {
  if (import.meta.env.DEV && new URLSearchParams(location.search).has('b58'))
    return compatLab(scene, id, walker, movement, length)
  if (!action && !new URLSearchParams(location.search).has('b53')) return
  const clear = () => {
    for (const key of cache.keys()) scene.textures.remove(prefix + key)
    if (action && scene.textures.exists('b56:stool')) scene.textures.remove('b56:stool')
    cache.clear()
    worker?.terminate()
    worker = undefined
    pending.clear()
  }
  if (!['r08-junction', 'r08-inside'].includes(id)) {
    clear()
    return
  }
  const moving = action ? motion(scene, movement, length) : undefined
  const panel = document.createElement('div')
  panel.id = 'b53'
  panel.style.cssText =
    'position:fixed;z-index:200;top:10px;left:50%;transform:translateX(-50%);background:#241b15ea;color:#ffdfaa;border:1px solid #be9758;padding:8px 12px;border-radius:7px;white-space:nowrap;font:14px serif'
  const style = document.createElement('style')
  style.textContent =
    '#b53 canvas[hidden]{display:none}#b53 button,#b53 select{background:#543c2b;color:#ffe8be;border:1px solid #97774e;padding:4px 7px;margin:0 3px;cursor:pointer;border-radius:3px}#b53 button:hover{background:#774324}'
  panel.append(style)
  document.body.append(panel)
  const info = document.createElement('span')
  const button = (name: string, action: () => void) => {
    const b = document.createElement('button')
    b.textContent = name
    b.onclick = () => {
      b.blur()
      action()
    }
    panel.append(b)
  }
  const select = document.createElement('select')
  for (const name of ['随行', ...poses]) select.add(new Option(name))
  if (action && state.pose === 13) state.pose = 0
  select.selectedIndex = state.pose
  select.onchange = () => {
    state.pose = select.selectedIndex
    if (state.pose === 13) movement.cancel()
    select.blur()
  }
  const preview = document.createElement('canvas')
  preview.width = 158
  preview.height = 164
  preview.style.cssText =
    'width:158px;height:164px;position:absolute;top:100%;right:0;background:#382e23dd'
  const actors: { body: Image; shade: Image }[] = []
  let echo: Image | undefined
  let groupOrigin: { x: number; y: number } | undefined
  let version = 0
  const metrics = { build: [] as number[], hit: [] as number[], ready: 0 }
  function reset() {
    version++
    moving?.reset()
    for (const a of actors) {
      a.body.destroy()
      a.shade.destroy()
    }
    actors.length = 0
    echo?.destroy()
    echo = undefined
    walker[0]!.visible = true
    preview.hidden = true
    last = ''
  }
  async function apply() {
    const token = ++version,
      t = performance.now()
    if (!state.count) {
      reset()
      clear()
      info.textContent = ' 原角色 · 已释放'
      return
    }
    info.textContent = ' 组合中…'
    try {
      if (action && !scene.textures.exists('b56:stool')) {
        const image = new Image()
        image.src = '/artifacts/r02-e1-a/assets/stool-a.png'
        try {
          await image.decode()
        } catch {
          throw Error('缺少 E1-A 凳 A')
        }
        if (token !== version) return
        scene.textures.addImage('b56:stool', image)
      }
      const keys = Array.from({ length: state.count }, (_, i) =>
        action
          ? lookKey(
              i === 0 ? state.look : [0, 3, 2, 1, 5, 0, 3][i - 1]!,
              i === 0 ? options.small : false,
            )
          : looks[i === 0 ? state.look : (i - 1) % 6]!,
      )
      for (const look of keys) {
        const start = performance.now()
        if (cache.has(look)) {
          metrics.hit.push(performance.now() - start)
          continue
        }
        if (!pending.has(look)) pending.set(look, request(look))
        const bitmap = await pending.get(look)!
        if (token !== version) return
        pending.delete(look)
        const sheet = document.createElement('canvas')
        sheet.width = bitmap.width
        sheet.height = bitmap.height
        sheet.getContext('2d')!.drawImage(bitmap, 0, 0)
        bitmap.close()
        const tex = scene.textures.addCanvas(prefix + look, sheet)!
        poses.forEach((_, j) => tex.add(String(j), 0, j * 184, 0, 184, 320))
        cache.set(look, sheet)
        metrics.build.push(performance.now() - start)
      }
      if (token !== version) return
      if (actors.length === state.count) {
        const key = prefix + keys[0]
        for (const sprite of [actors[0]!.body, actors[0]!.shade, echo!]) sprite.setTexture(key, '0')
      } else {
        reset()
        const spawn = (groupOrigin ??= { ...movement.position })
        const points = [{ ...spawn }]
        for (const dy of action ? [-80, 80, 0, 160, -160] : [0, -72, 72, 145, -145])
          for (const dx of action
            ? [0, 110, 220, 330, -110, -220, 440]
            : [-95, 95, 190, -190, 285, 380]) {
            const p = { x: spawn.x + dx, y: spawn.y + dy }
            if ((dx || dy) && movement.free(p)) points.push(p)
          }
        for (let i = 0; i < state.count; i++) {
          const point = i === 0 ? movement.position : points[i]
          if (!point) throw Error('站位不足')
          const key = prefix + keys[i]
          const sprite = () =>
            scene.add
              .image(point.x, point.y, key, '0')
              .setOrigin(0.5, 632 / 640)
              .setScale(walker[0]!.scaleX / 2)
          const body = sprite().setDepth(point.y)
          const shade = sprite()
            .setScale(body.scaleX * 0.92, body.scaleY * 0.35)
            .setAngle(106)
            .setTintFill(0x321907)
            .setAlpha(0.4)
            .setDepth(point.y - 0.1)
          actors.push({ body, shade })
          if (!i) echo = sprite().setAlpha(0.49).setVisible(false)
        }
      }
      metrics.ready = performance.now() - t
      info.textContent =
        ' ' +
        looks[state.look] +
        (action ? (options.small ? ' 95%' : ' 100%') : '') +
        ' · ' +
        actors.length +
        '人 · ' +
        cache.size +
        ' 纹理'
    } catch (e) {
      if (token !== version) return
      reset()
      clear()
      info.textContent = String(e)
    }
  }
  button('换头', () => {
    state.look = action ? (state.look + 2) % 8 : state.look ^ 2
    void apply()
  })
  button('换衣', () => {
    state.look ^= 1
    void apply()
  })
  if (action) {
    button('头部 100/95%', () => {
      options.small = !options.small
      void apply()
    })
    const mode = document.createElement('button')
    mode.textContent = options.adapt ? '步距 · 适配' : '步距 · 原版'
    mode.onclick = () => {
      mode.blur()
      options.adapt = !options.adapt
      mode.textContent = options.adapt ? '步距 · 适配' : '步距 · 原版'
    }
    panel.append(mode)
  } else
    button('肤色', () => {
      state.look ^= 4
      void apply()
    })
  panel.append(select)
  button('人数', () => {
    groupOrigin = undefined
    state.count = state.count === 1 ? 8 : state.count === 8 ? 0 : 1
    void apply()
  })
  if (!action)
    button('对照', () => {
      state.preview = !state.preview
    })
  button('收起', () => {
    panel.hidden = true
  })
  panel.append(info, preview)
  const toggle = (e: KeyboardEvent) => {
    if (e.code === 'KeyP') panel.hidden = !panel.hidden
  }
  window.addEventListener('keydown', toggle)
  scene.events.once('shutdown', () => {
    version++
    panel.remove()
    window.removeEventListener('keydown', toggle)
  })
  Object.assign(panel, {
    report: () => ({
      camera: [scene.cameras.main.scrollX, scene.cameras.main.scrollY],
      length,
      adapt: options.adapt,
      small: options.small,
      feet: { ...movement.position },
      ...metrics,
      id,
      zoom: scene.cameras.main.zoom,
      textures: scene.textures.getTextureKeys().filter((k) => k.startsWith(prefix)),
      actors: actors.map((a) => [
        a.body.texture.key,
        a.body.frame.name,
        a.body.displayHeight,
        a.body.x,
        a.body.y,
      ]),
      echo: echo?.visible,
    }),
  })
  let last = ''
  void apply()
  return () => {
    if (!actors.length) return
    const [base, shadow, outline] = walker as [Image, Image, Image]
    const name = String(base.frame.name)
    const frame = moving
      ? moving.update(actors, state.pose, () => {
          select.selectedIndex = state.pose = 0
        })
      : state.pose
        ? state.pose - 1
        : name.startsWith('front')
          ? 0
          : name.startsWith('back')
            ? 1
            : (base.flipX ? 4 : 2) + Number(/1|3/.test(name))
    const seated = action && frame === 12
    base.visible = shadow.visible = false
    const show = outline.visible
    outline.visible = false
    const a = actors[0]!
    a.body.setFrame(String(frame)).setPosition(base.x, base.y).setDepth(base.depth)
    a.shade.setFrame(String(frame)).setPosition(shadow.x, shadow.y).setDepth(shadow.depth)
    if (action) a.shade.visible = !seated && scene.game.renderer.type !== 1
    echo!
      .setVisible(show)
      .setFrame(String(frame))
      .setPosition(base.x, base.y)
      .setDepth(outline.depth)
    if (action) return
    preview.hidden = !state.preview || !cache.has(looks[state.look]!)
    const key = frame + '/' + state.look
    if (!preview.hidden && key !== last) {
      last = key
      const c = preview.getContext('2d')!
      c.clearRect(0, 0, 158, 164)
      for (const h of [80, 160])
        c.drawImage(
          cache.get(looks[state.look]!)!,
          frame * 184,
          0,
          184,
          320,
          h === 80 ? 6 : 60,
          162 - h,
          (h * 92) / 160,
          h,
        )
    }
  }
}
