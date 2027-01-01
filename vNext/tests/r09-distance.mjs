import { chromium } from 'playwright-core'
import { mkdirSync, writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'
const dir = 'artifacts/r09-c5/'
mkdirSync(dir, { recursive: true })
const b = await chromium.launch({ channel: 'chrome' })
const p = await b.newPage({ viewport: { width: 1440, height: 900 } })
const errors = []
p.on('pageerror', (e) => errors.push(e.message))
p.setDefaultTimeout(7000)
const box = p.locator('#c5'),
  click = (t) => box.getByText(t, { exact: true }).click()
const body = () => box.locator('section').innerText()
const shot = (name) => p.screenshot({ path: dir + name + '.png' })
const next = () => click('下一事件')
try {
  await p.goto('http://127.0.0.1:5174/?c5')
  await p.locator('#loading').waitFor({ state: 'hidden' })
  await click('同镇走远')
  assert.match(await body(), /同镇简化/)
  await click('返回石街')
  assert.match(await body(), /90\/240/)
  await click('离开去邻镇')
  for (let i = 0; i < 4; i++) await next()
  assert.match(await body(), /在途跟进/)
  await shot('travel')
  await click('存快照')
  await next()
  await click('读快照')
  assert.match(await body(), /在途跟进/)
  await next()
  assert.match(await body(), /邻镇见面/)
  await click('到次年正月')
  await shot('away')
  assert.doesNotMatch(await body(), /重逢得知/)
  await click('返回石街')
  assert.match(await body(), /重逢得知/)
  await shot('home')
  await p.getByLabel('信件').selectOption('失联')
  await click('离开去邻镇')
  await click('＋一天')
  assert.doesNotMatch(await body(), /收到周平/)
  await p.getByLabel('人口').selectOption('10000')
  await p.check('#c5 input')
  const samples = []
  for (let i = 0; i < 4; i++) {
    await click('重置')
    await click('离开去邻镇')
    await click('到次年正月')
    await p.evaluate(() => {
      const button = [...document.querySelectorAll('#c5 button')].find(
        (b) => b.textContent === '返回石街',
      )
      button.addEventListener(
        'click',
        () => {
          const t = performance.now()
          requestAnimationFrame(() =>
            requestAnimationFrame(
              () => (window.responseMs = performance.now() - t),
            ),
          )
        },
        { capture: true, once: true },
      )
      delete window.responseMs
    })
    await click('返回石街')
    await p.waitForFunction(() => window.responseMs > 0)
    assert.match(await body(), /记账/)
    samples.push(
      await p.evaluate(() => ({
        logic: Number(document.querySelector('#c5 .cost').dataset.ms),
        twoFrames: window.responseMs,
      })),
    )
  }
  await shot('stress')
  for (const query of ['?c1', '?c234', '']) {
    await p.goto('http://127.0.0.1:5174/' + query)
    await p.locator('#loading').waitFor({ state: 'hidden' })
    if (query) await p.waitForSelector('#' + query.slice(1))
    assert.equal(await box.count(), 0)
  }
  assert.deepEqual(errors, [])
  console.log('PASS', samples)
  writeFileSync(
    dir + 'browser.json',
    JSON.stringify({ chrome: b.version(), samples }, null, 2),
  )
} finally {
  await b.close()
}
