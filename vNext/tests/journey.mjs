import { chromium } from 'playwright-core'
import { mkdir } from 'node:fs/promises'
import assert from 'node:assert/strict'
const dir = 'artifacts/revision'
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
  const enter = () => door(711, 390, '进入同福', '大堂')
  const yard = () => door(1615, 239, '后院', '后院')
  const hall = () => door(130, 402, '大堂', '大堂')
  const walk = async (x, y, ms = 1500) => {
    await p.mouse.click(x, y)
    await wait(ms)
  }
  const activity = async (x, y, k) => {
    await p.mouse.click(x, y)
    await p.waitForFunction((k) => document.querySelector('#metrics').dataset.activity === k, k)
  }
  const cancel = async () => {
    await key('d')
    await wait(150)
    assert.equal(await p.getAttribute('#metrics', 'data-activity'), '')
  }
  const pair = async (name) => {
    await shot(name + '1')
    await wait(320)
    await shot(name + '2')
  }
  await enter()
  await yard()
  await shot('yard')
  await pair('animals')
  await walk(829, 520, 3100)
  await pair('well')
  await walk(499, 490)
  await pair('mill')
  await door(258, 215, '厨房', '厨房')
  await shot('kitchen')
  await go(1600, 692, '男寝')
  await p.getByText(/无人应答/).waitFor()
  await debug()
  await door(1600, 692, '男寝', '男寝')
  await debug()
  await shot('men-side')
  await door(87, 799, '厨房', '厨房')
  await shot('kitchen-side')
  await door(1563, 256, '后院', '后院')
  await door(1142, 180, '侧巷', '侧巷')
  await shot('lane')
  await door(76, 665, '灯市街', '灯市街')
  await door(1089, 173, '侧巷', '侧巷')
  await door(834, 357, '后院', '后院')
  await go(695, 222, '男寝')
  await p.getByText(/无人应答/).waitFor()
  await go(1399, 819, '女寝')
  await p.getByText(/无人应答/).waitFor()
  await walk(1380, 415, 5100)
  await walk(1570, 424, 1500)
  await pair('feed')
  await go(1570, 620, '晾衣架')
  await walk(1230, 386, 800)
  await pair('chop')
  await go(1335, 220, '木梯')
  await hall()
  await door(1252, 287, '上二楼', '回廊')
  await shot('gallery')
  for (const [x, id, name] of [
    [260, 'guest-a', '东客房'],
    [709, 'guest-b', '西客房'],
  ]) {
    await door(x, 234, name, name)
    await shot(id)
    await door(859, 844, '回廊', '回廊')
  }
  await go(1167, 304, '掌柜卧室')
  await p.getByText(/无人应答/).waitFor()
  await go(1512, 281, '窗')
  await door(107, 761, '下楼', '大堂')
  console.log('PASS normal A B C')
  await debug()
  await key('n')
  await key('h')
  await shot('night')
  await key('h')
  await key('n')
  await pick('yard')
  for (const [x, y, id, name] of [
    [692, 204, 'men', '男寝'],
    [1430, 808, 'women', '女寝'],
    [1166, 306, 'keeper', '掌柜卧室'],
  ]) {
    if (id === 'keeper') await pick('gallery')
    await door(x, y, name, name)
    await debug()
    await shot(id)
    await debug()
    await door(809, 844, id === 'keeper' ? '回廊' : '后院', id === 'keeper' ? '回廊' : '后院')
  }
  await pick('yard')
  await key('p')
  await shot('yard-ids')
  await key('p')
  await shot('yard-anchors')
  await key('p')
  await activity(800, 522, 'water')
  await cancel()
  await activity(470, 510, 'grind')
  await activity(503, 620, 'sit')
  await key('h')
  await pair('sit')
  await key('h')
  await walk(721, 620, 800)
  await activity(1230, 386, 'chop')
  await cancel()
  await activity(1380, 415, 'feed')
  await wait(850)
  await key('h')
  await shot('hen')
  await key('h')
  await cancel()
  await activity(1570, 424, 'feed')
  await wait(850)
  await key('h')
  await shot('rabbit')
  await key('h')
  await wait(900)
  await door(245, 242, '厨房', '厨房')
  await go(838, 313, '灶台')
  await door(128, 281, '传菜', '大堂')
  await door(852, 272, '传菜', '厨房')
  await pick('yard')
  await activity(1110, 596, 'train')
  await key('h')
  await pair('practice')
  await key('h')
  await cancel()
  await key('g')
  await activity(502, 617, 'sit')
  await wait(1400)
  await key('h')
  await shot('gather')
  await key('h')
  await p.mouse.click(356, 506)
  await p.getByText(/有人/).waitFor()
  await cancel()
  await key('g')
  await wait(2500)
  await key('h')
  await shot('group-practice')
  await key('h')
  for (const [x, y] of [
    [963, 561],
    [992, 808],
    [1421, 620],
  ]) {
    await activity(x, y, 'watch')
    await wait(310)
    await shot('watch-' + x)
    await key('v')
    await wait(200)
    await cancel()
  }
  await p.mouse.click(808, 542)
  await p.mouse.click(488, 531)
  await activity(1230, 386, 'chop')
  await cancel()
  await activity(819, 529, 'water')
  await door(237, 224, '厨房', '厨房')
  await pick('yard')
  await activity(1117, 572, 'train')
  await pick('room')
  await p.reload()
  await p.locator('#loading').waitFor({ state: 'hidden' })
  assert.equal(await p.locator('#metrics').isVisible(), false)
  console.log('PASS D-H')
  assert.deepEqual(errors, [])
} catch (e) {
  console.error(await p.innerText('body'))
  throw e
} finally {
  await b.close()
}
