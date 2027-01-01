import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
const dir = 'artifacts/r09-c234/'
mkdirSync(dir, { recursive: true })
const browser = await chromium.launch({ channel: 'chrome' })
const p = await browser.newPage({ viewport: { width: 1440, height: 900 } })
const errors = []
p.on('pageerror', (e) => errors.push(e.message))
p.setDefaultTimeout(6000)
const click = (t) => p.locator('#c234').getByText(t, { exact: true }).click()
const shot = (name) => p.screenshot({ path: dir + name + '.png' })
const body = () => p.locator('#life-body').innerText()
try {
  await p.goto('http://127.0.0.1:5174/?c234')
  await p.locator('#loading').waitFor({ state: 'hidden' })
  await p.waitForFunction(
    () =>
      [...document.querySelectorAll('#c234 img')].filter((i) => i.naturalWidth)
        .length === 3,
  )
  await click('播放')
  await p.waitForTimeout(1500)
  await click('暂停')
  await shot('morning')
  await click('到约定时刻')
  await shot('meet')
  await click('快进一天')
  assert.match(await body(), /到场/)
  await shot('day')
  for (const [k, val] of [
    ['及时', '15:50'],
    ['不通', '原因不明'],
    ['迟到', '16:35'],
  ]) {
    await p.check('[name=ill]')
    await p.selectOption('[name=post]', k)
    await click('重置')
    await click('到约定时刻')
    assert.match(await body(), /照料/)
    await shot('at-' + k)
    await click('快进一天')
    assert.match(await body(), /缺席/)
    assert.ok((await body()).includes(val))
    await shot('end-' + k)
    console.log(k, val)
  }
  await p.uncheck('[name=ill]')
  await p.check('[name=alert]')
  for (let n = 0; n < 30 && !(await body()).includes('应急'); n++)
    await click('下一事件')
  assert.match(await body(), /应急/)
  await click('存档')
  await click('快进一天')
  await click('读档')
  assert.match(await body(), /余工 180/)
  await shot('alarm')
  await p.uncheck('[name=alert]')
  await p.check('[name=early]')
  await click('到约定时刻')
  assert.match(await body(), /拒绝/)
  await p.uncheck('[name=early]')
  await p.selectOption('[name=goal]', '练拳')
  await click('下一事件')
  await click('下一事件')
  assert.match(
    await p.locator('#life-body article').first().innerText(),
    /练拳/,
  )
  await p.check('[name=food]')
  assert.match(await body(), /求助邻里/)
  await shot('food')
  for (const query of ['?c1', '']) {
    await p.goto('http://127.0.0.1:5174/' + query)
    await p.locator('#loading').waitFor({ state: 'hidden' })
    if (query) await p.waitForSelector('#c1')
    assert.equal(await p.locator('#c234').count(), 0)
  }
  assert.deepEqual(errors, [])
  console.log('PASS')
} finally {
  await browser.close()
}
