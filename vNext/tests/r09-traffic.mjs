import { chromium } from 'playwright-core'
import fs from 'node:fs'
import assert from 'node:assert/strict'
const b = await chromium.launch({ channel: 'chrome' })
const page = await b.newPage({ viewport: { width: 1366, height: 768 } })
const dir = 'artifacts/r09-d13/'
fs.mkdirSync(dir, { recursive: true })
const errors = []
page.on('pageerror', (e) => {
  errors.push(String(e))
  console.log(String(e))
})
page.on('console', (m) => {
  if (m.type() === 'error') console.log(m.text().slice(0, 180))
})
const state = () => page.evaluate(() => document.querySelector('#d13').report())
const wait = (ms) => page.waitForTimeout(ms)
const btn = (name) => page.getByRole('button', { name, exact: true }).click()
const shot = (name) =>
  page.screenshot({ path: dir + name + '.jpg', quality: 87 })
await page.goto('http://127.0.0.1:5174/?d13')
await page.waitForFunction(
  () => document.querySelector('#d13')?.report().ready,
  null,
  { timeout: 10000 },
)
const result = {
  chrome: b.version(),
  device: await page.evaluate(() => [
    navigator.hardwareConcurrency,
    devicePixelRatio,
    document.querySelector('canvas').width,
    document.querySelector('canvas').height,
  ]),
  runs: [],
}
const point = async (x, y) => page.mouse.click((x * 768) / 940, (y * 768) / 940)
for (const n of process.argv.includes('--play-only')
  ? []
  : ['无人', '10 人', '30 人']) {
  await btn(n)
  await point(1510, 714)
  await wait(2800)
  await point(150, 714)
  await wait(5500)
  await point(1050, 654)
  await wait(4000)
  const s = await state(),
    v = s.samples.sort((a, b) => a - b)
  const row = {
    n,
    time: s.time,
    frames: v.length,
    active: s.activeFrames / (v.length + 1),
    median: v[Math.floor(v.length * 0.5)],
    p95: v[Math.floor(v.length * 0.95)],
    max: v.at(-1),
    ...s.stats,
    checksPerFrame: s.stats.checks / (v.length + 1),
    violations: s.violations,
    end: s.p,
  }
  assert.ok(Math.hypot(s.p.x - 1050, s.p.y - 654) < 4)
  result.runs.push(row)
  console.log(row)
  assert.equal(s.violations, 0)
  if (n === '30 人') await shot('crowd')
}
if (result.runs.length)
  fs.writeFileSync(dir + 'performance.json', JSON.stringify(result, null, 2))
const cases = []
async function check(name, condition) {
  const s = await state()
  assert.ok(
    condition(s),
    name + ' ' + JSON.stringify([s.logs, s.p, s.people.slice(0, 4)]),
  )
  assert.equal(s.violations, 0)
  assert.equal(new Set(s.tickets.map((t) => t.id)).size, s.tickets.length)
  cases.push({
    name,
    time: s.time,
    logs: s.logs,
    stats: s.stats,
    passed: s.passed,
    violations: s.violations,
  })
  console.log(name)
}
await btn('相遇')
await wait(3100)
await shot('road')
await wait(3400)
await check('过客歇脚', (s) => s.people.some((a) => a.phase === '暂歇'))
await btn('改道')
await wait(300)
await check('改道', (s) =>
  s.people.some((a) => a.id === '过客' && a.phase === '离场'),
)
await btn('窄口')
await btn('堵口')
await wait(5800)
await check(
  '玩家堵路',
  (s) => s.passed === 0 && s.stats.longest > 1 && Math.abs(s.p.x - 810) < 2,
)
await shot('gate')
await page.keyboard.down('d')
await wait(1200)
await page.keyboard.up('d')
await wait(4300)
await check('键盘让开，两侧依次通行', (s) => s.p.x > 1000 && s.passed === 2)
await btn('争座')
await wait(4100)
await shot('seats')
await check('两席使用', (s) => s.tickets.filter((t) => t.using).length === 2)
await point(449, 521)
await wait(5600)
await check('玩家接替', (s) =>
  s.tickets.some((t) => t.id === '玩家' && t.using),
)
await shot('player-seat')
await point(1040, 714)
await wait(400)
await check('鼠标改道释放', (s) => !s.tickets.some((t) => t.id === '玩家'))
await btn('争井')
await wait(500)
await btn('改道')
await wait(5000)
await shot('well')
await check(
  '单井改道接替',
  (s) =>
    s.tickets.length === 1 && s.tickets[0].id === '客2' && s.tickets[0].using,
)
await btn('无人')
await check('清场', (s) => !s.tickets.length && !s.people.length)
assert.deepEqual(errors, [])
fs.writeFileSync(dir + 'checks.json', JSON.stringify(cases, null, 2))
await b.close()
