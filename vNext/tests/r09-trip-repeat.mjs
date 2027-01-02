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
try {
  await p.goto('http://127.0.0.1:5174/?d24')
  await wait(() => document.querySelector('#d24')?.report().ready)
  await btn('前往北宅')
  await wait(() => document.querySelector('#d24').report().p.y < 520)
  await p.keyboard.press('e')
  await wait(
    () => document.querySelector('#d24')?.report().place === 'r08-inside',
  )
  await btn('居民出发')
  await btn('3×')
  await wait(() => document.querySelector('#d24').report().uses === 1)
  await btn('暂停')
  await btn('快照')
  for (let i = 0; i < 3; i++) {
    await btn('走到出口')
    await p.waitForTimeout(650)
    await p.keyboard.press('e')
    await wait(
      () =>
        document.querySelector('#d24')?.report().place === 'r08-junction' &&
        document.querySelector('#d24').report().ready,
    )
    await btn('恢复')
    await btn('前往北宅')
    await p.waitForTimeout(650)
    await p.keyboard.press('e')
    await wait(
      () =>
        document.querySelector('#d24')?.report().place === 'r08-inside' &&
        document.querySelector('#d24').report().ready,
    )
    const s = await p.evaluate(() => document.querySelector('#d24').report())
    assert.equal(s.owner, s.id)
    assert.equal(s.count, 1)
    assert.equal(s.uses, 1)
    assert.equal(await p.locator('#d24').count(), 1)
    if (i > 0) {
      assert.equal(s.updates, cases[0].updates)
      assert.equal(s.inputs, cases[0].inputs)
    }
    cases.push(s)
  }
  await btn('3×')
  await wait(() => document.querySelector('#d24').report().done)
  const last = await p.evaluate(() => document.querySelector('#d24').report())
  assert.ok(!last.owner)
  assert.equal(last.uses, 1)
  cases.push(last)
  fs.writeFileSync(dir + 'cycles.json', JSON.stringify(cases, null, 2))
  await p.goto('http://127.0.0.1:5174/?d24&bench')
  await wait(() => document.querySelector('#d13')?.report().ready)
  await btn('单席')
  await p.mouse.click(367, 426)
  await wait(() =>
    document
      .querySelector('#d13')
      .report()
      .tickets.some((t) => t.using),
  )
  await p.keyboard.press('e')
  await btn('候补')
  await wait(() =>
    document
      .querySelector('#d13')
      .report()
      .logs.some((x) => x.includes('超时')),
  )
  const result = await p.evaluate(() => document.querySelector('#d13').report())
  assert.equal(result.tickets.length, 0)
  fs.writeFileSync(dir + 'timeout.json', JSON.stringify(result.logs))
  assert.deepEqual(errors, [])
} finally {
  await b.close()
}
