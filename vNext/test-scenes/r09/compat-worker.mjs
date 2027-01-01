import { resolveTrack } from './action-compat.mjs'
const root = '/artifacts/r09-b5-'
async function read(path) {
  const r = await fetch(root + path, { cache: 'no-store' })
  if (!r.ok) throw Error(path + ' HTTP ' + r.status)
  return r
}
async function config(path) {
  return (await read(path + '.json')).json()
}
const recipe = { revision: 'b58-1', headRatio: 0.95, dye: 'original' }
const rule = (version, sequence, idle) => ({ version, sequence, idle })
const valid = (p) =>
  Array.isArray(p) && p.length === 2 && p.every((v) => Number.isFinite(v) && v > 0)
async function update({ actors, mode, have }, port) {
  const images = new Map(),
    problems = []
  const bank = new Map()
  async function load(file) {
    if (!bank.has(file))
      bank.set(
        file,
        (async () => {
          try {
            const bytes = await (await read(file + '.png')).arrayBuffer()
            const im = await createImageBitmap(new Blob([bytes]))
            images.set(file, im)
            const revision = Array.from(
              new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)),
            ).join('.')
            return { file, revision }
          } catch {
            problems.push(file + ' 加载或解码失败')
            return null
          }
        })(),
      )
    return bank.get(file)
  }
  try {
    const [rig, heads, cycle, patch] = await Promise.all([
      config('5/anchors'),
      config('4/anchors'),
      config('5/cycle'),
      mode === 'old'
        ? null
        : config('7/anchors').catch(() => {
            problems.push('补丁锚点缺失')
            return null
          }),
    ])
    const tracks = {},
      clothes = {},
      hair = {},
      jobs = []
    for (const dir of ['side', 'front', 'back']) {
      tracks[dir] = [rule(1, cycle.seq[dir].slice(0, 4), dir), rule(0, [dir], dir)]
      if (dir === 'side' && mode !== 'old')
        tracks.side.unshift(rule(2, ['step', 'pass1', 'other', 'pass2'], 'side'))
    }
    // Work has no dedicated parts in this pack. The timer is independent of this track.
    tracks.work = [rule(1, ['work'], 'front'), rule(0, ['front'], 'front')]
    for (const { clothing: c, head: h } of actors) {
      if (!clothes[c]) {
        const kit = (clothes[c] = {})
        for (const name of new Set(
          Object.values(tracks)
            .flat()
            .flatMap((r) => r.sequence),
        )) {
          const extra = name.startsWith('pass')
          if (
            name === 'work' ||
            (extra && (c !== '1' || !patch?.parts || (mode === 'missing' && name === 'pass2')))
          )
            continue
          if (c === '1' && mode === 'base' && ['step', 'pass1'].includes(name)) continue
          const neck = extra ? patch.parts?.[name]?.neck : rig.bodyNeck[c]?.[name]
          if (!valid(neck) || neck[0] >= 368 || neck[1] >= 640) {
            problems.push(c + '-' + name + ' 颈点无效')
            continue
          }
          const file = extra ? '7/1-' + name : '5/parts/' + c + '-' + name
          jobs.push(
            load(file).then((part) => {
              if (!part) return
              const im = images.get(file)
              if (im.width !== 368 || im.height !== 640) {
                problems.push(file + ' 尺寸无效')
                return
              }
              kit[name] = { ...part, neck }
            }),
          )
        }
      }
      for (const v of ['side', 'front', 'back']) {
        const id = h + '-' + v,
          def = heads[id]
        if (!def || !valid(def.anchor) || !(def.scale > 0)) throw Error('头部配置 ' + id)
        jobs.push(
          load('4/' + def.file.replaceAll('\\', '/')).then((part) => {
            if (!part) throw Error('缺头 ' + id)
            hair[id] = { ...part, anchor: def.anchor, scale: def.scale }
          }),
        )
      }
    }
    const completed = await Promise.allSettled(jobs)
    for (const j of completed) if (j.status === 'rejected') throw j.reason
    const plans = {},
      bindings = [],
      transfer = []
    for (const actor of actors) {
      const row = {}
      for (const dir of Object.keys(tracks)) {
        const face = dir === 'work' ? 'front' : dir
        const head = hair[actor.head + '-' + face]
        let plan
        const catalog = {
          recipe,
          heads: { [actor.head]: head },
          clothes,
          profiles: { ordinary: tracks },
        }
        try {
          plan = resolveTrack(actor, dir, catalog)
        } catch (error) {
          if (!clothes[actor.clothing].front) throw error
          problems.push(actor.clothing + ' ' + dir + ' 缺基础姿态，使用正站')
          plan = resolveTrack(actor, 'work', {
            ...catalog,
            heads: { [actor.head]: hair[actor.head + '-front'] },
          })
        }
        const key = plan.slot
        row[dir] = key
        if (plans[key]) continue
        const item = (plans[key] = {
          signature: plan.signature,
          rule: plan.rule,
          missing: plan.missing,
          scale: plan.head.scale * recipe.headRatio,
        })
        if (have[key] === plan.signature) continue
        const canvas = new OffscreenCanvas(184 * plan.frames.length, 320)
        const ctx = canvas.getContext('2d')
        ctx.imageSmoothingQuality = 'high'
        const top = images.get(plan.head.file),
          [ax, ay] = plan.head.anchor
        item.names = []
        for (const [name, part] of plan.frames) {
          ctx.save()
          ctx.translate(item.names.length * 184, 0)
          ctx.scale(0.5, 0.5)
          ctx.beginPath()
          ctx.rect(0, 0, 368, 640)
          ctx.clip()
          ctx.drawImage(images.get(part.file), 0, 0)
          const [x, y] = part.neck,
            s = item.scale
          ctx.drawImage(top, x - ax * s, y - ay * s, top.width * s, top.height * s)
          ctx.restore()
          item.names.push(name)
        }
        item.bitmap = canvas.transferToImageBitmap()
        transfer.push(item.bitmap)
      }
      bindings.push(row)
    }
    port.postMessage({ plans, bindings, problems }, transfer)
  } finally {
    for (const image of images.values()) image.close()
  }
}
self.onmessage = async ({ data }) => {
  try {
    await update(data, data.port)
  } catch (e) {
    data.port.postMessage({ error: String(e) })
  } finally {
    data.port.close()
  }
}
