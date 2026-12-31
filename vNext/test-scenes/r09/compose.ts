// B5-2 local candidates only. No reference frames are used as inputs.
type XY = [number, number]
type Part = { anchor: XY; scale: number; origin: XY; join: XY; soleLocal: XY }
type Rig = {
  mounts: { skinRGB: [number, number, number] }
  frame: XY
  sole: XY
  parts: Record<string, Part>
}
const base = '/artifacts/r09-b5-2/'

const views = ['front', 'back', 'side', 'step', 'side', 'step']
const far = new Set(['2-side', '2-step'])
function canvas(w: number, h: number) {
  const c = new OffscreenCanvas(w, h)
  return c.getContext('2d', { willReadFrequently: true })!
}
function check(id: string, p: XY, w: number, h: number) {
  if (
    !Array.isArray(p) ||
    p.length !== 2 ||
    !p.every(Number.isInteger) ||
    p[0] < 0 ||
    p[1] < 0 ||
    p[0] >= w ||
    p[1] >= h
  )
    throw Error(id + ' 越界 ' + p)
}
async function image(path: string) {
  try {
    const res = await fetch(base + path + '.png')
    return await createImageBitmap(await res.blob())
  } catch {
    throw Error('缺件 ' + path)
  }
}
export async function prepare() {
  const cfg: Rig = await (await fetch(base + 'anchors.json')).json()
  const [w, h] = cfg.frame
  if (w !== 368 || h !== 640) throw Error('制作框不符')
  check('sole', cfg.sole, w, h)
  const [red, green, blue] = cfg.mounts.skinRGB
  const parts = new Map<string, OffscreenCanvas[]>()
  await Promise.all(
    [...Object.keys(cfg.parts), ...[...far].map((k) => k + '-far')].map(async (key) => {
      const name = key.replace(/-far$/, '')
      const p = cfg.parts[name]!
      const [im, m] = await Promise.all([image('parts/' + key), image('mask/' + name)])
      const { width, height } = im
      if (width !== m.width || height !== m.height) throw Error(key + ' 遮罩尺寸')
      check(key + '.anchor', p.anchor, width, height)
      if (p.origin) {
        check(key + '.soleLocal', p.soleLocal, width, height)
        check(key + '.join', p.join, w, h)
        for (const i of [0, 1] as const)
          if (
            p.origin[i] + p.soleLocal[i] !== cfg.sole[i] ||
            p.origin[i] + p.anchor[i] !== p.join[i]
          )
            throw Error(key + ' 颈脚错位')
      } else if (!(p.scale > 0 && p.scale <= 1)) throw Error(key + ' scale')
      const normal = canvas(width, height),
        tan = canvas(width, height)
      normal.drawImage(im, 0, 0)
      tan.drawImage(m, 0, 0)
      im.close()
      m.close()
      const a = normal.getImageData(0, 0, width, height),
        mask = tan.getImageData(0, 0, width, height).data
      for (let i = 0; i < a.data.length; i += 4) {
        const weight = mask[i]! / 255
        a.data[i] = a.data[i]! * (1 - weight * (1 - red))
        a.data[i + 1] = a.data[i + 1]! * (1 - weight * (1 - green))
        a.data[i + 2] = a.data[i + 2]! * (1 - weight * (1 - blue))
      }
      tan.putImageData(a, 0, 0)
      parts.set(key, [normal.canvas, tan.canvas])
    }),
  )
  // Bounds of visible pixels, not the transparent padding of the cropped parts.
  const bounds = new Map<string, number[]>()
  for (const [key, [im]] of parts) {
    const { width, height } = im!
    const a = im!.getContext('2d')!.getImageData(0, 0, width, height).data
    let l = width,
      r = 0,
      t = height,
      b = 0
    for (let y = 0; y < height; y++)
      for (let x = 0; x < width; x++)
        if (a[(y * width + x) * 4 + 3]! >= 128) {
          l = Math.min(l, x)
          r = Math.max(r, x + 1)
          t = Math.min(t, y)
          b = Math.max(b, y + 1)
        }
    bounds.set(key, [l, t, r, b])
  }
  return function compose(look: string) {
    const atlas = canvas((w / 2) * views.length, h / 2)
    const c = atlas
    atlas.imageSmoothingQuality = 'high'
    views.forEach((v, i) => {
      const body = look[1] + '-' + v,
        head = look[0] + '-' + (v === 'step' ? 'side' : v)
      const bp = cfg.parts[body],
        hp = cfg.parts[head]
      if (!bp || !hp) throw Error('缺锚点 ' + (!bp ? body : head))
      atlas.save()
      atlas.translate(((i + (i >= 4 ? 1 : 0)) * w) / 2, 0)
      atlas.scale(i >= 4 ? -0.5 : 0.5, 0.5)
      atlas.beginPath()
      atlas.rect(0, 0, w, h)
      atlas.clip()
      function draw(key: string, x: number, y: number, s = 1) {
        const im = parts.get(key)![look.endsWith('晒') ? 1 : 0]!
        const [l, t, r, b] = bounds.get(key)!
        if (x + l! * s < 0 || y + t! * s < 0 || x + r! * s > w || y + b! * s > h)
          throw Error(key + ' 超出制作框')
        c.drawImage(im, x, y, Math.round(im.width * s), Math.round(im.height * s))
      }
      draw(body + (i >= 4 && far.has(body) ? '-far' : ''), ...bp.origin)
      const round = (n: number) => (n % 1 === 0.5 ? Math.round(n / 2) * 2 : Math.round(n))
      draw(
        head,
        bp.join[0] - round(hp.anchor[0] * hp.scale),
        bp.join[1] - round(hp.anchor[1] * hp.scale),
        hp.scale,
      )
      atlas.restore()
    })
    return atlas.canvas
  }
}
