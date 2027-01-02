import { chromium } from 'playwright-core'
import fs from 'node:fs'
import assert from 'node:assert/strict'
const b = await chromium.launch({ channel: 'chrome' }),
  p = await b.newPage({ viewport: { width: 1366, height: 768 } })
const errors = [],
  dir = 'artifacts/r09-d24/',
  cases = []
p.on('pageerror', (e) => {
  console.error(e)
  errors.push(e.message)
})
const btn = (name) => p.getByRole('button', { name, exact: true }).click()
const wait = async (fn) => p.waitForFunction(fn, null, { timeout: 18000 })
const shot = async (name) => {
  const s = await p.evaluate(
    () =>
      document.querySelector('#d24')?.report() ??
      document.querySelector('#d13').report(),
  )
  if (s.samples) delete s.samples
  cases.push({ name, ...s })
  console.log(name, s.at, s.p, s.reason)
  fs.writeFileSync(dir + 'journey.json', JSON.stringify(cases, null, 2))
  await p.screenshot({ path: dir + name + '.jpg', quality: 88 })
}
try {
  await p.goto('http://127.0.0.1:5174/?d24')
  await wait(() => document.querySelector('#d24')?.report().ready)
  await btn('跟行')
  await wait(() => document.querySelector('#d24').report().at >= 4)
  await shot('street')
  await btn('快照')
  await wait(() => document.querySelector('#d24').report().at >= 9)
  await btn('暂停')
  await shot('junction')
  await btn('恢复')
  await btn('跟行')
  await wait(() => document.querySelector('#d24').report().at >= 14)
  await shot('north')
  await wait(() => {
    const s = document.querySelector('#d24').report()
    return s.where === 'r08-inside' && s.p.y < 550
  })
  await p.keyboard.press('e')
  await wait(
    () =>
      document.querySelector('#d24')?.report().place === 'r08-inside' &&
      document.querySelector('#d24').report().uses === 1,
  )
  await p.waitForTimeout(350)
  await shot('visit')
  await wait(() => document.querySelector('#d24').report().arrivals === 2)
  await btn('走到出口')
  await p.waitForTimeout(550)
  await p.keyboard.press('e')
  await wait(
    () =>
      document.querySelector('#d24')?.report().place === 'r08-junction' &&
      document.querySelector('#d24').report().done,
  )
  await shot('return')
  await btn('过路人')
  await btn('3×')
  await p.waitForTimeout(1300)
  await btn('临时改道')
  await wait(() => document.querySelector('#d24').report().done)
  await shot('visitor')
  assert.equal(cases.at(-1).uses, 0)
  assert.equal(cases.at(-2).uses, 1)
  assert.equal(cases.at(-2).count, 1)
  assert.deepEqual(errors, [])
} finally {
  await b.close()
}
