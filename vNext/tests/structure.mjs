import { chromium } from 'playwright-core'
import { mkdir } from 'node:fs/promises'
import assert from 'node:assert/strict'
const b = await chromium.launch({ channel: 'chrome' })
const p = await b.newPage({ viewport: { width: 1672, height: 941 } }),
  errors = []
p.on('pageerror', (e) => {
  console.log(e.message)
  errors.push(e)
})
const dir = 'artifacts/structure'
await mkdir(dir, { recursive: true })
const wait = (n) => p.waitForTimeout(n),
  key = (k) => p.keyboard.press(k),
  shot = async (n, clip) => {
    await wait(240)
    await p.screenshot({ path: dir + '/' + n + '.png', clip })
  }
try {
  p.setDefaultTimeout(8800)
  await p.goto('http://127.0.0.1:5174/')
  await p.locator('#loading').waitFor({ state: 'hidden' })

  async function touch(x, y, text) {
    await p.mouse.click(x, y)
    await p.locator('#use').filter({ hasText: text }).waitFor()
    await wait(420)
  }
  async function door(x, y, text, place) {
    await touch(x, y, text)
    await key('e')
    await p.locator('#place').filter({ hasText: place }).waitFor()
    await wait(400)
  }
  async function sizes(id) {
    for (const [width, height] of [
      [1366, 768],
      [1920, 1080],
      [2560, 1440],
    ]) {
      await p.setViewportSize({ width, height })
      await shot(id + '-' + width)
    }
    await p.setViewportSize({ width: 1672, height: 941 })
    await wait(320)
  }
  await door(711, 390, '进入同福', '大堂')
  await door(1615, 239, '后院', '后院')
  await shot('arrival')
  await shot('corner', { x: 0, y: 0, width: 455, height: 690 })
  await sizes('yard')
  await shot('yard')
  await key('F3')
  await key('p')
  await key('p')
  await shot('yard-debug')
  await key('h')
  for (const [x, label] of [
    [1380, 'hen'],
    [1575, 'rabbit'],
  ]) {
    await p.mouse.click(x, 418)
    await p.waitForFunction(() => document.querySelector('#metrics').dataset.activity === 'feed')
    await wait(950)
    await shot(label)
    await shot(label + '-close', { x: 1170, y: 235, width: 502, height: 520 })
    await key('a')
    await wait(160)
  }
  await key('h')
  await key('F3')
  await touch(1570, 620, '晾衣架')
  await key('e')
  await shot('wash')
  await door(256, 210, '厨房', '厨房')
  await shot('kitchen')
  await sizes('kitchen')
  await touch(1582, 669, '男寝')
  await shot('side')
  await shot('side-close', { x: 1170, y: 0, width: 502, height: 941 })
  await key('e')
  await p.getByText(/无人应答/).waitFor()
  await key('F3')
  await shot('kitchen-debug')
  await key('e')
  await p.locator('#place').filter({ hasText: '男寝' }).waitFor()
  await key('F3')
  await door(87, 799, '厨房', '厨房')
  await shot('return')
  await door(1555, 231, '后院', '后院')
  await shot('from-kitchen')
  await door(130, 402, '大堂', '大堂')
  assert.deepEqual(errors, [])
  console.log('PASS scale, C03 C04 C15, privacy, separate feeding and wash')
} catch (e) {
  console.log(await p.innerText('body'))
  await shot('failed')
  throw e
} finally {
  await b.close()
}
