import { chromium } from 'playwright-core'
import { writeFile, mkdir } from 'node:fs/promises'
import assert from 'node:assert/strict'
const dir = 'artifacts/r02-e1-e/'
await mkdir(dir, { recursive: true })
const browser = await chromium.launch({ channel: 'chrome' })
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } })
const errors = [],
  timeline = []
page.on('pageerror', (e) => {
  errors.push(e.message)
  console.log(e.message)
})
page.on('response', (r) => {
  if (r.status() >= 400) errors.push(r.url())
})
const press = (k) => page.keyboard.press(k),
  wait = (n) => page.waitForTimeout(n),
  click = (x, y) => page.mouse.click(x, y)
const now = () => page.evaluate(() => Math.round(performance.now()))
let start = 0
const shot = async (n) => {
  const pose = await page.getAttribute('#use', 'data-pose')
  const ms = (await now()) - start
  await page.screenshot({ path: dir + n + '.png' })
  timeline.push({ n, ms, pose })
  console.log(n, ms, pose)
}
async function pick(k) {
  await press('F3')
  const id = k === 'street' ? k : 'r02-e1-' + k
  await page.selectOption('#scene-picker', id)
  await page.waitForFunction(
    (id) => JSON.parse(document.querySelector('#metrics').dataset.stats || '{}').area === id,
    id,
  )
  await press('F3')
  await wait(130)
}
async function at(x, y) {
  await press('F3')
  await page
    .locator('#metrics')
    .filter({ hasText: 'XY  ' + x.toFixed(1) + ' / ' + y.toFixed(1) })
    .waitFor()
  await press('F3')
  await wait(100)
}
async function pose(value) {
  await page.waitForFunction((s) => document.querySelector('#use').dataset.pose === s, value)
  await wait(55)
}
const stand = async () => {
  await pose(undefined)
}
async function sit(x, y, face) {
  await click(x, y - 26)
  await at(x, y + 16)
  await press('e')
  await pose('hero/' + face + '/a/rest/idle')
}
try {
  page.setDefaultTimeout(7500)
  await page.goto('http://127.0.0.1:5174/')
  await page.locator('#loading').waitFor({ state: 'hidden' })
  await pick('a')
  await sit(1105, 665, 'front')
  await shot('front')
  await press('c')
  await pose('cook/front/a/rest/idle')
  await shot('front-cook')
  await press('b')
  await pose('cook/front/b/rest/idle')
  await shot('front-cook-b')
  await press('c')
  await pose('seller/front/b/rest/idle')
  await shot('front-seller-b')
  await press('e')
  await stand()
  await sit(1105, 665, 'front')
  await press('e')
  await stand()
  await shot('front-up')
  await click(756, 660)
  await at(756, 660)
  await page.keyboard.down('w')
  await wait(700)
  await page.keyboard.up('w')
  await press('e')
  await pose('hero/back/a/rest/idle')
  await shot('back')
  await press('c')
  await press('c')
  await pose('seller/back/a/rest/idle')
  await shot('back-seller')
  await press('c')
  await page.keyboard.down('s')
  await wait(350)
  await page.keyboard.up('s')
  await stand()
  await shot('back-up')
  await click(790, 792)
  await at(790, 792)
  await pick('b')
  await sit(736, 659, 'right')
  const hero = 'hero/right/a/'
  await shot('side')
  for (const actor of ['cook', 'seller']) {
    await press('c')
    await pose(actor + '/right/a/rest/idle')
    await shot('side-' + actor)
    await press('b')
    await pose(actor + '/right/b/rest/idle')
    await shot('side-' + actor + '-b')
    await press('b')
  }
  await press('c')
  await pose(hero + 'rest/idle')
  start = await now()
  await press('t')
  await press('t')
  for (const [i, s] of ['rest', 'hold', 'sip', 'hold', 'rest'].entries()) {
    await pose(hero + s + (i === 4 ? '/idle' : '/playing'))
    await shot('tea-' + i)
  }
  await press('e')
  await stand()
  await shot('tea-5')
  await sit(736, 659, 'right')
  await press('t')
  await pose(hero + 'hold/playing')
  await press('e')
  await stand()
  await shot('hold-stop')
  await sit(736, 659, 'right')
  await press('t')
  await pose(hero + 'sip/playing')
  await pick('a')
  await pick('b')
  await stand()
  await shot('reset')
  await sit(736, 659, 'right')
  await wait(1400)
  await pose(hero + 'rest/idle')
  await shot('again')
  await click(790, 792)
  await at(790, 792)
  await stand()
  await pick('street')
  assert.deepEqual(errors, [])
  console.log('PASS')
} catch (e) {
  await shot('issue')
  console.log(await page.locator('body').innerText(), errors)
  throw e
} finally {
  await writeFile(
    dir + 'timeline.json',
    JSON.stringify({ chrome: browser.version(), timeline, errors }, null, 2),
  )
  await browser.close()
}
