import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
const dir = 'artifacts/r03-c/'
await mkdir(dir, { recursive: true })
const b = await chromium.launch({ channel: 'chrome' })
const p = await b.newPage({
  viewport: { width: 1440, height: 920 },
  permissions: ['clipboard-read', 'clipboard-write'],
})
const errors = []
p.on('pageerror', (e) => {
  console.log(e)
  errors.push(e.message)
})
p.setDefaultTimeout(7500)
const shot = async (n) => {
  await p.waitForTimeout(480)
  await p.screenshot({ path: dir + n + '.png' })
}
const click = (selector) => p.locator(selector).click()
try {
  await p.goto('http://127.0.0.1:5174/tools/library/index.html')
  await shot('overview')
  const search = p.locator('input')
  await search.fill('茶')
  await shot('tea')
  assert.equal(await p.locator('article h2').innerText(), '木制茶案')
  assert.match(await p.locator('article').innerText(), /实际摆放 · 4 处/)
  await click('#source')
  await shot('source')
  await p.keyboard.press('Escape')
  await search.fill('木凳')
  await p.selectOption('#scope', '条件复用')
  await click('[data-id="furniture.stool-b"].card')
  await click('#contrast')
  await shot('stools')
  await p.selectOption('#status', '候选')
  assert.equal(await p.locator('.card').count(), 3)
  await click('#clear')
  await search.fill('书生')
  await click('#copy')
  assert.equal(await p.evaluate(() => navigator.clipboard.readText()), 'actor.scholar')
  await shot('reader')
  await p.waitForTimeout(1450)
  await search.fill('facility.animal-shed')
  await shot('animals')
  await search.fill('facility.well')
  await shot('well')
  const buckets = p.locator('article .ref').filter({ has: p.locator('[data-id="utensil.bucket"]') })
  for (const owner of ['yard/well', 'r04-wells/spring', 'r04-wells/brook', 'r04-mills/river'])
    assert.equal(await buckets.filter({ hasText: owner }).count(), 1)
  await buckets.filter({ hasText: 'r04-mills/river' }).locator('button').click()
  assert.equal(await p.locator('article h2').innerText(), '木水桶')
  await shot('bucket')
  await search.fill('没有这种素材')
  await p.locator('.empty').waitFor()
  await click('#clear')
  await click('#rows')
  await p.getByRole('button', { name: /^动物/ }).click()
  assert.equal(await p.locator('.card').count(), 3)
  await shot('list')
  await click('#tiles')
  await click('#clear')
  await p.setViewportSize({ width: 390, height: 844 })
  await shot('mobile')
  await click('.card[data-id="actor.scholar"]')
  await shot('mobile-detail')
  await p.setViewportSize({ width: 1366, height: 768 })
  await p.goto('http://127.0.0.1:5174/')
  await p.locator('#loading').waitFor({ state: 'hidden' })
  for (const id of ['room', 'guest-a']) {
    await p.keyboard.press('F3')
    await p.selectOption('#scene-picker', id)
    await p.waitForFunction(
      (id) => JSON.parse(document.querySelector('#metrics').dataset.stats || '{}').area === id,
      id,
    )
    await p.keyboard.press('F3')
    await shot(id)
  }
  assert.deepEqual(errors, [])
  console.log('PASS', b.version())
} finally {
  await b.close()
}
