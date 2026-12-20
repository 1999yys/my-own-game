import { chromium } from 'playwright-core'
import { mkdir, writeFile } from 'node:fs/promises'
import assert from 'node:assert/strict'

const dir = 'artifacts/scenes'
await mkdir(dir, { recursive: true })
const browser = await chromium.launch({ channel: 'chrome' })
const page = await browser.newPage({
  viewport: { width: 1600, height: 900 },
  reducedMotion: 'no-preference',
})
page.setDefaultTimeout(12000)
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
page.on('response', (r) => {
  if (r.status() >= 400) errors.push(r.url())
})
page.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text())
})
const cdp = await page.context().newCDPSession(page)
await cdp.send('Performance.enable')
const samples = [],
  heap = []
const press = (k) => page.keyboard.press(k)
const pick = (id) => page.selectOption('#scene-picker', id)
const shot = (name) => page.screenshot({ path: dir + '/' + name + '.png' })
const at = async (x, y) => {
  const text = 'XY  ' + x.toFixed(1) + ' / ' + y.toFixed(1)
  await page.locator('#metrics').filter({ hasText: text }).waitFor()
}
const read = async (area) => {
  const handle = await page.waitForFunction(
    (id) => JSON.parse(document.querySelector('#metrics').dataset.stats || '{}').area === id,
    area,
  )
  await handle.dispose()
  const stats = JSON.parse(await page.getAttribute('#metrics', 'data-stats'))
  assert.equal(await page.locator('#game canvas').count(), 1)
  assert.equal(await page.locator('#scene-picker').count(), 1)
  assert.equal(stats.pointers, 1)
  assert.ok(stats.cached <= 2)
  assert.equal(stats.npcs, { street: 3, room: 0, 'practice-room': 1 }[area])
  assert.equal(stats.sounds, area === 'practice-room' ? 2 : 0)
  assert.equal(stats.playing, stats.sounds)
  return stats
}
async function memory(phase, step) {
  await cdp.send('HeapProfiler.collectGarbage')
  const { metrics } = await cdp.send('Performance.getMetrics')
  const value = (name) => metrics.find((v) => v.name === name).value
  const m = {
    phase,
    step,
    heapMiB: +(value('JSHeapUsedSize') / 1048576).toFixed(2),
    listeners: value('JSEventListeners'),
    nodes: value('Nodes'),
  }
  heap.push(m)
  console.log(m)
}
async function repeat(phase, rooms, times, change) {
  const initial = []
  for (let i = 0; i < times; i++) {
    const index = i % rooms.length,
      area = rooms[index]
    await change(area)
    const stats = await read(area)
    if (phase === 'doors') await at(...(area === 'room' ? [887, 612] : [716, 548]))
    if (phase === 'eviction') assert.equal(stats.audio, area === 'street' ? 0 : 2)
    assert.equal(stats.cached, 2)
    if (!initial[index]) initial[index] = stats
    else assert.deepEqual(stats, initial[index], phase + ' #' + (i + 1) + ' ' + area)
    samples.push({ phase, step: i + 1, ...stats })
    if ([rooms.length, 16, times].includes(i + 1)) await memory(phase, i + 1)
  }
  console.log('PASS', phase, times, initial)
}
try {
  await page.goto('http://127.0.0.1:5174/')
  await page.locator('#loading').waitFor({ state: 'hidden' })
  await press('F3')
  await read('street')
  await page.mouse.click(684, 332)
  await at(716, 500)
  await repeat('doors', ['room', 'street'], 30, async (area) => {
    if (area === 'street') {
      await page.mouse.click(800, 796)
      await page.locator('#use').filter({ hasText: '返回灯市街' }).waitFor()
    } else await page.locator('#use').filter({ hasText: '进入同福' }).waitFor()
    await press('e')
  })
  // Repeatedly mount and destroy a room with actual looping tracks and an NPC.
  await repeat('practice', ['practice-room', 'street'], 30, pick)
  await pick('practice-room')
  await read('practice-room')
  await page.mouse.move(1140, 502)
  await page.locator('#metrics').filter({ hasText: 'demo-reader' }).waitFor()
  await shot('debug')
  await press('F3')
  await shot('practice-room')
  await page.mouse.click(510, 504)
  await page.locator('#use').filter({ hasText: '查看茶桌' }).waitFor()
  await press('e')
  await page.getByText(/已到达茶桌/).waitFor()
  await press('F3')
  await pick('street')
  await read('street')
  assert.equal(await page.locator('#message').isVisible(), false)
  await pick('practice-room')
  await read('practice-room')
  // Walk behind the table from the side to avoid selecting its interaction rectangle.
  await page.mouse.click(655, 448)
  await page.waitForFunction(() =>
    /XY  75[6-9]\.\d \/ 46[45]\./.test(document.querySelector('#metrics').textContent),
  )
  await page.keyboard.down('a')
  try {
    await page.waitForFunction(() =>
      /XY  6[23]\d\./.test(document.querySelector('#metrics').textContent),
    )
  } finally {
    await page.keyboard.up('a')
  }
  await page.keyboard.down('s')
  try {
    await page.waitForTimeout(180)
    const y = Number((await page.innerText('#metrics')).match(/XY +[\d.]+ \/ ([\d.]+)/)[1])
    assert.ok(y >= 468 && y <= 470, 'bench collision at ' + y)
  } finally {
    await page.keyboard.up('s')
  }
  await press('F3')
  await page.waitForTimeout(300)
  await shot('behind-table')
  await press('F3')
  await pick('street')
  await read('street')
  await pick('practice-room')
  await read('practice-room')
  await page.mouse.click(1510, 298)
  await at(1520, 399)
  await press('e')
  await at(1324, 658)
  await read('practice-room')
  // Starting with practice-room as the newest, force both packs out before each reload.
  await pick('street')
  await read('street')
  await pick('room')
  await read('room')
  await pick('street')
  await read('street')
  await repeat('eviction', ['practice-room', 'room', 'street'], 6, pick)
  assert.deepEqual(errors, [])
  for (const phase of ['doors', 'practice']) {
    const range = heap.filter((m) => m.phase === phase)
    assert.ok(range.at(-1).heapMiB < range[0].heapMiB + 5, phase + ' heap drift')
    assert.ok(range.at(-1).listeners <= range[0].listeners + 3, phase + ' listener drift')
  }
  await writeFile(
    dir + '/report.json',
    JSON.stringify({ browser: browser.version(), heap, samples, errors }, null, 2) + '\n',
  )
} catch (error) {
  console.error(errors, await page.innerText('body'))
  await shot('failed')
  throw error
} finally {
  await browser.close()
}
