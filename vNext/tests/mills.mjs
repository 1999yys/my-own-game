import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
const dir = 'artifacts/r04-c/'
await mkdir(dir, { recursive: true })
const b = await chromium.launch({ channel: 'chrome' })
const p = await b.newPage({ viewport: { width: 1672, height: 940 } })
const errors = [],
  report = []
p.on('pageerror', (e) => errors.push(e.message))
p.setDefaultTimeout(11000)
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
const shot = async (name) => p.screenshot({ path: dir + name + '.png' })
async function state(activity = '', ...owners) {
  await p.waitForFunction(
    ([act, ...uids]) => {
      const d = document.querySelector('#metrics').dataset
      return (
        d.activity === act &&
        Number(d.claims) === uids.length &&
        uids.every((uid) => d.extra.includes(uid))
      )
    },
    [activity, ...owners],
  )
  report.push([activity, ...owners])
  console.log(report.at(-1))
}
const action = async (x, y, k, id) => {
  await p.mouse.click(x, y)
  await state(k, id)
  await wait(380)
}
const rods = () =>
  Promise.all(
    [
      [425, 465],
      [1335, 485],
    ].map(([x, y]) => p.screenshot({ clip: { x: x - 40, y: y - 188, width: 92, height: 114 } })),
  )
const group = async (...args) => {
  await key('g')
  await state(...args)
  await wait(1400)
}
try {
  await p.goto('http://127.0.0.1:5174/')
  await p.locator('#loading').waitFor({ state: 'hidden' })
  await key('F3')
  await pick('r04-mills')
  await key('h')
  await wait(280)
  await shot('bank')
  const idle = await rods()
  await action(810, 330, 'water', 'river')
  await shot('well')
  for (const [i, id] of ['west', 'east'].entries()) {
    await action(i ? 1335 : 425, i ? 410 : 390, 'grind', id)
    await shot(id)
    const now = await rods()
    for (const j of [0, 1]) assert.equal(now[j].equals(idle[j]), j !== i, id + ' lever ' + j)
  }
  const mine = 'west-stool-1'
  await action(334, 480, 'sit', mine)
  await group('sit', mine, 'west-stool-0', 'west-stool-3')
  await shot('group-a')
  await group('sit', mine, 'east-stool-0', 'east-stool-1', 'east-stool-3')
  await shot('group-b')
  await group('sit', mine)
  await key('d')
  await state()
  await group('', 'west-stool-0', mine, 'west-stool-3')
  await p.mouse.click(449, 513)
  await state('sit', 'west-stool-2', 'west-stool-0', mine, 'west-stool-3')
  await pick('yard')
  await group('', 'stool-0', 'stool-1', 'stool-3')
  await group('')
  await group('')
  await pick('r04-mills')
  await state()
  await key('h')
  await wait(300)
  await shot('return')
  assert.deepEqual(errors, [])
  await writeFile(dir + 'browser.json', JSON.stringify(report, null, 2))
  console.log('PASS')
} catch (e) {
  await shot('error')
  console.log(await p.locator('#metrics').getAttribute('data-extra'))
  throw e
} finally {
  await b.close()
}
