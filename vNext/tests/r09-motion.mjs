import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync } from 'node:fs'
const dir = 'artifacts/r09-b5-6/'
const browser = await chromium.launch({ channel: 'chrome' })
const p = await browser.newPage({ viewport: { width: 1600, height: 900 } })
p.setDefaultTimeout(12000)
const errors = []
p.on('pageerror', (e) => {
  errors.push(e.message)
  console.log(e.message)
})
const wait = (n) => p.waitForTimeout(n),
  key = (k) => p.keyboard.press(k)
const report = () => p.evaluate(() => document.querySelector('#b53')?.report())
const btn = async (name) => {
  await p.getByText(name, { exact: true }).click()
  await wait(100)
  await p.waitForFunction(() => !document.querySelector('#b53 span').textContent.includes('组合中'))
}
const capture = async (name) => {
  await wait(140)
  await p.screenshot({ path: dir + name + '.png' })
}
const road = 'r08-junction',
  home = 'r08-inside'
async function open() {
  await p.goto('http://127.0.0.1:5174/?b56')
  await p.locator('#loading').waitFor({ state: 'hidden' })
  await key('F3')
  await p.selectOption('#scene-picker', road)
  await p.waitForSelector('#b53')
  await wait(1000)
  console.log(await p.locator('#b53 span').textContent(), await report())
}
const evidence = {}
const save = () => writeFileSync(dir + 'results.json', JSON.stringify(evidence, null, 2))
const record = async (n) => {
  evidence[n] = await report()
  save()
  console.log(n)
}
const pose = async (i) => {
  await p.selectOption('#b53 select', { index: i })
  await wait(80)
}
const at = (x, y) =>
  p.waitForFunction(([x, y]) => Math.hypot(pos()[0] - x, pos()[1] - y) < 3, [x, y])
async function click(x, y, u = x, v = y) {
  await wait(450)
  const [, , a, b] = await p.evaluate(() => pos())
  await p.mouse.click(x - a + 800, y - b + 450)
  await at(u, v)
}
async function drive(k, v) {
  await p.keyboard.down(k)
  await p.waitForFunction(
    ([k, v]) => ('ds'.includes(k) ? 1 : -1) * (pos()['ad'.includes(k) ? 0 : 1] - v) >= 0,
    [k, v],
  )
  await p.keyboard.up(k)
}
async function enter(id) {
  await key('e')
  await p.waitForFunction((id) => document.querySelector('#b53')?.report().id === id, id)
  await wait(450)
}
async function photo(n) {
  await key('F3')
  await capture(n)
  await key('F3')
}

const ratio = () => btn('头部 100/95%')
async function pair(name, index) {
  await pose(index)
  await wait(420)
  await photo(name + '-100')
  const a = await report()
  const expected = name === 'beard' ? 'D3' : name.match(/[ACD][13]/)[0]
  assert.equal(a.actors[0][0], 'b56:' + expected + '100')
  await ratio()
  await photo(name + '-95')
  const b = await report()
  assert.equal(b.actors[0][0], 'b56:' + expected + '95')
  assert.deepEqual(a.feet, b.feet)
  assert.deepEqual(a.camera, b.camera)
  assert.deepEqual(a.actors[0].slice(1), b.actors[0].slice(1))
  assert.ok(!a.small && b.small)
  await ratio()
}
async function compare(place) {
  for (const name of ['A1', 'C3']) {
    if (name === 'C3') {
      await btn('换头')
      await btn('换衣')
    }
    for (const [i, v] of [
      [1, 'front'],
      [8, 'stride'],
      [7, 'stop'],
    ])
      await pair(place + name + v, i)
  }
  await pose(0)
}
async function sample(name, k, v) {
  await p.evaluate(() => (window.trace = []))
  await drive(k, v)
  await wait(95)
  evidence[name] = await p.evaluate(() => {
    const a = trace
    window.trace = null
    return a
  })
  save()
}
try {
  await open()
  await p.evaluate(() => {
    window.pos = () =>
      [
        ...document
          .querySelector('#metrics')
          .textContent.matchAll(/(?:XY|CAM) +([\d.]+) \/ ([\d.]+)/g),
      ].flatMap((m) => [+m[1], +m[2]])
    window.dt = []
    let prev = 0
    function loop(t) {
      if (window.trace) {
        const r = document.querySelector('#b53').report()
        trace.push([t, ...r.actors.map((a) => [a[1], a[3], a[4]])])
      }
      dt.push(t - prev)
      prev = t
      requestAnimationFrame(loop)
    }
    requestAnimationFrame(loop)
  })
  if (process.argv.includes('--pairs')) {
    const prev = JSON.parse(readFileSync(dir + 'results.json'))
    for (const [k, v] of Object.entries(prev))
      if (/^(cold|people|perf|motion)/.test(k)) evidence[k] = v
  } else {
    await record('cold')
    for (const count of [1, 8, 0]) {
      if (count !== 1) await btn('人数')
      await wait(400)
      await record('people' + count)
      assert.equal((await report()).actors.length, count)
      if (count === 8) {
        await photo('group')
        const group = (await report()).actors.slice(1)
        await btn('换衣')
        assert.deepEqual(
          (await report()).actors.slice(1).map((a) => a[0]),
          group.map((a) => a[0]),
        )
        await btn('换衣')
      }
      await p.evaluate(() => (window.trace = []))
      await wait(1400)
      evidence['motion' + count] = await p.evaluate(() => {
        const a = trace
        window.trace = null
        return a
      })
      await p.evaluate(() => (dt.length = 0))
      await drive('d', 1040)
      await drive('a', 660)
      await drive('d', 1040)
      await drive('a', 660)
      const d = await p.evaluate(() => dt.slice().sort((a, b) => a - b))
      evidence['perf' + count] = {
        n: d.length,
        ms: d.reduce((a, b) => a + b, 0),
        median: d[Math.floor(d.length / 2)],
        p95: d[Math.floor(d.length * 0.95)],
        max: d.at(-1),
        slow: d.filter((t) => t > 33.34).length,
      }
      save()
    }
    await btn('人数')
    await wait(550)
  }
  await drive('d', 915)
  await compare('road')
  await ratio()
  await drive('d', 1810)
  await drive('w', 760)
  await click(2170, 385, 2170, 506)
  await record('repeat')
  for (let i = 0; i < 3; i++) {
    await enter(home)
    await record('inside' + i)
    assert.equal(
      (await report()).actors[0][0],
      evidence[i ? 'outside' + (i - 1) : 'repeat'].actors[0][0],
    )
    await click(840, 655)
    if (!i) {
      await click(855, 660)
      await sample('baseRight', 'd', 1110)
      await sample('baseLeft', 'a', 855)
      await sample('baseBack', 'w', 520)
      await sample('baseFront', 's', 660)
      await btn('步距 · 原版')
      await click(855, 660)
      await sample('adaptRight', 'd', 1110)
      await sample('adaptLeft', 'a', 855)
      await sample('adaptBack', 'w', 520)
      await sample('adaptFront', 's', 660)
      await ratio()
      for (let j = 0; j < 3; j++) await btn('换头')
      await btn('换衣')
      await compare('home')
      await pair('sitC3', 13)
      await btn('换头')
      await pair('sitD3', 13)
      await pair('beard', 8)
      await pose(13)
      await btn('换头')
      await btn('换头')
      await pair('sitA3', 13)
      await btn('换衣')
      await pair('sitA1', 13)
      await btn('换头')
      await pair('sitC1', 13)
      await drive('d', 930)
      assert.equal(await p.locator('#b53 select').inputValue(), '随行')
      await p.keyboard.down('a')
      await p.keyboard.down('w')
      await wait(270)
      await p.keyboard.up('w')
      await btn('换衣')
      await btn('换头')
      await p.keyboard.up('a')
      await ratio()
      await photo('elder')
    }
    await record('exit' + i)
    await click(790, 805, 790, 779)
    await enter(road)
    await at(2170, 530)
    await record('outside' + i)
    assert.equal((await report()).actors[0][0], evidence['exit' + i].actors[0][0])
    if (!i) await photo('return')
  }
  for (let j = 0; j < 8; j++) {
    await ratio()
    await btn('换衣')
  }
  await record('cycled')
  await btn('人数')
  await btn('人数')
  assert.equal((await report()).textures.length, 0)
  await record('off')
  await p.goto('http://127.0.0.1:5174/')
  await p.locator('#loading').waitFor({ state: 'hidden' })
  await key('F3')
  await p.selectOption('#scene-picker', road)
  await wait(950)
  assert.equal(await p.locator('#b53').count(), 0)
  await photo('original')
  assert.deepEqual(errors, [])
  console.log('PASS')
} catch (e) {
  await capture('debug')
  console.log(await p.locator('#metrics').textContent())
  throw e
} finally {
  await browser.close()
}
