import { chromium } from 'playwright-core'
import { mkdirSync, readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
const dir = 'artifacts/r07-d/'
mkdirSync(dir, { recursive: true })
const specs = JSON.parse(readFileSync('test-scenes/r07/catalog.json'))
const rooms = JSON.parse(readFileSync('test-scenes/r07/layout.json')).rooms
const b = await chromium.launch({ channel: 'chrome' })
const p = await b.newPage({ viewport: { width: 1600, height: 900 } })
p.setDefaultTimeout(8000)
const errors = []
p.on('pageerror', (e) => {
  console.error(e.message)
  errors.push(e.message)
})
const key = (k) => p.keyboard.press(k),
  click = (x, y) => p.mouse.click(x, y),
  wait = (t) => p.waitForTimeout(t)
async function pick(id) {
  await p.selectOption('#scene-picker', id)
  await p.waitForFunction(
    (id) => document.querySelector('#metrics').textContent.startsWith(id + ' '),
    id,
  )
  await wait(240)
}
async function shot(n) {
  await key('F3')
  await wait(180)
  await p.screenshot({
    path: dir + n + '.png',
    style: 'body > :not(#game){visibility:hidden!important}',
  })
  await key('F3')
}
async function at([x, y]) {
  await p.waitForFunction(
    ([x, y]) => {
      const m = document.querySelector('#metrics').textContent.match(/XY +([\d.]+) \/ ([\d.]+)/)
      return m && Math.hypot(+m[1] - x, +m[2] - y) < 2
    },
    [x, y],
  )
}
const use = p.locator('#use')
const label = async (text) => p.locator('#use').filter({ hasText: text }).waitFor()
try {
  await p.goto('http://127.0.0.1:5174/')
  await p.locator('#loading').waitFor({ state: 'hidden' })
  await key('F3')
  for (const s of specs) {
    await pick(s.id)
    await shot(s.id)
    console.log('loaded', s.id)
  }
  for (const s of specs) {
    const k = s.id.slice(4),
      room = rooms[k],
      get = (id) => room.objects.find((o) => o.id === id)
    await pick(s.id)
    await p.keyboard.down('w')
    await wait(370)
    await p.keyboard.up('w')
    const metrics = await p.locator('#metrics').textContent()
    console.log(k, metrics.split('\n')[3])
    assert.ok(+metrics.match(/XY +([\d.]+) \/ ([\d.]+)/)[2] < 760)
    for (const id of {
      farm: ['bucket', 'chest', 'dress', 'work', 'bed-a'],
      scholar: ['shelf', 'work', 'bed-ab', 'chest'],
      merchant: ['bale', 'crates', 'bed-b', 'east', 'west'],
    }[k]) {
      const o = get(id)
      await click(o.bottom[0], o.bottom[1] - 12)
      await at(o.stand)
      console.log(id)
      if (id === 'bed-b') {
        await p.keyboard.down('s')
        await wait(170)
        await p.keyboard.up('s')
        await shot('behind')
      }
      if (id === 'shelf' || id === 'dress') await shot(id)
    }
    const obj = get(s.item),
      name = s.small.find((o) => o.id === s.item).name
    const take = () => click(obj.bottom[0], obj.bottom[1] - obj.size[1] / 2)
    const desk = get('desk')
    await click(desk.bottom[0], desk.bottom[1] - 10)
    await at(desk.stand)
    await label('查看木桌')
    const fixed = s.small.find((o) => ['coins', 'page'].includes(o.id))
    if (fixed) {
      const o = get(fixed.id)
      await click(o.bottom[0], o.bottom[1] - 4)
      await label('查看' + fixed.name)
      await use.click()
    }
    await take()
    await label('拿起' + name)
    await use.click()
    await label('放置' + name)
    await shot(k + '-held')
    await key('Escape')
    await label('拿起' + name)
    await take()
    await label('拿起' + name)
    await use.click()
    const floor = { farm: [904, 626], scholar: [808, 620], merchant: [493, 744] }[k]
    await click(...floor)
    await at(floor)
    await key('e')
    await p.mouse.move(floor[0] + 60, floor[1] - 12)
    await wait(140)
    await click(floor[0] + 60, floor[1] - 12)
    await wait(200)
    await shot(k + '-floor')
    await click(floor[0] + 60, floor[1] - 12)
    await label('拿起' + name)
    console.log(k, 'floor pass')
  }
  for (const s of specs) {
    const k = s.id.slice(4),
      r = rooms[k],
      desk = r.objects.find((o) => o.id === 'desk')
    const [x, y] = { farm: [904, 626], scholar: [808, 620], merchant: [493, 744] }[k]
    await pick(s.id)
    await click(x + 60, y - 12)
    await label('拿起' + s.small.find((o) => o.id === s.item).name)
    await use.click()
    await click(desk.bottom[0], desk.bottom[1] - 10)
    await at(desk.stand)
    await wait(250)
    const fixed = r.objects.find((o) => ['coins', 'page'].includes(o.id))
    if (fixed) {
      await click(fixed.bottom[0], fixed.bottom[1] - 4)
      await p.getByText(/这里有/).waitFor()
      await key('F3')
      await wait(180)
      await p.screenshot({ path: dir + k + '-blocked.png' })
      await key('F3')
    }
    const o = r.objects.find((o) => o.id === s.item)
    await click(o.bottom[0], o.bottom[1] - o.size[1] / 2)
    await label('拿起')
    await shot(k + '-restored')
    console.log(k, 'restore pass')
  }
  await pick('r07-farm')
  await click(790, 390)
  await label('拿起针线篮')
  await use.click()
  await label('放置针线篮')
  await pick('r07-scholar')
  await click(712, 408)
  await label('拿起蓝册')
  await pick('r07-farm')
  await click(790, 390)
  await label('拿起针线篮')
  await pick('street')
  assert.deepEqual(errors, [])
  console.log('PASS')
} catch (e) {
  console.log(await p.locator('#metrics').textContent(), await use.textContent())
  await p.screenshot({ path: dir + 'error.png' })
  throw e
} finally {
  await b.close()
}
