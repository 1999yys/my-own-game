import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { writeFileSync } from 'node:fs'
const dir = 'artifacts/r09-b5-3/'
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
  await p.goto('http://127.0.0.1:5174/?b53')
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
try {
  await p.route(
    '**/r09-b5-2/anchors.json',
    async (route) => {
      const a = await (await route.fetch()).json()
      a.parts['B-side'].anchor = [-1, 0]
      await route.fulfill({ json: a })
    },
    { times: 1 },
  )
  await open()
  const bad = await p.locator('#b53 span').textContent()
  console.log(bad)
  assert.match(bad, /B-side.anchor/)
  evidence.invalid = bad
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
      dt.push(t - prev)
      prev = t
      requestAnimationFrame(loop)
    }
    requestAnimationFrame(loop)
  })
  await record('cold')
  for (const count of [1, 8, 0]) {
    if (count !== 1) await btn('人数')
    await wait(400)
    await record('people' + count)
    assert.equal((await report()).actors.length, count)
    if (count === 8) {
      await photo('group')
      const group = (await report()).actors.slice(1)
      await btn('换头')
      assert.deepEqual((await report()).actors.slice(1), group)
      await btn('换头')
    }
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
  await btn('对照')
  await key('F3')
  for (const name of ['B2', 'B1', 'A1', 'A2']) {
    for (const i of [1, 3, 4, 5, 6, 2]) {
      await pose(i)
      await capture(name + '-' + i)
    }
    await btn(name.endsWith('2') ? '换衣' : name === 'B1' ? '换头' : '换衣')
  }
  await pose(0)
  await btn('对照')
  for (let i = 0; i < 3; i++)
    for (const n of ['肤色', '换衣', '换头', '换衣', '肤色', '换衣', '换头', '换衣']) await btn(n)
  await record('repeat')
  assert.equal((await report()).textures.length, 8)
  await key('F3')
  await drive('d', 1810)
  await photo('street')
  await drive('w', 760)
  await click(2170, 385, 2170, 506)
  await photo('porch')
  for (let i = 0; i < 3; i++) {
    await enter(home)
    await record('inside' + i)
    assert.equal(
      (await report()).actors[0][0],
      evidence[i ? 'outside' + (i - 1) : 'repeat'].actors[0][0],
    )
    await click(840, 655)
    if (!i) {
      await photo('inside')
      await btn('换头')
      await btn('肤色')
      await photo('inside-tan')
    }
    await record('exit' + i)
    await click(790, 805, 790, 779)
    await enter(road)
    await at(2170, 530)
    await record('outside' + i)
    assert.equal((await report()).actors[0][0], evidence['exit' + i].actors[0][0])
    if (!i) await photo('return')
  }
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
