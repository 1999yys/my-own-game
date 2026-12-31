import { readFileSync, writeFileSync } from 'node:fs'
import { chromium } from 'playwright-core'
const dir = 'test-scenes/r08d/',
  read = (f) => JSON.parse(readFileSync(f)),
  save = (f, v) => writeFileSync(dir + f, JSON.stringify(v))
const m = read('test-scenes/r08/street.tmj'),
  room = read('test-scenes/r07/farm.tmj')
const art = [],
  objects = []
function add(type, x, y, width = 0, height = 0, p = {}, name = type) {
  const id = objects.length + 1
  objects.push({
    id,
    type,
    name,
    x,
    y,
    width,
    height,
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
  return id
}
add('floor', 140, 1570, 3680, 766)
add('floor', 1360, 370, 1240, 1410)
add('spawn', 660, 2020)
add('entry', 2170, 530, 0, 0, { uid: 'porch', face: 'front' })
add(
  'door',
  2113,
  302,
  115,
  160,
  {
    uid: 'home',
    stand: add('anchor', 2170, 506),
    to: 'r08-inside',
    label: '进屋',
    connection: 'lab-d',
  },
  '住宅',
)
const decor = (gid, x, y, w) => {
  const a = m.layers.flatMap((l) => l.objects ?? []).find((o) => o.gid === gid)
  const h = (w * a.height) / a.width
  add('art', x, y, w, h, {
    shadow: 'none',
    occludes: gid !== 195,
    footOffset: gid === 194 ? 18 : 5,
  })
  objects.at(-1).gid = gid
  art.push({ gid, x, y, w })
  if (gid === 194) add('solid', x - 31, y - 43, 62, 32)
  if (gid < 194) add('solid', x - w * 0.39, y - 110, w * 0.78, 99)
}
for (const [x, y, w] of [
  [240, 1880, 420],
  [740, 1895, 510],
  [1240, 1870, 430],
  [2170, 470, 540],
  [3430, 1810, 510],
])
  decor(x === 740 || x === 3430 ? 193 : 192, x, y, w)
for (const [x, y, w] of [
  [103, 2160, 380],
  [521, 2320, 373],
  [1160, 2230, 385],
  [1530, 1740, 320],
  [2020, 1927, 368],
  [2260, 2310, 420],
  [2840, 2130, 372],
  [3100, 1735, 420],
  [3640, 2320, 368],
  [3850, 1990, 390],
  [1450, 690, 450],
  [2485, 1050, 385],
  [1710, 1100, 335],
  [2540, 505, 355],
  [1440, 1470, 300],
])
  decor(194, x, y, w)
for (const [x, y] of [
  [230, 1600],
  [829, 1650],
  [1308, 1590],
  [1550, 490],
  [1890, 375],
  [2440, 311],
  [2360, 1610],
  [2800, 1680],
  [3340, 1530],
  [3820, 1610],
  [1340, 924],
  [2650, 750],
  [2630, 1430],
  [3160, 2380],
  [1630, 2420],
  [3770, 2380],
])
  decor(195, x, y, 445)
const walls = [
  [0, 1687, 1350, 37],
  [2140, 1687, 1820, 37],
  [0, 460, 1960, 26],
  [2400, 460, 1560, 26],
]
for (const [x, y, w, h] of walls) add('solid', x, y - h, w, h)
m.width = 45
m.height = 28
m.layers = [
  { ...m.layers[0], width: 45, height: 28, data: Array(1260).fill(1) },
  { id: 2, name: '街巷', type: 'objectgroup', objects },
]
save('world.tmj', m)
objects.length = 0
add(
  'door',
  687,
  767,
  205,
  103,
  {
    uid: 'outside',
    stand: add('anchor', 790, 779),
    to: 'r08-junction',
    entry: 'porch',
    connection: 'lab-d',
    label: '出门',
  },
  '回街上',
)
for (const o of objects) {
  o.id += 500
  for (const p of o.properties) if (p.name === 'stand') p.value += 500
}
room.layers[0].image = '../r07/farm-empty.png'
room.layers[1].objects.push(...objects)
if (process.argv.includes('--map-only')) process.exit(0)
save('inside.tmj', room)
const b = await chromium.launch({ channel: 'chrome' })
try {
  const page = await b.newPage()
  const tiles = await page.evaluate(
    async ({ src, art, walls }) => {
      const img = new Image()
      img.src = src
      await img.decode()
      const out = {}
      for (let row = 0; row < 2; row++)
        for (let col = 0; col < 3; col++) {
          const c = document.createElement('canvas')
          c.width = 1320
          c.height = 1316
          const g = c.getContext('2d')
          g.translate(-col * 1320, -row * 1316)
          function fill(sx, sy, w, h, tint) {
            const p = document.createElement('canvas')
            p.width = w * 2
            p.height = h * 2
            const u = p.getContext('2d')
            for (const i of [1, -1])
              for (const j of [1, -1]) {
                u.setTransform(i, 0, 0, j, i < 0 ? w * 2 : 0, j < 0 ? h * 2 : 0)
                u.drawImage(img, sx, sy, w, h, 0, 0, w, h)
              }
            if (tint) {
              u.fillStyle = tint
              u.fillRect(0, 0, p.width, p.height)
            }
            return g.createPattern(p, 'repeat')
          }
          g.fillStyle = fill(340, 315, 390, 168, '#71843989')
          g.fillRect(0, 0, 3960, 2632)
          const main = new Path2D(
            'M-20 2020 L1380 2020 C1740 2020 1820 2080 2050 2080 S2440 1900 2830 1900 L4000 1900',
          )
          const fork = new Path2D('M1490 2025 C1770 1750 1920 1370 2075 1080 Q2180 840 2170 390')
          for (const [path, w] of [
            [main, 238],
            [fork, 158],
          ]) {
            g.strokeStyle = fill(250, 210, 449, 187)
            for (let n = 40; n >= 0; n -= 4) {
              g.lineWidth = w + n
              g.globalAlpha = n ? 0.17 : 1
              g.stroke(path)
            }
          }
          g.save()
          g.clip(
            new Path2D('M0 1880 H1360 L1390 1910 L1345 1960 L1375 2010 L1320 2080 L1340 2160 H0Z'),
          )
          g.fillStyle = fill(510, 539, 476, 130)
          g.fillRect(0, 1870, 1420, 300)
          g.restore()
          const wall = fill(240, 0, 489, 156)
          g.fillStyle = wall
          for (const [x, y, w] of walls) {
            g.save()
            g.translate(x, y - 156)
            g.fillRect(0, 0, w, 156)
            g.restore()
          }
          for (let x = 0; x < 3960; x += 700)
            g.drawImage(img, 425, 786, 700, 154, x, 2336, 700, 296)
          for (const { gid, x, y, w } of art) {
            g.save()
            g.translate(x, y - 14)
            g.scale(w * 0.51, w * 0.083)
            const d = g.createRadialGradient(0, 0, 0, 0, 0, 1)
            d.addColorStop(0, '#30170699')
            d.addColorStop(1, '#321a0800')
            g.fillStyle = d
            g.fillRect(-1, -1, 2, 2)
            g.restore()
          }
          out[row * 3 + col] = c.toDataURL('image/webp', 0.93).split(',')[1]
        }
      return out
    },
    {
      src: 'data:image/png;base64,' + readFileSync('public/dengshi/base.png').toString('base64'),
      art,
      walls,
    },
  )
  for (const [k, v] of Object.entries(tiles))
    writeFileSync(dir + k + '.webp', Buffer.from(v, 'base64'))
} finally {
  await b.close()
}
