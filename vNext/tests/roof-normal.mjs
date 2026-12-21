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
  await p.addInitScript(() => {
    const connect = AudioNode.prototype.connect
    const disconnect = AudioNode.prototype.disconnect
    const live = new Set()
    window.audioOutputs = () => live.size
    AudioNode.prototype.connect = function (to,...args) {
      if(to instanceof AudioDestinationNode) live.add(this)
      return connect.call(this,to,...args)
    }
    AudioNode.prototype.disconnect = function (...args) {
      if(!args.length) live.delete(this)
      return disconnect.apply(this,args)
    }
  })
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

  await door(711, 390, '进入同福', '大堂')
  await door(1252, 287, '上二楼', '回廊')
  const outputs = () => p.evaluate(() => window.audioOutputs())
  const base = await outputs()
  await go(480, 215, '木门')
  await click('晚些吧')
  await click('约见')
  await click('等一会儿')
  await click('不了')
  await key('e')
  await p.getByText(/木门落了锁/).waitFor()
  await click('约见')
  await click('等一会儿')
  await click('约见')
  await click('等一会儿')
  await click('好啊')
  const read = () => p.evaluate(() => JSON.parse(localStorage.getItem('qixia:inn08:rehearsal:1')))
  assert.equal((await read()).first, null)
  await key('e')
  await ridge()
  assert.equal(await outputs(), base + 1)
  const first = (await read()).first
  assert.equal(first.host, '阿禾')
  await p.keyboard.down('d')
  await wait(700)
  await p.keyboard.up('d')
  await shot('company-start')
  await wait(4000)
  await shot('company-turn')
  await wait(6500)
  await shot('company-moon')
  await click('坐一会儿')
  await down('一道下楼')
  assert.equal(await outputs(), base)
  await p.reload()
  await p.locator('#loading').waitFor({ state: 'hidden' })
  await door(711, 390, '进入同福', '大堂')
  await door(1252, 287, '上二楼', '回廊')
  await go(480, 215, '木门')
  await ridge()
  assert.deepEqual((await read()).first, first)
  assert.deepEqual((await read()).people, [])
  await key('Escape')
  await action.filter({ hasText: '木门' }).waitFor()
  assert.deepEqual(errors, [])
  console.log('Normal route, delayed invite, decline, first record, reload, solo and Esc passed')
} finally {
  await b.close()
}
