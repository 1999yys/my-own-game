import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { writeFileSync, mkdirSync } from 'node:fs'
const dir = 'artifacts/r09-b5-8/'
mkdirSync(dir, { recursive: true })
const b = await chromium.launch({ channel: 'chrome' })
const p = await b.newPage({ viewport: { width: 1600, height: 900 } })
const errors = [],
  events = {}
p.on('pageerror', (e) => {
  errors.push(e.message)
  console.log(e.message)
})
p.setDefaultTimeout(12000)
const wait = (n) => p.waitForTimeout(n)
const press = (k) => p.keyboard.press(k)
const click = (t) => p.getByText(t, { exact: true }).click()
const road = 'r08-junction',
  home = 'r08-inside'
async function scene(key) {
  await p.selectOption('#scene-picker', key)
  await p.waitForFunction((key) => document.querySelector('#b58')?.report?.().id === key, key)
  await ready()
}
async function ready() {
  await p.waitForFunction(() => !document.querySelector('#b58')?.report?.().busy)
  await wait(70)
}
async function open() {
  await p.goto('http://127.0.0.1:5174/?b58')
  await p.locator('#loading').waitFor({ state: 'hidden' })
  await press('F3')
  await scene(road)
}
const read = () =>
  p.evaluate(() => ({
    ...document.querySelector('#b58').report(),
    heap: performance.memory.usedJSHeapSize,
  }))
async function snap(name, button, versions, photo = false) {
  if (button) await click(button)
  await ready()
  const row = (events[name] = await read())
  console.log(
    name,
    row.active,
    row.serial,
    row.released,
    row.count,
    row.elapsed.toFixed(1),
    row.reason,
  )
  writeFileSync(dir + 'results.json', JSON.stringify(events, null, 2))
  assert.deepEqual(
    row.actors.map((a) => a.version),
    versions,
  )
  assert.equal(row.count, row.serial - row.released)
  if (photo) {
    await press('F3')
    await p.screenshot({ path: dir + name + '.png' })
    await press('F3')
  }
  return row
}
const old = [1, 1, 1],
  fresh = [2, 2, 1]
try {
  const cdp = await p.context().newCDPSession(p)
  const gc = async (label) => {
    await cdp.send('HeapProfiler.collectGarbage')
    events[label] = await cdp.send('Runtime.getHeapUsage')
  }
  await open()
  await p.keyboard.down('d')
  await wait(965)
  await p.keyboard.up('d')
  await wait(550)
  const initial = await snap('before', '定格经过', old, true)
  assert.equal(initial.actors[0].scale, 0.475)
  assert.equal(initial.actors[0].side, initial.actors[1].side)
  assert.equal(initial.records[0].clothing, '1')
  assert.equal(initial.records[0].profile, 'ordinary')
  const patched = await snap('after', '补丁', fresh, true)
  assert.equal(patched.serial, initial.serial + 1)
  assert.equal(patched.actors[2].side, initial.actors[2].side)
  assert.equal(patched.actors[0].front, initial.actors[0].front)
  assert.equal(patched.actors[0].frame, 'pass1')
  assert.deepEqual(patched.records, initial.records)
  await click('步距 ×1')
  assert.equal((await read()).serial, patched.serial)
  const reused = await snap('same', '补丁', fresh)
  assert.equal(reused.serial, patched.serial)
  await snap('missing', '缺一帧', old, true)
  await snap('restore', '补丁', fresh)
  await snap('rollback', '旧版', old)
  await snap('safe', '缺基础帧', [0, 0, 1], true)
  for (const problem of ['corrupt', 'abort', 'anchor']) {
    const anchor = problem === 'anchor'
    await p.route(
      anchor ? '**/r09-b5-7/anchors.json' : '**/r09-b5-7/1-pass2.png',
      async (r) => {
        if (anchor) {
          const data = await (await r.fetch()).json()
          delete data.parts.pass2.neck
          await r.fulfill({ json: data })
        } else if (problem === 'abort') await r.abort()
        else await r.fulfill({ body: 'broken', contentType: 'image/png' })
      },
      { times: 1 },
    )
    await snap(problem, '补丁', old)
    await snap(problem + '-fixed', '补丁', fresh)
  }
  await click('恢复随行')
  await p.evaluate(() => {
    window.observed = [[], [], []]
    function track() {
      document
        .querySelector('#b58')
        .report()
        .actors.forEach((a, i) => {
          if (observed[i].at(-1) !== a.frame) observed[i].push(a.frame)
        })
      if (window.trackRunning) requestAnimationFrame(track)
    }
    window.trackRunning = true
    track()
  })
  for (const key of ['d', 'a']) {
    await p.keyboard.down(key)
    await wait(1170)
    await p.keyboard.up(key)
    await wait(120)
  }
  events.observed = await p.evaluate(() => {
    window.trackRunning = false
    return observed
  })
  for (const row of events.observed.slice(0, 2))
    for (const frame of ['step', 'pass1', 'other', 'pass2']) assert.ok(row.includes(frame))
  assert.ok(events.observed[2].includes('other') && !events.observed[2].includes('pass1'))

  await p.getByText('模拟劳动', { exact: true }).click()
  await gc('gc0')
  await p.evaluate(() => {
    window.gaps = []
    let prev = 0
    function frame(t) {
      if (prev && window.gaps) gaps.push(t - prev)
      prev = t
      if (window.gaps) requestAnimationFrame(frame)
    }
    requestAnimationFrame(frame)
  })
  for (let i = 0; i < 10; i++) await snap('loop' + i, i % 2 ? '补丁' : '旧版', i % 2 ? fresh : old)
  events.gaps = await p.evaluate(() => {
    const a = gaps
    window.gaps = null
    return a
  })
  await gc('gc10')
  for (let i = 10; i < 20; i++) await snap('loop' + i, i % 2 ? '补丁' : '旧版', i % 2 ? fresh : old)
  await gc('gc20')

  await wait(400)
  await p
    .locator('#b58 button')
    .last()
    .evaluate((el) => {
      window.lab = el.closest('#b58')
    })
  await p.locator('#b58 button').filter({ hasText: '通用站姿' }).click()
  const progress = await read()
  assert.ok(progress.records[0].progress > 2)
  await p.route(
    '**/r09-b5-7/1-pass2.png',
    async (r) => {
      await wait(850)
      await r.continue().catch(() => {})
    },
    { times: 1 },
  )
  const req = p.waitForRequest('**/r09-b5-7/1-pass2.png')
  await click('补丁')
  await req
  await click('换衣')
  await click('换衣')
  await click('旧版')
  await wait(1200)
  const race = await snap('race', null, old)
  assert.ok(race.stale > 0)
  await click('补丁')
  await scene(home)
  assert.equal(await p.evaluate(() => window.lab.counts()), (await read()).count)
  await snap('home', '定格经过', fresh, true)
  events.retired = await p.evaluate(() => window.lab.report())
  assert.equal(events.retired.serial, events.retired.released)
  await snap('home-old', '旧版', old, true)
  await snap('home-new', '补丁', fresh, true)
  await click('换衣')
  await scene(road)
  await snap('changed', null, [1, 2, 1])
  await snap('again', '换衣', fresh)
  await open()
  const reload = await snap('reload', null, old)
  assert.deepEqual(reload.records, progress.records)
  await click('模拟劳动')
  await p.waitForFunction(() => document.querySelector('#b58').report().records[0].awards === 1)
  await snap('complete', '补丁', fresh)
  await open()
  await click('模拟劳动')
  await wait(500)
  assert.equal((await read()).records[0].awards, 1)
  await p.evaluate(() => (window.lab = document.querySelector('#b58')))
  await click('退出实验')
  assert.equal(await p.evaluate(() => window.lab.counts()), 0)
  events.closed = await p.evaluate(() => window.lab.report())
  assert.equal(events.closed.serial, events.closed.released)
  await gc('gcClosed')
  writeFileSync(dir + 'results.json', JSON.stringify(events, null, 2))
  const unknown = JSON.stringify([{ id: 'future', schema: 99 }])
  await p.evaluate((v) => sessionStorage.setItem('qixia.lab.b58.only', v), unknown)
  await p.reload()
  await p.locator('#loading').waitFor({ state: 'hidden' })
  await press('F3')
  await p.selectOption('#scene-picker', road)
  await p.getByText(/未知测试档版本/).waitFor()
  assert.equal(await p.evaluate(() => sessionStorage.getItem('qixia.lab.b58.only')), unknown)
  assert.deepEqual(errors, [])
  await p.goto('http://127.0.0.1:5174/')
  await p.locator('#loading').waitFor({ state: 'hidden' })
  await press('F3')
  await p.selectOption('#scene-picker', road)
  await wait(800)
  assert.equal(await p.locator('#b58').count(), 0)
  console.log('PASS')
} catch (e) {
  console.log(
    await p
      .locator('#b58')
      .textContent({ timeout: 500 })
      .catch(() => '-'),
  )
  await p.screenshot({ path: dir + 'debug.png' })
  throw e
} finally {
  await b.close()
}
