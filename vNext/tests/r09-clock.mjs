import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'
const dir = 'artifacts/r09-c1/'
mkdirSync(dir, { recursive: true })
const browser = await chromium.launch({ channel: 'chrome' })
const p = await browser.newPage({ viewport: { width: 1600, height: 900 } })
p.setDefaultTimeout(9000)
const errors = [],
  marks = []
p.on('pageerror', (e) => {
  errors.push(e.message)
  console.log(e.message)
})
const click = (t) => p.locator('#c1').getByText(t, { exact: true }).click()
const shot = async (name) => {
  await p.screenshot({ path: dir + name + '.png' })
  const t = await p.locator('#c1').innerText()
  marks.push({ name, t })
  console.log(name, t.slice(15, 62))
}
const wait = (t) => p.locator('#c1').getByText(t).first().waitFor()
const key = (k) => p.keyboard.press(k)
const check = async (id) => {
  await p.waitForFunction(
    (id) => document.querySelector('#metrics').textContent.startsWith(id + ' '),
    id,
  )
  await p.waitForTimeout(500)
  assert.equal(await p.locator('#c1').count(), 1)
}
try {
  await p.goto('http://127.0.0.1:5174/?c1')
  await p.locator('#loading').waitFor({ state: 'hidden' })
  await click('重置 09:00')
  await shot('street')
  await p.check('#c1 input[type=checkbox]')
  await click('练武一时辰')
  await wait('75 分，余 45')
  await shot('fire')
  await click('存快照')
  await click('放弃')
  await click('读快照')
  await wait('75 分，余 45')
  await click('处理 15 分再续')
  await wait('练武完成')
  await click('暂停')
  await wait('11:15')
  await shot('finish')
  await click('重置 09:00')
  await key('F3')
  await check('r08-junction')
  await click('正常')
  const t0 = performance.now()
  for (let i = 0; i < 2; i++) {
    await p.mouse.click(800, 305)
    await p.waitForTimeout(800)
    await key('e')
    await check('r08-inside')
    if (!i) {
      await click('暂停')
      const elapsed = (performance.now() - t0) / 1000
      const seconds = await p.locator('#c1 #hour').innerText()
      const [h, m, s] = seconds.split('　')[0].split(':').map(Number)
      const gameSeconds = (h - 9) * 3600 + m * 60 + s
      marks.push({ elapsed, gameSeconds })
      assert.ok(Math.abs(gameSeconds - 15 * elapsed) < 8)
      await click('重置 09:00')
    }
    await click('跨日')
    await wait(i ? '端午挂艾' : '售粽')
    if (i) await shot('inside')
    const [x, y] = await p.evaluate(() =>
      document
        .querySelector('#metrics')
        .textContent.match(/CAM +([\d.]+) \/ ([\d.]+)/)
        .slice(1)
        .map(Number),
    )
    await p.mouse.click(790 - x + 800, 805 - y + 450)
    await p.waitForTimeout(1200)
    await key('e')
    await check('r08-junction')
    await wait(i ? '端午挂艾' : '售粽')
  }
  await key('F3')
  await click('跨日')
  await wait('撤摊')
  await shot('return')
  assert.deepEqual(errors, [])
  writeFileSync(dir + 'walk.json', JSON.stringify(marks, null, 2))
  console.log('PASS')
} catch (e) {
  console.log(await p.locator('#metrics').textContent())
  await shot('error')
  throw e
} finally {
  await browser.close()
}
