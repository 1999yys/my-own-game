// From vNext. Only read local E1 inputs and R02-D maps. No upstream script execution.
import { readFileSync, writeFileSync, copyFileSync } from 'node:fs'
import { chromium } from 'playwright-core'
const out = 'test-scenes/r02/e1/'
const json = (file) => JSON.parse(readFileSync(file, 'utf8'))
const save = (name, value) => writeFileSync(out + name, JSON.stringify(value, null, 2) + '\n')
const base = (k) => 'artifacts/r02-e1-' + k + '/'
const asset = (k, n) => base(k) + 'assets/' + n + '.png'
const [a, b, c, d] = [...'abcd'].map((k) => json(base(k) + 'anchors.json'))
const poses = {},
  files = []
function pose(key, src, size, points, mask) {
  const { hip, soles } = points
  poses[key] = { size, hip, soles }
  if (!mask) {
    copyFileSync(src, out + key + '.png')
    return
  }
  files.push({ key, src, mask })
}
const h = a.people.hero,
  size = a.pairs.HA.size
const project = (p) => p.map((n, i) => Math.round((n * size[i]) / h.crop[i + 2]))
pose('hero-front', asset('a', 'hero'), size, { hip: project(h.hip), soles: h.soles.map(project) })
const back = b.actors.back
pose('hero-back', asset('b', 'back'), back.size, back.display, asset('b', 'back-leg-mask'))
for (const state of c.states)
  pose(
    'hero-side-' + state.id,
    base('c') + 'frames/' + state.id + '.png',
    c.display,
    b.actors.side.display,
  )
for (const [key, v] of Object.entries(d.actors))
  if (!key.startsWith('hero-'))
    pose(key, asset('d', key), v.size, v.display, asset('d', key + '-behind-mask'))
for (const n of ['tray-one', 'tray-two', 'stool-a', 'stool-b'])
  copyFileSync(asset(n.startsWith('tray') ? 'c' : 'b', n), out + n + '.png')
// Split at source density before the engine builds its per-scene atlas.
const browser = await chromium.launch({ channel: 'chrome' })
try {
  const page = await browser.newPage()
  const uri = (f) => 'data:image/png;base64,' + readFileSync(f).toString('base64')
  for (const { key, src, mask } of files) {
    const parts = await page.evaluate(
      async (urls) => {
        const [actor, matte] = await Promise.all(
          urls.map(async (url) => {
            const img = new Image()
            img.src = url
            await img.decode()
            const canvas = document.createElement('canvas')
            canvas.width = img.width
            canvas.height = img.height
            const ctx = canvas.getContext('2d')
            ctx.drawImage(img, 0, 0)
            return ctx
          }),
        )
        const { width: w, height: h } = actor.canvas
        if (w !== matte.canvas.width || h !== matte.canvas.height) throw Error('mask dimensions')
        const pixels = actor.getImageData(0, 0, w, h),
          m = matte.getImageData(0, 0, w, h).data
        const front = actor.getImageData(0, 0, w, h)
        let split = false
        for (let i = 0; i < m.length; i += 4) {
          if (m[i] >= 128) {
            front.data[i + 3] = 0
            split = true
          } else pixels.data[i + 3] = 0
        }
        return (split ? [front, pixels] : [front]).map((frame) => {
          actor.putImageData(frame, 0, 0)
          return actor.canvas.toDataURL().split(',')[1]
        })
      },
      [uri(src), uri(mask)],
    )
    parts.forEach((data, i) =>
      writeFileSync(out + key + (i ? '-behind' : '') + '.png', Buffer.from(data, 'base64')),
    )
    if (parts.length === 2) poses[key].behind = true
  }
} finally {
  await browser.close()
}
const chairs = Object.fromEntries(
  Object.entries(d.chairs).map(([id, { size, seat }]) => [id, { size, seat }]),
)
save('poses.json', { poses, chairs, order: c.order, duration: c.durationMs, traySize: c.traySize })
for (const k of ['a', 'b']) {
  const m = json(out + '../' + k + '.tmj')
  m.layers[0].image = '../room.png'
  for (const l of m.layers.filter((l) => l.name.startsWith('stool-'))) {
    if (k === 'b' && l.name === 'stool-2') continue
    const side = k === 'b'
    if (side) {
      l.offsetx = c.fixedRoom.stool[0] + Math.floor(chairs.a.size[0] / 2)
      l.offsety = c.fixedRoom.ground
    }
    const seat = l.objects.find((o) => o.type === 'inspect')
    seat.type = 'seat'
    seat.properties.push({
      type: 'string',
      name: 'face',
      value: side ? 'right' : l.name === 'stool-1' ? 'back' : 'front',
    })
    const anchor = l.objects.find((o) => o.type === 'anchor')
    anchor.x = 0
    anchor.y = 16
    // Conservative footprint covers both test stool widths.
    const solid = l.objects.find((o) => o.type === 'solid')
    solid.x = -32
    solid.width = 64
  }
  save(k + '.tmj', m)
}
