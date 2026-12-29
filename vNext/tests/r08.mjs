import { chromium } from 'playwright-core'
import { mkdirSync, writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'
const dir = 'artifacts/r08-c/',
  quick = process.argv.includes('--quick')
mkdirSync(dir, { recursive: true })
const browser = await chromium.launch({ channel: 'chrome' })
const p = await browser.newPage({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 1 })
const errors = []
p.on('pageerror', (e) => {
  console.error(e.message)
  errors.push(e.message)
})
const wait = (n) => p.waitForTimeout(n),
  key = (k) => p.keyboard.press(k),
  down = (k) => p.keyboard.down(k),
  up = (k) => p.keyboard.up(k)
const shot = async (name) => {
  await key('F3')
  await wait(150)
  await p.screenshot({ path: dir + name + '.png' })
  await key('F3')
}
const at = async (x, d = 0) =>
  p.waitForFunction(
    ([x, d]) => {
      const v = window.pos()
      return d ? (v - x) * d >= 0 : Math.abs(v - x) < 3
    },
    [x, d],
  )
const ready = []
const pick = async (id) => {
  const t = Date.now()
  await p.selectOption('#scene-picker', id)
  await p.waitForFunction(
    (id) => document.querySelector('#metrics').textContent.startsWith(id + ' '),
    id,
  )
  ready.push([id, Date.now() - t])
  console.log('ready', id, Date.now() - t)
  await wait(300)
}
const drive = async (x, d) => {
  const k = d > 0 ? 'd' : 'a'
  await down(k)
  await at(x, d)
  await up(k)
}
const phase = (n) =>
  p.evaluate((n) => {
    window.phase = n
  }, n)
try {
  await p.goto('http://127.0.0.1:5174/')
  await p.locator('#loading').waitFor({ state: 'hidden' })
  await key('F3')
  await p.evaluate(() => {
    window.framesLog = []
    window.samples = []
    window.phase = ''
    const el = document.querySelector('#metrics')
    window.pos = () => Number(el.textContent.match(/XY +([\d.]+)/)?.[1])
    window.addEventListener('road-sample', (e) =>
      samples.push({ ...e.detail, t: performance.now(), heap: performance.memory?.usedJSHeapSize }),
    )
    let prev = performance.now()
    function loop(t) {
      if (phase) framesLog.push([phase, pos(), t - prev, t])
      prev = t
      requestAnimationFrame(loop)
    }
    requestAnimationFrame(loop)
  })
  await wait(350)
  if (!quick) {
    await phase('street')
    await drive(1500, 1)
    await drive(260, -1)
    await phase('')
  }
  await pick('r08-road')
  for (let i = 1; i <= (quick ? 1 : 3); i++) {
    await phase('east' + i)
    await drive(4180, 1)
    await phase('west' + i)
    await drive(836, -1)
    console.log('round', i)
  }
  await phase('')
  const data = await p.evaluate(() => ({
    frames: framesLog,
    samples,
    viewport: [innerWidth, innerHeight, devicePixelRatio],
  }))
  const stats = (rows) => {
    const a = rows.map((r) => r[2]).sort((a, b) => a - b)
    return [a.length, ...[0.5, 0.95, 1].map((q) => +a[Math.ceil(a.length * q) - 1]?.toFixed(2))]
  }
  const near = (x) => Math.min(Math.abs(x - 1672), Math.abs(x - 3344)) <= 140
  const group = (fn) => stats(data.frames.filter(([n, x]) => fn(n, x)))
  const report = {
    ready,
    viewport: data.viewport,
    street: group((n) => n === 'street'),
    normal: group((n, x) => n !== 'street' && !near(x)),
    cross: group((n, x) => n !== 'street' && near(x)),
    first: group((n, x) => n === 'east1' && Math.abs(x - 1672) <= 140),
    return: group((n, x) => n.startsWith('west') && near(x)),
    samples: data.samples,
  }
  console.log(JSON.stringify({ ...report, samples: data.samples.slice(0, 4) }))
  const save = (n, v) => writeFileSync(dir + n + '.json', JSON.stringify(v))
  save(quick ? 'trial' : 'report', report)
  save(quick ? 'trial-frames' : 'frames', data)
  const loads = data.samples.filter(e => e.event === 'load' && e.id === 'C')
  const releases = data.samples.filter(e => e.event === 'release' && e.id === 'A')
  assert.equal(loads.length, quick ? 1 : 3)
  assert.equal(releases.length, loads.length)
  assert.equal(new Set(loads.map(e=>e.objects)).size, 1)
  assert.equal(new Set(releases.map(e=>e.textures)).size, 1)
  for(const e of data.samples){
    assert.deepEqual(e.exclusive.sort(),e.resident.map(id=>'r08:'+id+':ground').sort())
  }
  for(const dir of ['east','west'])for(let i=1;i<=loads.length;i++){
    const xs=data.frames.filter(([phase])=>phase===dir+i).map(row=>row[1])
    assert.ok(Math.max(...xs)-Math.min(...xs)>3300)
    for(let j=1;j<xs.length;j++)assert.ok(Math.abs(xs[j]-xs[j-1])<14)
  }
  await drive(1665, 1)
  await wait(300)
  await shot('ab')
  if (!quick) {
    await p.mouse.click(1080, 632)
    await at(1920, 1)
    await wait(250)
    await p.mouse.click(350, 632)
    await wait(290)
    await p.mouse.click(1060, 632)
    await wait(200)
    await drive(1630, -1)
    await wait(300)
    const stop = await p.evaluate(() => pos())
    await wait(300)
    assert.equal(await p.evaluate(() => pos()), stop)
    for (let j = 0; j < 3; j++) {
      await drive(1730, 1)
      await drive(1620, -1)
    }
    await drive(3344, 1)
    await wait(450)
    await shot('bc')
    await p.screenshot({ path: dir + 'debug.png' })
    await drive(2964, -1)
    await down('s')
    await wait(240)
    await up('s')
    await shot('tree')
  }
  await pick('street')
  await pick('r08-road')
  await at(836)
  await wait(250)
  await at(836)
  await pick('street')
  const events = await p.evaluate(() => samples)
  save('events', events)
  assert.equal(events.at(-1).exclusive.length, 0)
  assert.deepEqual(errors, [])
  console.log('PASS')
} catch (e) {
  await p.screenshot({ path: dir + 'error.png' })
  console.log(await p.locator('#metrics').textContent())
  throw e
} finally {
  await browser.close()
}
