import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
const b = await chromium.launch({ channel: 'chrome' })
const p = await b.newPage({ viewport: { width: 1366, height: 768 } })
const errors = []
p.on('pageerror', (e) => {
  errors.push(e.message)
  console.log(e.message)
})
p.setDefaultTimeout(5000)
const wait = (n) => p.waitForTimeout(n)
const key = (k) => p.keyboard.press(k)
const shot = async (name) => {
  await wait(280)
  await p.screenshot({ path: 'artifacts/r09-f4/' + name + '.png' })
}
const click = (name) => p.getByRole('button', { name, exact: true }).click()
const near = async () => {
  await p.waitForSelector('.f4-tag')
  const pos = await p.locator('.f4-tag').boundingBox()
  await p.mouse.click(pos.x + pos.width / 2, pos.y + pos.height + 46)
  await p.waitForSelector('#use:not([hidden])')
  await wait(500)
}
const bubble = () => p.locator('.f4-bubble').textContent()
try {
  await p.goto('http://127.0.0.1:5174/?f4')
  await p.waitForSelector('.f4-tag')
  await wait(500)
  await shot('street')
  await near()
  const timings = await p.evaluate(() => {
    const result = {}
    for (let i = 0; i < 31; i++) {
      for (const [name, run] of [
        ['open', () => document.querySelector('#use').click()],
        [
          'book',
          () =>
            [...document.querySelectorAll('#f4 button')]
              .find((b) => b.textContent === '见闻录')
              .click(),
        ],
        [
          'filter',
          () =>
            [...document.querySelectorAll('#f4 section button')]
              .find((b) => b.textContent.includes('鲤鱼'))
              .click(),
        ],
      ]) {
        document.body.offsetHeight
        const start = performance.now()
        run()
        document.body.offsetHeight
        ;(result[name] ??= []).push(+(performance.now() - start).toFixed(2))
      }
    }
    return result
  })
  for (const [k, v] of Object.entries(timings)) {
    v.sort((a, b) => a - b)
    console.log(k, v[15], v[29], v[30])
  }
  await key('Escape')
  await key('e')
  await click('分享 · 野兔')
  await shot('chat')
  await key('Escape')
  await key('F4')
  await click('08 猎户')
  await click('关闭')
  await key('e')
  await click('见闻录')
  await click('南山 · 野兔')
  await click('夸大')
  assert.match(await bubble(), /四只/)
  await key('e')
  await click('见闻录')
  await click('南山 · 野兔')
  await click('分享')
  assert.match(await bubble(), /记混/)
  await key('e')
  await click('见闻录')
  await click('南山 · 野兔')
  await click('分享')
  assert.match(await bubble(), /上回你说/)
  await shot('repeated')
  await p.keyboard.down('a')
  await wait(250)
  await p.keyboard.up('a')
  assert.equal(await p.locator('#f4 section button').count(), 0)
  await click('入夜 · 上房顶')
  await p.waitForSelector('.ridge .f4-bar')
  await wait(900)
  await shot('quiet')
  await click('说几句')
  await click('你会唱曲儿么？')
  await shot('song')
  await click('你唱两句我听听？')
  assert.equal(
    await p.getByText('你唱两句我听听？', { exact: true }).count(),
    0,
  )
  await click('明儿我想进趟山。')
  await shot('plan')
  for (const [width, height] of [
    [1920, 1080],
    [1280, 720],
    [1366, 768],
  ]) {
    await p.setViewportSize({ width, height })
    await wait(130)
    const r = await p.locator('.f4-bubble').boundingBox()
    assert.ok(
      r &&
        r.x >= 0 &&
        r.y >= 0 &&
        r.y + r.height < height * 0.35 &&
        r.x + r.width <= width,
    )
  }

  await key('Escape')
  assert.equal(await p.locator('.ridge #f4 section:empty').count(), 1)
  await click('F4 核对')
  await click('记录快照')
  await click('读回')
  await click('关闭')
  await click('回到街口')
  await click('隔日重逢')
  await wait(700)
  await near()
  console.log(await bubble())
  await shot('care')
  assert.match(await bubble(), /去成/)
  await p.locator('#use').click()
  await click('那天的事，我不大想说。')
  await key('e')
  await click('去了。走了大半天，回来脚底磨了个泡。')
  await shot('answer')
  await p.mouse.click(460, 512)
  assert.equal(await p.locator('#f4 section button').count(), 0)
  const cdp = await p.context().newCDPSession(p)
  const listeners = async () => {
    const { result } = await cdp.send('Runtime.evaluate', {
      expression: 'window',
    })
    const { listeners } = await cdp.send('DOMDebugger.getEventListeners', {
      objectId: result.objectId,
    })
    return listeners.filter((l) => l.type === 'keydown').length
  }
  const samples = []
  for (let i = 0; i < 6; i++) {
    await click('入夜 · 上房顶')
    await p.waitForSelector('.ridge .f4-bar')
    await key('e')
    await key('Escape')
    assert.equal(await p.locator('.ridge .f4-bar').count(), 1)
    const roofKeys = await listeners()
    await click('回到街口')
    await p.waitForSelector('.f4-tag')
    assert.equal(await p.locator('#f4').count(), 1)
    assert.equal(await p.locator('.f4-bubble').count(), 1)
    assert.equal(await bubble(), '')
    samples.push([roofKeys, await listeners()])
  }
  console.log('window keydown roof/street', JSON.stringify(samples))
  assert.ok(samples.every((a) => String(a) === String(samples[0])))
  await click('入夜 · 上房顶')
  await click('说几句')
  await click('还坐么？')
  await click('再坐会儿。')
  await wait(3300)
  await shot('solo')
  await key('Escape')
  await p.locator('#place').filter({ hasText: '回廊' }).waitFor()
  assert.equal(await p.locator('#f4').count(), 0)
  assert.equal(
    await p.evaluate(() => localStorage.getItem('qixia:inn08:rehearsal:1')),
    null,
  )
  assert.deepEqual(errors, [])
  console.log('F4 passed')
} finally {
  await b.close()
}
