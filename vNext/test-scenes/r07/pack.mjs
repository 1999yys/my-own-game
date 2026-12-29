// Run from vNext. Convert C masks to local light patches and per-object lit frames.
import { chromium } from 'playwright-core'
import { readFileSync, writeFileSync } from 'node:fs'
const dir = 'test-scenes/r07/'
const { rooms } = JSON.parse(readFileSync(dir + 'layout.json'))
const names = {
  desk: '木桌',
  rail: '挂衣杆',
  work: '窗凳',
  dress: '衣凳',
  west: '西凳',
  east: '东凳',
  bucket: '水桶',
  chest: '衣箱',
  'bed-a': '木床',
  'bed-ab': '木床',
  'bed-b': '木床',
  shelf: '书架',
  crates: '箱筐',
  bale: '货包',
  pot: '笔筒',
  page: '纸笔',
  coins: '铜钱',
  ink: '砚台',
  abacus: '算盘',
  sew: '针线篮',
  book: '蓝册',
  ledger: '账册',
}
const config = {
  farm: ['贫苦农户', 'sew'],
  scholar: ['清寒读书人', 'book'],
  merchant: ['普通商人', 'ledger'],
}
const src = (f) => f.replace('../../test-scenes/r02/', '../r02/').replace('../r02-c1/assets/', '')
const url = (f) => 'data:image/png;base64,' + readFileSync(dir + src(f)).toString('base64')
const browser = await chromium.launch({ channel: 'chrome' })
const catalog = []
try {
  const page = await browser.newPage()
  for (const [k, r] of Object.entries(rooms)) {
    const [title, item] = config[k]
    console.time(k)
    const objects = [],
      frames = {}
    const add = (type, x, y, width = 0, height = 0, p = {}, name = type) =>
      objects.push({
        id: objects.length + 1,
        type,
        x,
        y,
        width,
        height,
        name,
        properties: Object.entries(p).map(([name, value]) => ({
          name,
          value,
          type:
            name === 'stand'
              ? 'object'
              : typeof value === 'number'
                ? 'float'
                : typeof value === 'boolean'
                  ? 'bool'
                  : 'string',
        })),
      })
    const box = (type, [x, y, a, b]) => add(type, x, y, a - x, b - y)
    const art = (id, file, x, y, w, h, depth) => {
      frames[id] = {
        file: '/test-scenes/' + (file.startsWith('../') ? file.slice(3) : 'r07/' + file),
      }
      add(
        'art',
        x,
        y,
        w,
        h,
        { frame: id, depth, shadow: 'none', occludes: depth > 400 && id !== item },
        id,
      )
    }
    box('floor', r.main)
    box('floor', r.door)
    add('spawn', ...r.spawn)
    const patches = await page.evaluate(
      async ({ files, objs }) => {
        const load = async (f) => {
          const i = new Image()
          i.src = f
          await i.decode()
          return i
        }
        const surface = (w, h) => {
          const c = document.createElement('canvas')
          c.width = w
          c.height = h
          return c.getContext('2d', { willReadFrequently: true })
        }
        const mask = async (f) => {
          const g = surface(1600, 900)
          g.drawImage(await load(f), 0, 0)
          return g.getImageData(0, 0, 1600, 900).data
        }
        const floor = await mask(files.floor),
          top = await mask(files.top),
          result = {}
        for (const [id, x, y, w, h] of [['sun', 0, 0, 1600, 900], ...objs]) {
          const g = surface(w, h)
          g.imageSmoothingQuality = 'high'
          g.drawImage(await load(files[id]), 0, 0, w, h)
          const a = g.getImageData(0, 0, w, h),
            d = a.data,
            ground = id === 'sun'
          let l = w,
            t = h,
            r = -1,
            b = -1
          for (let j = 0; j < h; j++)
            for (let i = 0; i < w; i++) {
              const idx = (j * w + i) * 4,
                z =
                  ((ground ? floor : top)[((j + y) * 1600 + x + i) * 4] / 255) *
                  (ground ? 0.97 : 0.62)
              if (!z || !d[idx + 3]) {
                if (ground) d[idx + 3] = 0
                continue
              }
              l = Math.min(l, i)
              t = Math.min(t, j)
              r = Math.max(r, i)
              b = Math.max(b, j)
              for (let q = 0; q < 3; q++)
                d[idx + q] += z * (d[idx + q] * [0.38, 0.32, 0.19][q] + [58, 43, 17][q])
            }
          if (r < 0) continue
          if (!ground) {
            l = t = 0
            r = w - 1
            b = h - 1
          }
          const patch = surface(r - l + 1, b - t + 1)
          patch.putImageData(a, -l, -t)
          result[id] = [l, t, r - l + 1, b - t + 1, patch.canvas.toDataURL().split(',')[1]]
        }
        return result
      },
      {
        files: {
          sun: url(r.base),
          floor: url(k + '-floor.png'),
          top: url(k + '-top.png'),
          ...Object.fromEntries(r.objects.map((o) => [o.id, url(o.file)])),
        },
        objs: r.objects.map((o) => [
          o.id,
          o.bottom[0] - Math.floor(o.size[0] / 2),
          o.bottom[1] - o.size[1],
          ...o.size,
        ]),
      },
    )
    for (const [id, p] of Object.entries(patches))
      writeFileSync(dir + k + '-' + id + '.png', Buffer.from(p.pop(), 'base64'))
    if (patches.sun) art('sun', k + '-sun.png', ...patches.sun, 1)
    art('contact', k + '-contact.png', 0, 0, 1600, 900, 2)
    for (const o of r.objects) {
      const [x, y] = o.bottom,
        [w, h] = o.size,
        id = o.id
      const depth = o.parent
        ? r.objects.find((b) => b.id === o.parent).bottom[1] + 1
        : (o.solid?.[3] ?? 100)
      art(
        id,
        patches[id] ? k + '-' + id + '.png' : src(o.file),
        x - Math.floor(w / 2),
        y - h,
        w,
        h,
        depth,
      )
      if (!o.solid) continue
      box('solid', o.solid)
      const stand = add('anchor', ...o.stand)
      add('inspect', x - w / 2, y - h, w, h, { uid: id, stand, detail: names[id] }, names[id])
    }
    for (const post of r.posts) box('solid', post)
    const root = '/test-scenes/r07/'
    const small = r.objects
      .filter((o) => o.parent)
      .map((o) => ({ id: o.id, name: names[o.id], half: o.halfWidth, offset: o.localBottom }))
    const neutral = src(r.objects.find((o) => o.id === item).file)
    const effects = patches[item]
      ? {
          neutral: {
            file: neutral.startsWith('../') ? '/test-scenes/' + neutral.slice(3) : root + neutral,
          },
        }
      : {}
    catalog.push({
      effects,
      id: 'r07-' + k,
      name: 'R07 · ' + title,
      map: root + k + '.tmj',
      frames,
      item,
      small,
    })
    console.timeEnd(k)
    writeFileSync(
      dir + k + '.tmj',
      JSON.stringify({
        type: 'map',
        orientation: 'orthogonal',
        width: 1600,
        height: 900,
        tilewidth: 1,
        tileheight: 1,
        infinite: false,
        layers: [
          { id: 1, type: 'imagelayer', name: '空房', image: src(r.base) },
          { id: 2, type: 'objectgroup', name: title, objects },
        ],
      }),
    )
  }
  writeFileSync(dir + 'catalog.json', JSON.stringify(catalog, null, 2))
} finally {
  await browser.close()
}
