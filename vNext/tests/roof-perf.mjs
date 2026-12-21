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
    localStorage.setItem('qixia:inn08:rehearsal:1', JSON.stringify({ seed: 0.77 }))
    const orig = AudioNode.prototype.connect
    window.levels = []
    AudioNode.prototype.connect = function (to, ...args) {
      if (to instanceof AudioDestinationNode) {
        const a = this.context.createAnalyser()
        orig.call(this, a)
        const data = new Float32Array(a.fftSize)
        const meter = setInterval(() => {
          a.getFloatTimeDomainData(data)
          window.levels.push(Math.max(...data))
        }, 200)
        setTimeout(() => clearInterval(meter), 68500)
      }
      return orig.call(this, to, ...args)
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
  await wait(4800)
  await shot('idle-turn')
  await wait(7500)
  await shot('idle-moon')
  const cd = await p.context().newCDPSession(p)
  await cd.send('Performance.enable')
  for (let i = 1; i <= 6; i++) {
    await wait(10000)
    await shot('idle' + i)
  }
  console.log('audio peak', await p.evaluate(() => Math.max(...window.levels)))
  for (const width of [1366, 1920]) {
    await p.setViewportSize({ width, height: width === 1366 ? 768 : 1080 })
    await shot('solo' + width)
  }
  await click('坐一会儿')
  await click('等到夜深')
  await down()
  await debug()
  for (let i = 1; i <= 30; i++) {
    await key('e')
    await ridge()
    await down()
    if (i === 1 || i % 10 === 0) {
      await cd.send('HeapProfiler.collectGarbage')
      console.log(
        i,
        await p.getAttribute('#metrics', 'data-stats'),
        (await p.innerText('#metrics')).match(/\d+ FPS/)?.[0],
        (await cd.send('Performance.getMetrics')).metrics.filter((m) =>
          ['JSHeapUsedSize', 'JSEventListeners', 'Nodes'].includes(m.name),
        ),
      )
    }
  }
  assert.deepEqual(errors, [])
} finally {
  await b.close()
}
