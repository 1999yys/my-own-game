import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
await mkdir('artifacts/inn', { recursive: true })
const browser = await chromium.launch({ channel: 'chrome' })
const p = await browser.newPage({ viewport: { width: 1600, height: 900 } })
p.setDefaultTimeout(8500)
const errors = []
p.on('pageerror', (e) => errors.push(e.message))
const press = (k) => p.keyboard.press(k)
const debug = () => press('F3')
const wait = (ms) => p.waitForTimeout(ms)
const metrics = p.locator('#metrics')
async function shot(name) {
  await debug()
  await wait(250)
  await p.screenshot({ path: 'artifacts/inn/' + name + '.png' })
  await debug()
}
async function walk(x, y, a = x, b = y) {
  await wait(500)
  const info = await metrics.innerText()
  const [, cx, cy] = info.match(/CAM ([\d.]+) \/ ([\d.]+)/)
  const z = info.startsWith('room') ? 900 / 824 : 1
  await p.mouse.click(800 + (x - cx) * z, 450 + (y - cy) * z)
  await p.waitForFunction(
    ([a, b]) => {
      const m = document.querySelector('#metrics').textContent.match(/XY +([\d.]+) \/ ([\d.]+)/)
      return m && Math.hypot(+m[1] - a, +m[2] - b) < 2
    },
    [a, b],
  )
}
try {
  await p.goto('http://127.0.0.1:5174/')
  await p.locator('#loading').waitFor({ state: 'hidden' })
  await debug()
  await walk(945, 500, 888, 574)
  await press('e')
  await walk(715, 400, 716, 500)
  await press('e')
  await metrics.filter({ hasText: 'XY  887.0 / 698.0' }).waitFor()
  await shot('C01')
  await walk(460, 287, 496, 424)
  await press('e')
  await p.getByText(/背后整架/).waitFor()
  await shot('C02')
  await walk(603, 637, 603, 637)
  await shot('pillar')
  await walk(890, 510, 887, 434)
  await press('e')
  await p.locator('#use').filter({ hasText: '起身' }).waitFor()
  await shot('seated')
  await press('e')
  await walk(1320, 257, 1242, 433)
  for (const [name] of [
    ['C05', '二楼回廊'],
    ['C03', '后院'],
  ]) {
    if (name === 'C03') await walk(1600, 220, 1540, 427)
    await press('e')
    const id = name === 'C03' ? 'yard' : 'gallery'
    await metrics.filter({ hasText: id + '   SQLite' }).waitFor()
    await shot(name)
    if (name === 'C05') await p.mouse.click(100, 740)
    await p.locator('#use').waitFor()
    await press('e')
    await metrics.filter({ hasText: 'room   SQLite' }).waitFor()
    assert.match(await metrics.innerText(), /^room/)
  }
  await walk(1370, 590, 1382, 542)
  await press('e')
  await p.getByText(/青花瓷壶/).waitFor()
  await walk(450, 296, 496, 424)
  await walk(887, 796, 887, 771)
  await press('e')
  await metrics.filter({ hasText: 'XY  716.0 / 548.0' }).waitFor()
  await walk(942, 500, 888, 574)
  assert.match(await p.innerText('#use'), /熄灭花灯/)
  assert.deepEqual(errors, [])
  console.log('PASS C01, C02 both routes, C03, C05, seat, pillar, tea, lamp state')
} catch (e) {
  console.error(await p.innerText('body'))
  throw e
} finally {
  await browser.close()
}
