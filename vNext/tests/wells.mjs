import { chromium } from 'playwright-core'
import { mkdir, writeFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
const dir = 'artifacts/r04-b/'
await mkdir(dir, { recursive: true })
const browser = await chromium.launch({ channel: 'chrome' })
const p = await browser.newPage({ viewport: { width: 1672, height: 941 } })
const errors = [],
  report = []
p.on('pageerror', (e) => errors.push(e.message))
p.setDefaultTimeout(12000)
const key = (k) => p.keyboard.press(k),
  wait = (n) => p.waitForTimeout(n)
const pick = async (id) => {
  await p.selectOption('#scene-picker', id)
  await p.waitForFunction(
    (id) => JSON.parse(document.querySelector('#metrics').dataset.stats || '{}').area === id,
    id,
  )
  await wait(400)
}
const shot = async (name) => {
  const info = await p
    .locator('#metrics')
    .evaluate((el) => [
      el.textContent.match(/XY[^\n]+/)?.[0],
      el.dataset.activity,
      el.dataset.claims,
      el.dataset.extra?.split('\n')[1],
    ])
  report.push([name, ...info])
  console.log(name, ...info)
  await p.screenshot({ path: dir + name + '.png' })
}
const state = async (uid) =>
  p.waitForFunction((uid) => {
    const { activity, extra, claims } = document.querySelector('#metrics').dataset
    return uid
      ? activity === 'water' && claims === '1' && extra.includes(uid)
      : activity === '' && claims === '0'
  }, uid)
const buckets = async () =>
  Promise.all(
    [
      [899, 584],
      [642, 800],
    ].map(([x, y]) => p.screenshot({ clip: { x: x - 13, y: y - 43, width: 26, height: 41 } })),
  )
const move = async (k, axis, threshold, sign = 1) => {
  await p.keyboard.down(k)
  await p.waitForFunction(
    ([axis, threshold, sign]) =>
      Number(
        document.querySelector('#metrics').textContent.match(/XY\s+([\d.]+)\s+\/\s+([\d.]+)/)?.[
          axis
        ],
      ) *
        sign >=
      threshold * sign,
    [axis, threshold, sign],
  )
  await p.keyboard.up(k)
}
try {
  await p.goto('http://127.0.0.1:5174/')
  await p.locator('#loading').waitFor({ state: 'hidden' })
  await key('F3')
  await pick('r04-wells')
  await shot('debug')
  await key('h')
  await wait(240)
  await shot('both')
  const rest = await buckets()
  async function check(active) {
    const actual = await buckets()
    for (const i of [0, 1])
      assert.equal(actual[i].equals(rest[i]), active !== i, 'bucket ' + i + ' active ' + active)
  }
  await p.mouse.click(822, 520)
  await state('spring')
  await wait(310)
  await shot('spring')
  await check(0)
  await state('')
  await wait(150)
  await check(-1)
  await move('s', 2, 819)
  await move('a', 1, 582, -1)
  await key('e')
  await state('brook')
  await wait(310)
  await shot('brook')
  await check(1)
  await state('')
  await wait(150)
  await shot('detail')
  await check(-1)
  await key('e')
  await state('brook')
  await key('w')
  await state('')
  await wait(180)
  await check(-1)
  await p.mouse.click(822, 520)
  await state('spring')
  await shot('again')
  await p.keyboard.down('w')
  await wait(650)
  await p.keyboard.up('w')
  await state('')
  await shot('collision')
  await p.mouse.click(822, 434)
  await wait(2300)
  await move('s', 2, 501)
  await wait(180)
  await shot('behind')
  await p.mouse.click(565, 740)
  await state('brook')
  await pick('yard')
  await shot('yard')
  await pick('r04-wells')
  await key('h')
  await wait(250)
  await state('')
  await shot('return')
  await check(-1)
  assert.deepEqual(errors, [])
  await writeFile(dir + 'browser.json', JSON.stringify(report, null, 2))
  console.log('PASS')
} catch (e) {
  await shot('error')
  throw e
} finally {
  await browser.close()
}
