import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'

const dir = process.env.DENGSHI_REGRESSION === '1' ? 'artifacts/regression' : 'artifacts'
await mkdir(dir, { recursive: true })
const b = await chromium.launch({ channel: 'chrome' })
try {
  for (const dpr of [1, 2]) {
    const page = await b.newPage({ viewport: { width: 1366, height: 768 }, deviceScaleFactor: dpr })
    const errors = []
    page.on('pageerror', (e) => errors.push(e.message))
    page.on('response', (r) => {
      if (r.status() >= 400) errors.push(r.url())
    })
    page.setDefaultTimeout(12000)
    const press = (k) => page.keyboard.press(k)
    const wait = (ms) => page.waitForTimeout(ms)
    const until = async (label) =>
      page.waitForFunction((s) => document.body.innerText.includes(s), label)
    const position = async () =>
      page.evaluate(() => {
        const m = document.querySelector('#metrics').textContent.match(/XY +([\d.]+) \/ ([\d.]+)/)
        return m ? [Number(m[1]), Number(m[2])] : []
      })
    async function at(x, y) {
      await until('XY  ' + x.toFixed(1) + ' / ' + y.toFixed(1))
    }
    async function screenshot(name) {
      await wait(180)
      await page.screenshot({ path: dir + '/' + name + '.png' })
    }
    await page.goto('http://127.0.0.1:5174/')
    await page.locator('#loading').waitFor({ state: 'hidden' })
    for (const [width, height] of [
      [1366, 768],
      [1920, 1080],
    ]) {
      await page.setViewportSize({ width, height })
      const size = width + 'x' + height + '@' + dpr
      await wait(320)
      const dimensions = await page
        .locator('canvas')
        .evaluate((c) => [c.clientWidth, c.clientHeight, c.width, c.height])
      assert.deepEqual(dimensions, [width, height, width * dpr, height * dpr])
      await screenshot('street-' + size)
      await press('F3')
      await until('SQLite ✓')
      await at(836, 632)
      const click = (u, v) => page.mouse.click(width * u, height * v)
      // Same CSS fractions after resize and across DPR. Real pointer events, no position injection.
      await click(0.568, 0.52)
      await at(888, 574)
      await press('e')
      await until('熄灭花灯')
      if (width === 1366 && dpr === 1) await screenshot('debug')
      await press('F3')
      if (width === 1366 && dpr === 1) await screenshot('lit')
      await page.locator('#use').click()
      await until('点亮花灯')
      await press('F3')
      await page.keyboard.down('d')
      await wait(540)
      await page.keyboard.up('d')
      const [wall] = await position()
      assert.ok(wall > 915 && wall < 919, 'lamp ' + wall)
      await page.keyboard.down('ArrowDown')
      await wait(1280)
      await page.keyboard.up('ArrowDown')
      const [, river] = await position()
      assert.ok(river >= 778 && river <= 780, 'river ' + river)
      await page.keyboard.down('a')
      await wait(700)
      await page.keyboard.up('a')
      assert.ok((await position())[0] < wall - 50)
      await wait(400)
      await click(0.45, 0.37)
      await at(716, 500)
      await press('e')
      await until('room   SQLite')
      await at(887, 698)
      await press('F3')
      if (width === 1920 && dpr === 1) await screenshot('hall')
      await click(0.5, 0.884)
      await until('返回灯市街')
      await press('e')
      await until('灯市街 · 客栈前')
      await wait(300)
      await press('F3')
      await at(716, 548)
      await press('e')
      await until('room   SQLite')
      await page.reload()
      await page.locator('#loading').waitFor({ state: 'hidden' })
      await press('F3')
      await at(836, 632)
      // Quantizing the camera to buffer pixels introduces <1 unit of error.
      const initial = await page.locator('#metrics').textContent()
      assert.ok(Math.abs(Number(initial.match(/CAM ([\d.]+)/)[1]) - 836) < 1)
      // A blank ground click travels past the reader. An unrelated wall click cannot cancel it.
      await click(0.72, 0.647)
      await wait(200)
      await click(0.18, 0.07)
      await page.waitForFunction(() =>
        /CAM 87[12]\./.test(document.querySelector('#metrics').textContent),
      )
      await page.waitForFunction(() => {
        const match = document.querySelector('#metrics').textContent.match(/XY +([\d.]+)/)
        return Number(match?.[1]) > 1183
      })
      const [x, y] = await position()
      assert.ok(x > 1183 && x < 1192 && y >= 600 && y <= 606, 'ground ' + x + ',' + y)
      await page.reload()
      await page.locator('#loading').waitFor({ state: 'hidden' })
      assert.deepEqual(errors, [])
      console.log(
        'PASS',
        size,
        'ground, follow, lamp, keyboard, wall, river, door, exit, re-entry, reload',
      )
    }
    await page.close()
  }
} finally {
  await b.close()
}
