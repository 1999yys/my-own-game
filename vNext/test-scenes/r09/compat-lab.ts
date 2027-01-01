import type Phaser from 'phaser'
import type { MovementSystem } from '../../src/MovementSystem'
import { readActor } from './action-compat.mjs'
import { gait } from './motion'
import legacy from './legacy.json'
type Image = Phaser.GameObjects.Image
type Plan = {
  signature: string
  names?: string[]
  bitmap?: ImageBitmap
  rule: { version: number; sequence: string[]; idle: string }
  missing: { absent: string[] }[]
  scale: number
}
type Result = {
  plans: Record<string, Plan>
  bindings: Record<string, string>[]
  problems: string[]
  error?: string
}
const slot = 'qixia.lab.b58.only'
function restore() {
  const src = JSON.parse(sessionStorage.getItem(slot) ?? JSON.stringify(legacy)) as typeof legacy
  return src.map((r) => readActor(r))
}
let residents: ReturnType<typeof restore> | undefined
let mode = 'old',
  stride = 1,
  disabled = false
const names: Record<string, string> = {
  old: '旧版',
  patch: '补丁',
  missing: '缺一帧',
  base: '缺基础帧',
}
export function compatLab(
  scene: Phaser.Scene,
  id: string,
  walker: Image[],
  move: MovementSystem,
  length: number,
) {
  if (disabled || !['r08-junction', 'r08-inside'].includes(id)) return
  const panel = document.createElement('div')
  panel.id = 'b58'
  panel.style.cssText =
    'position:fixed;top:12px;left:50%;transform:translateX(-50%);background:#201a15ef;color:#ffedce;border:1px solid #917247;border-radius:6px;padding:9px;z-index:222;font:14px serif;white-space:nowrap'
  const info = document.createElement('div')
  const status = document.createElement('div')
  const controls = document.createElement('div')
  panel.append(controls, info, status)
  document.body.append(panel)
  scene.events.once('shutdown', () => panel.remove())
  try {
    residents ??= restore()
  } catch (e) {
    info.textContent = String(e) + ' · 已保留实验档'
    return
  }
  const records = residents
  const player = records[0]!
  const save = () => sessionStorage.setItem(slot, JSON.stringify(records))
  const worker = new Worker('/test-scenes/r09/compat-worker.mjs', { type: 'module' })
  let epoch = 0,
    closed = false,
    busy = false,
    serial = 0,
    released = 0,
    stale = 0,
    hits = 0,
    elapsed = 0,
    reason = '',
    active = '',
    demo = false,
    work = false
  let plans: Result['plans'] = {},
    bindings: Result['bindings'] = []
  let textures = new Map<string, string>()
  const avatars: {
    body: Image
    shade: Image
    walk: ReturnType<typeof gait>
    x: number
    y: number
  }[] = []
  let echo: Image | undefined
  const counts = () => scene.textures.getTextureKeys().filter((k) => k.startsWith('b58:')).length
  function release(key: string) {
    scene.textures.remove(key)
    released++
  }
  function stop() {
    if (closed) return
    closed = true
    epoch++
    worker.terminate()
    for (const a of avatars) {
      a.body.destroy()
      a.shade.destroy()
    }
    avatars.length = 0
    echo?.destroy()
    for (const k of textures.values()) release(k)
    textures.clear()
    walker[0]!.visible = true
    panel.remove()
  }
  scene.events.once('shutdown', stop)
  const button = (name: string, fn: () => void) => {
    const b = document.createElement('button')
    b.textContent = name
    b.style.cssText =
      'padding:4px 6px;background:#563d28;color:inherit;border:1px solid #936f45;margin:2px;border-radius:3px'
    b.onclick = () => {
      b.blur()
      fn()
    }
    controls.append(b)
    return b
  }
  const radius = Math.ceil(Math.max(78, (length * 100) / 156) / 2) + 2
  function make() {
    const feet = move.position
    const spots = [{ ...feet }]
    for (const dy of [0, 90, -90])
      for (const dx of [155, -155, 280, -280]) {
        const p = { x: feet.x + dx, y: feet.y + dy }
        if (
          move.free(p) &&
          Array.from({ length: radius * 2 + 1 }, (_, i) => i - radius).every((d) =>
            move.free({ x: p.x + d, y: p.y }),
          )
        )
          spots.push(p)
      }
    for (const p of spots.slice(0, 3)) {
      const sprite = () =>
        scene.add
          .image(p.x, p.y, 'props', 'front0')
          .setOrigin(0.5, 632 / 640)
          .setScale(walker[0]!.scaleX / 2)
      avatars.push({
        ...p,
        body: sprite(),
        shade: sprite()
          .setTintFill(0x321907)
          .setScale(walker[0]!.scaleX * 0.46, walker[0]!.scaleY * 0.175)
          .setAlpha(0.4)
          .setAngle(106),
        walk: gait(p.x, p.y, true),
      })
    }
    echo = spriteEcho()
    function spriteEcho() {
      return scene.add
        .image(0, 0, 'props', 'front0')
        .setOrigin(0.5, 632 / 640)
        .setScale(walker[0]!.scaleX / 2)
        .setAlpha(0.49)
        .setVisible(false)
    }
  }
  function plan(i: number, dir: string) {
    return plans[bindings[i]![dir]!]!
  }
  function refresh() {
    const ver = bindings
      .map((_, i) => (i ? '同伴' + i : '玩家') + ' v' + plan(i, 'side').rule.version)
      .join(' / ')
    info.textContent =
      (busy ? '准备中 · ' : '') +
      (names[active] ?? '') +
      '　' +
      ver +
      '　纹理 ' +
      counts() +
      '　构建 ' +
      serial +
      '　释放 ' +
      released +
      '　丢弃 ' +
      stale +
      '　' +
      elapsed.toFixed(1) +
      ' ms'
    status.textContent = reason
  }
  function update(next = mode) {
    const token = ++epoch,
      start = performance.now()
    mode = next
    busy = true
    refresh()
    const { port1, port2 } = new MessageChannel()
    port1.onmessage = ({ data: r }: MessageEvent<Result>) => {
      port1.close()
      if (closed || token !== epoch) {
        for (const p of Object.values(r.plans ?? {})) p.bitmap?.close()
        if (!closed) {
          stale++
          refresh()
        }
        return
      }
      busy = false
      if (r.error) {
        reason = r.error
        refresh()
        return
      }
      const future = new Map<string, string>()
      for (const [k, p] of Object.entries(r.plans)) {
        if (!p.bitmap) {
          hits++
          future.set(k, textures.get(k)!)
          continue
        }
        const c = document.createElement('canvas')
        c.width = p.bitmap.width
        c.height = p.bitmap.height
        c.getContext('2d')!.drawImage(p.bitmap, 0, 0)
        p.bitmap.close()
        const key = 'b58:' + ++serial,
          tex = scene.textures.addCanvas(key, c)!
        p.names!.forEach((n, i) => tex.add(n, 0, i * 184, 0, 184, 320))
        future.set(k, key)
      }
      const old = textures
      textures = future
      plans = r.plans
      bindings = r.bindings
      active = next
      if (!avatars.length) make()
      draw(0)
      // Retire only after every visible holder (including shadow and echo) switched.
      for (const [k, key] of old) if (future.get(k) !== key) release(key)
      elapsed = performance.now() - start
      reason = [
        ...r.problems,
        ...new Set(
          bindings.map((_, i) => {
            const t = plan(i, 'side')
            return t.missing.length
              ? (records[i]!.clothing === '1' ? '短衣' : '长衣') +
                  ' 缺 ' +
                  [...new Set(t.missing.flatMap((m) => m.absent))].join('/') +
                  ' → ' +
                  (t.rule.version ? '旧步' : '安全站姿')
              : ''
          }),
        ),
      ]
        .filter(Boolean)
        .join('　')
      refresh()
    }
    worker.postMessage(
      {
        port: port2,
        actors: records.slice(0, 3),
        mode,
        have: Object.fromEntries(Object.entries(plans).map(([k, p]) => [k, p.signature])),
      },
      [port2],
    )
  }
  worker.onerror = (e) => {
    busy = false
    reason = e.message
    refresh()
  }
  for (const [k, v] of Object.entries(names)) button(v, () => update(k))
  button('换衣', () => {
    player.clothing = player.clothing === '1' ? '3' : '1'
    save()
    update()
  })
  const tempo = button('步距 ×1', () => {
    stride = stride === 1 ? 0.8 : 1
    tempo.textContent = '步距 ×' + stride
  })
  const hold = button('定格经过', () => {
    demo = !demo
    hold.textContent = demo ? '恢复随行' : '定格经过'
  })
  const job = button('模拟劳动', () => {
    work = !work
    demo = false
    hold.textContent = '定格经过'
  })
  button('退出实验', () => {
    disabled = true
    stop()
  })
  function draw(dt: number) {
    if (!avatars.length || closed) return
    const [base, shade, outline] = walker as [Image, Image, Image]
    const show = dt ? outline.visible : echo!.visible
    base.visible = shade.visible = outline.visible = false
    if (work && dt && player.progress! < 12) {
      player.progress = Math.min(12, (player.progress ?? 0) + dt)
      if (player.progress >= 12 && !player.awards) player.awards = 1
      save()
    }
    const label = work
      ? '通用站姿 ' + player.progress!.toFixed(1) + ' / 12 · ' + player.awards
      : '模拟劳动'
    if (job.textContent !== label) job.textContent = label
    avatars.forEach((a, i) => {
      const u = (scene.time.now / 1100 + i * 0.38) % 2
      const x = i ? (demo ? a.x : a.x + (1 - 2 * Math.abs(1 - u)) * radius) : move.position.x
      const y = i ? a.y : move.position.y
      const code = a.walk(x, y, length, stride)
      const dir = Math.floor(code / 10),
        phase = code % 10
      const face = !i && work ? 'work' : demo || dir >= 6 ? 'side' : dir === 3 ? 'back' : 'front'
      const key = bindings[i]![face]!,
        rule = plans[key]!.rule
      const frame =
        !demo && phase === 4 ? rule.idle : rule.sequence[(demo ? 1 : phase) % rule.sequence.length]!
      const paint = (sprite: Image) =>
        (sprite.texture.key === textures.get(key)
          ? sprite.setFrame(frame)
          : sprite.setTexture(textures.get(key)!, frame)
        ).setFlipX(!demo && dir === 9 && face === 'side')
      paint(a.body)
        .setPosition(i ? Math.round(x) : base.x, i ? y : base.y)
        .setDepth(y)
      paint(a.shade)
        .setPosition(x, y)
        .setDepth(y - 0.1)
        .setVisible(scene.game.renderer.type !== 1)
      if (!i) paint(echo!).setPosition(base.x, base.y).setVisible(show).setDepth(outline.depth)
    })
  }
  Object.assign(panel, {
    report: () => ({
      closed,
      id,
      busy,
      active,
      serial,
      released,
      stale,
      hits,
      elapsed,
      reason,
      records,
      count: counts(),
      actors: avatars.map((a, i) => ({
        side: textures.get(bindings[i]!.side!),
        front: textures.get(bindings[i]!.front!),
        version: plan(i, 'side').rule.version,
        scale: plan(i, 'side').scale,
        frame: a.body.frame.name,
      })),
    }),
    counts,
  })
  update()
  return () => draw(Math.min(50, scene.game.loop.delta) / 1000)
}
