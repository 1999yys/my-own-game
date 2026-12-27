// Run from vNext with local C1–C3 inputs. Only writes independent test sprites here.
import { chromium } from 'playwright-core'
import { readFileSync, writeFileSync, copyFileSync } from 'node:fs'
const dest = 'test-scenes/r02/'
const path = (i, n) => 'artifacts/r02-c' + i + '/assets/' + n + '.png'
const files = {}
for (const [i, list] of [
  [1, ['table-a', 'stool-a']],
  [2, ['a', 'b'].flatMap((k) => ['frame-' + k + '-base', 'bedding-' + k, 'frame-' + k + '-front'])],
  [3, ['room', 'tea', 'sew', 'rail', 'chest', 'light-floor-a', 'light-floor-b', 'light-top-a']],
])
  for (const n of list)
    files[n] = 'data:image/png;base64,' + readFileSync(path(i, n)).toString('base64')
copyFileSync(path(3, 'room'), dest + 'room.png')
const browser = await chromium.launch({ channel: 'chrome' })
try {
  const result = await (
    await browser.newPage()
  ).evaluate(async (files) => {
    const images = {},
      out = {}
    for (const [n, url] of Object.entries(files)) {
      const img = new Image()
      img.src = url
      await img.decode()
      images[n] = img
    }
    function surface(w, h) {
      const c = document.createElement('canvas')
      c.width = w
      c.height = h
      const g = c.getContext('2d')
      g.imageSmoothingQuality = 'high'
      return g
    }
    function save(n, g) {
      out[n] = g.canvas.toDataURL().split(',')[1]
    }
    function sprite(n, w, h) {
      const i = images[n],
        g = surface(w, h || Math.round((w * i.height) / i.width))
      g.drawImage(i, 0, 0, w, g.canvas.height)
      return g
    }
    function light(n, g, m, x, y, power) {
      const { width: w, height: h } = g.canvas,
        mask = surface(w, h)
      mask.drawImage(images[m], -x, -y)
      const v = mask.getImageData(0, 0, w, h).data,
        u = g.getImageData(0, 0, w, h)
      for (let i = 0; i < v.length; i += 4)
        for (let j = 0; j < 3; j++)
          u.data[i + j] +=
            ((power * v[i]) / 255) * (u.data[i + j] * [0.38, 0.32, 0.19][j] + [58, 43, 17][j])
      g.putImageData(u, 0, 0)
      save(n, g)
    }
    // Local contact patches follow their own Tiled group. C3 ellipse sizes and opacity.
    function shade(g, boxes, blur) {
      g.save()
      g.filter = 'blur(' + blur + 'px)'
      for (const [x, y, w, h, a] of boxes) {
        g.fillStyle = 'rgba(39,15,8,' + a / 255 + ')'
        g.beginPath()
        g.ellipse(x, y, w, h, 0, 0, Math.PI * 2)
        g.fill()
      }
      g.restore()
    }
    for (const k of ['a', 'b']) {
      const g = surface(520, 160)
      g.drawImage(images.room, -560, -420)
      light('sun-' + k, g, 'light-floor-' + k, 560, 420, 0.94)
      const bed = sprite('frame-' + k + '-base', images['frame-' + k + '-base'].width)
      for (const n of ['bedding-' + k, 'frame-' + k + '-front']) bed.drawImage(images[n], 0, 0)
      images.bed = bed.canvas
      save('bed-' + k, sprite('bed', 246, 164))
    }
    for (const [n, boxes, feet, blur, r] of [
      [
        'bed',
        [[7, -18, 119, 30, 160]],
        [
          [-106, -1, 10, 4, 212],
          [106, -1, 10, 4, 212],
        ],
        10,
        2,
      ],
      ['chest', [[6, -6, 83, 18, 168]], [[0, -1, 72, 4, 215]], 8, 2],
      [
        'table',
        [[6, -10, 78, 19, 122]],
        [-1, 1].flatMap((i) => [
          [56 * i, 0, 7, 3, 202],
          [51 * i, -25, 7, 3, 202],
        ]),
        7,
        2,
      ],
      [
        'stool',
        [[3, -6, 34, 12, 129]],
        [-1, 1].flatMap((i) => [
          [21 * i, 0, 5, 3, 220],
          [18 * i, -13, 5, 3, 220],
        ]),
        5,
        1.5,
      ],
    ]) {
      const g = surface(340, 128)
      g.translate(170, 84)
      shade(g, boxes, blur)
      shade(g, feet, r)
      save(n + '-shade', g)
    }
    const rail = sprite('rail', 158),
      r = surface(180, 150)
    r.filter = 'blur(3px)'
    r.globalAlpha = 0.45
    r.drawImage(rail.canvas, 15, 155 - rail.canvas.height)
    r.filter = 'none'
    r.globalAlpha = 1
    r.drawImage(rail.canvas, 11, 150 - rail.canvas.height)
    save('rail', r)
    save('chest', sprite('chest', 145))
    for (const [n, w, h, x, y] of [
      ['table', 134, 100, 713, 377],
      ['stool', 59, 60, 727, 477],
    ]) {
      const g = sprite(n + '-a', w, h)
      save(n, g)
      light(n + '-lit', g, 'light-top-a', x, y, 0.58)
    }
    for (const n of ['sew', 'tea']) {
      const g = surface(110, 60),
        prop = sprite(n, 94)
      shade(g, [[55, 48, 47, 6, 182]], 2)
      g.drawImage(prop.canvas, 8, 52 - prop.canvas.height)
      save(n, g)
      if (n === 'sew') light('sew-lit', g, 'light-top-a', 725, 347, 0.58)
    }
    return out
  }, files)
  for (const [n, data] of Object.entries(result))
    writeFileSync(dest + n + '.png', Buffer.from(data, 'base64'))
} finally {
  await browser.close()
}
