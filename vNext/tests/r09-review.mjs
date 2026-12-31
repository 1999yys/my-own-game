import { chromium } from 'playwright-core'
import { writeFileSync, readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import assert from 'node:assert/strict'
const dir = 'artifacts/r09-b5-3/',
  src = 'artifacts/r09-b5-2/'
for (const [file, hash] of Object.entries(JSON.parse(readFileSync(src + 'locked.json'))))
  assert.equal(
    createHash('sha256')
      .update(readFileSync(src + file.replaceAll('\\', '/')))
      .digest('hex'),
    hash,
    file,
  )
const b = await chromium.launch({ channel: 'chrome' })
try {
  const p = await b.newPage({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 1 })
  await p.goto('http://127.0.0.1:5174/?b53')
  await p.locator('#loading').waitFor({ state: 'hidden' })
  await p.keyboard.press('F3')
  await p.selectOption('#scene-picker', 'r08-junction')
  await p.waitForFunction(() => document.querySelector('#b53')?.report().actors.length)
  await p.keyboard.press('F3')
  await p.keyboard.press('p')
  const sequence = []
  for (const k of ['d', 'a']) {
    await p.keyboard.down(k)
    for (let j = 0; j < 6; j++) {
      const file = 'walk-' + k + j + '.png'
      await p.screenshot({ path: dir + file })
      sequence.push([
        file,
        await p.evaluate(() => document.querySelector('#b53').report().actors[0]),
      ])
    }
    await p.keyboard.up(k)
  }
  const compare = await p.evaluate(async () => {
    const worker = new Worker('/test-scenes/r09/worker.ts', { type: 'module' })
    const output = []
    for (const look of ['A2', 'B1']) {
      const { port1, port2 } = new MessageChannel()
      const sheet = await new Promise((resolve) => {
        port1.onmessage = (e) => resolve(e.data.bitmap)
        worker.postMessage({ look, port: port2 }, [port2])
      })
      for (const [i, v] of ['front', 'back', 'side', 'step'].entries()) {
        const ref = new Image()
        ref.src = '/artifacts/r09-b5-2/frames/' + look + '-' + v + '.png'
        await ref.decode()
        for (const h of [80, 160]) {
          const w = (h * 92) / 160,
            c = new OffscreenCanvas(w, h).getContext('2d', { willReadFrequently: true })
          c.imageSmoothingQuality = 'high'
          c.drawImage(sheet, 184 * i, 0, 184, 320, 0, 0, w, h)
          const a = c.getImageData(0, 0, w, h).data
          c.clearRect(0, 0, w, h)
          c.drawImage(ref, 0, 0, w, h)
          const d = c.getImageData(0, 0, w, h).data
          let alpha = 0,
            total = 0,
            foot = -1,
            refFoot = -1
          for (let j = 3; j < a.length; j += 4) {
            alpha += Math.abs(a[j] - d[j])
            total += Math.max(a[j], d[j])
            if (a[j] >= 128) foot = Math.floor(j / (4 * w))
            if (d[j] >= 128) refFoot = Math.floor(j / (4 * w))
          }
          output.push({ look, v, h, foot, refFoot, alphaDiff: alpha / total })
        }
      }
      sheet.close()
    }
    worker.terminate()
    return output
  })
  writeFileSync(dir + 'review.json', JSON.stringify({ sequence, compare }, null, 2))
  console.log(
    sequence.map((x) => x[1][1]),
    Math.max(...compare.map((x) => x.alphaDiff)),
    Math.max(...compare.map((x) => Math.abs(x.foot - x.refFoot))),
  )
} finally {
  await b.close()
}
