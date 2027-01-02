import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
const b = await chromium.launch({ channel: 'chrome' })
const p = await b.newPage({ viewport: { width: 1366, height: 850 } })
const errors = []
p.on('pageerror', (e) => errors.push(e.message))
const click = (name) =>
  p.getByRole('button', { name, exact: true }).click({ timeout: 3000 })
const shot = (name) =>
  p.screenshot({
    path: (process.env.E5_OUT || 'artifacts/r09-e5/') + name + '.png',
    fullPage: true,
  })
const debug = () => p.locator('summary').click()
try {
  await p.goto('http://127.0.0.1:5174/e5.html')
  await click('南山猎鹿')
  await click('过一天')
  await click('如实')
  await click('嘱咐保密')
  await shot('story')
  await debug()
  await click('重压')
  await click('模拟所选人物接触旅人')
  assert.doesNotMatch(await p.locator('aside').innerText(), /得知泄密/)
  await click('过路客')
  await shot('truth')
  await debug()
  await click('打听来处')
  assert.match(await p.locator('aside').innerText(), /得知泄密/)
  await click('照料')
  await click('约去茶摊')
  await click('推进到结果')
  assert.match(await p.locator('aside').innerText(), /缺席/)
  await click('再等半时辰')
  await click('回读 · 结果')
  await click('再等半时辰')
  assert.match(await p.locator('aside').innerText(), /同住家人患病/)
  await shot('arrival')
  await debug()
  await click('切至万人样本（重开）')
  await debug()
  await click('溪口猎兔')
  await click('南山猎鹿')
  const timings = await p.evaluate(async () => {
    const result = {}
    for (let i = 0; i < 12; i++) {
      for (const name of [
        '全部往事',
        '今天在溪口猎到了两只野兔',
        '如实',
        '近三日',
        '今天在南山猎到了一头鹿',
      ]) {
        const el = [...document.querySelectorAll('button')].find(
          (a) => a.textContent === name,
        )
        const t = performance.now()
        el.click()
        const sync = performance.now() - t
        await new Promise((r) =>
          requestAnimationFrame(() => requestAnimationFrame(r)),
        )
        ;(result[name] ??= []).push([sync, performance.now() - t])
      }
    }
    return result
  })
  for (const [key, v] of Object.entries(timings))
    console.log(
      key,
      [0, 1].map((i) => {
        const a = v.map((x) => x[i]).sort((a, b) => a - b)
        return [a[6], a.at(-1)]
      }),
    )
  await click('重置')
  await click('南山猎鹿')
  await click('夸大')
  await debug()
  await click('重压')
  await click('模拟所选人物接触旅人')
  await click('过路客')
  const known = () => p.locator('pre').innerText()
  assert.match(await known(), /"count": 3/)
  await click('如实')
  assert.match(await known(), /"count": 3/)
  await click('记下分支')
  await click('回读 · 手动')
  await click('模拟所选人物接触旅人')
  assert.match(await known(), /"count": 1/)
  assert.match(await known(), /"previous": 3/)
  await shot('correction')
  await debug()
  await click('约去茶摊')
  await click('推进到结果')
  await p.locator('#list button').first().click()
  await click('旅人 · 过路客')
  await click('如实')
  assert.match(await p.locator('#log').innerText(), /头一回听说/)
  await shot('listener')
  await click('如实')
  assert.match(await p.locator('#log').innerText(), /听说过/)
  await click('桥亭避雨')
  await click('十年后重逢')
  await click('全部往事')
  await p.locator('#list button').filter({ hasText: '桥亭' }).first().click()
  await click('如实')
  assert.match(await p.locator('#log').innerText(), /记不大清/)
  await click('老友 · 陈禾')
  await click('如实')
  assert.match(await p.locator('#log').innerText(), /旁边/)
  assert.deepEqual(errors, [])
} finally {
  await b.close()
}
