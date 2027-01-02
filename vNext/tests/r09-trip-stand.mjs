import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import fs from 'node:fs'
const b = await chromium.launch({ channel: 'chrome' }),
  p = await b.newPage({ viewport: { width: 1366, height: 768 } })
const dir = 'artifacts/r09-d24/'
try {
  await p.goto('http://127.0.0.1:5174/?d24&bench')
  await p.waitForFunction(() => document.querySelector('#d13')?.report().ready)
  const click = (name) => p.getByRole('button', { name, exact: true }).click()
  const run = []
  for (const [name, x, y] of [
    ['双席', 449, 521],
    ['单席', 449, 521],
    ['井边', 810, 350],
  ]) {
    await click(name)
    await p.mouse.click((x * 768) / 940, (y * 768) / 940)
    await p.waitForFunction(() =>
      document
        .querySelector('#d13')
        .report()
        .tickets.some((t) => t.id === '玩家' && t.using),
    )
    await p.keyboard.press('e')
    await click('候补')
    await p.waitForTimeout(600)
    const state = () =>
      p.evaluate(() => document.querySelector('#d13').report())
    const s = await state()
    assert.equal(s.tickets.length, name === '双席' ? 1 : 0)
    if (name === '双席') assert.equal(s.tickets[0].slot.uid, 'west-stool-3')
    await p.mouse.click(920, 530)
    await p.waitForFunction(() =>
      document
        .querySelector('#d13')
        .report()
        .tickets.some((t) => t.id !== '玩家' && t.using),
    )
    run.push({ name, before: s.logs, after: (await state()).logs })
    await p.screenshot({ path: dir + name + '.jpg' })
  }
  fs.writeFileSync(dir + 'stand.json', JSON.stringify(run, null, 2))
} finally {
  await b.close()
}
