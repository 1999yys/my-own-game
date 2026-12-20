import { chromium } from 'playwright-core'
import { mkdir } from 'node:fs/promises'
import assert from 'node:assert/strict'
const dir = 'artifacts/inn21'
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
  await debug()

  const samples = [],
    heap = []
  const session = await p.context().newCDPSession(p)
  await session.send('Performance.enable')
  for (let i = 0; i < 30; i++) {
    const id = ['yard', 'kitchen', 'room'][i % 3]
    const start = Date.now()
    await pick(id)
    await wait(310)
    const stats = JSON.parse(await p.getAttribute('#metrics', 'data-stats'))
    const animals = Number(await p.getAttribute('#metrics', 'data-animals'))
    assert.equal(animals, id === 'yard' ? 5 : 0)
    assert.ok(stats.cached <= 2)
    assert.equal(stats.pointers, 1)
    if (i >= 6) assert.deepEqual(stats, samples[i - 3].stats)
    samples.push({ id, stats, animals, readyMs: Date.now() - start - 310 })
    if ([5, 17, 29].includes(i)) {
      await session.send('HeapProfiler.collectGarbage')
      const { metrics } = await session.send('Performance.getMetrics')
      const value = (name) => metrics.find((v) => v.name === name).value
      heap.push({
        i: i + 1,
        mb: +(value('JSHeapUsedSize') / 1048576).toFixed(2),
        listeners: value('JSEventListeners'),
      })
    }
  }
  console.log(heap, samples.slice(-3))
  await pick('yard')
  await debug()
  const intervals = await p.evaluate(async () => {
    const ticks = []
    for (let i = 0; i < 240; i++) ticks.push(await new Promise(requestAnimationFrame))
    return ticks
      .slice(1)
      .map((t, i) => t - ticks[i])
      .sort((a, b) => a - b)
  })
  console.log('yard rAF p95', intervals[227])
  await (
    await import('node:fs/promises')
  ).writeFile(dir + '/stress.json', JSON.stringify({ heap, samples, intervals }, null, 2))
  assert.deepEqual(errors, [])
} catch (e) {
  console.error(await p.innerText('body'))
  throw e
} finally {
  await b.close()
}
