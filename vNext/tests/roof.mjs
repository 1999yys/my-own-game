import { chromium } from 'playwright-core'
import { mkdir } from 'node:fs/promises'
import assert from 'node:assert/strict'
const dir = 'artifacts/roof'
await mkdir(dir, { recursive: true })
const b = await chromium.launch({ channel: 'chrome' })
const p = await b.newPage({ viewport: { width: 1672, height: 941 } })
const errors = []
p.on('pageerror', (e) => {
  errors.push(e.message)
  console.log(e.message)
})
p.setDefaultTimeout(9500)
const key = (k) => p.keyboard.press(k),
  wait = (n) => p.waitForTimeout(n),
  debug = () => key('F3')
const shot = async (n) => {
  await wait(250)
  await p.screenshot({ path: dir + '/' + n + '.png' })
}
const pick = async (id) => {
  await p.selectOption('#scene-picker', id)
  await p.waitForFunction(
    (id) => JSON.parse(document.querySelector('#metrics').dataset.stats || '{}').area === id,
    id,
  )
}
try {
  await p.goto('http://127.0.0.1:5174/')
  await p.locator('#loading').waitFor({ state: 'hidden' })
  const action = p.locator('#use')
  async function go(x, y, match) {
    await p.mouse.click(x, y)
    await action.filter({ hasText: match }).waitFor()
    await wait(315)
    await key('e')
  }
  async function door(x, y, label, place) {
    await go(x, y, label)
    await p.locator('#place').filter({ hasText: place }).waitFor()
    await wait(380)
    console.log(label, '→', place)
  }

  const click = (t) => p.getByRole('button', { name: t, exact: true }).click()
  const ridge = async () => {
    await p.locator('.ridge .night-bar').waitFor()
    await wait(630)
  }
  const down = async (t = '返回二楼') => {
    await click(t)
    await action.filter({ hasText: '木门' }).waitFor()
    await wait(120)
  }
  await debug()
  await pick('gallery')
  await debug()
  await shot('closed')
  await go(480, 215, '木门')
  await shot('locked')
  await click('好啊')
  await key('e')
  await ridge()
  await shot('pair')
  await p.screenshot({ path: dir + '/contact.png', clip: { x: 580, y: 289, width: 510, height: 315 } })
  await wait(5200)
  await shot('turn')
  await click('坐一会儿')
  await shot('menu')
  await click('聊聊')
  await shot('topics')
  await down()
  await shot('open')
  await key('e')
  await ridge()
  await click('坐一会儿')
  await down('一道下楼')
  await key('e')
  await ridge()
  await shot('solo')
  await debug()
  await p.locator('summary').click()
  for (let n of [2, 3, 1, 0]) {
    await click('来客' + n)
    await debug()
    await wait(1060)
    await shot('seats' + (n + 1))
    await debug()
  }
  await click('下雨')
  await shot('rain')
  await action.waitFor()
  await debug()
  await shot('back')
  assert.deepEqual(errors, [])
} finally {
  await b.close()
}
