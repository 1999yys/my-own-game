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
  await p.addInitScript(() =>
    localStorage.setItem('qixia:inn08:rehearsal:1', JSON.stringify({ seed: 0.437 })),
  )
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

  const settings = async (...names) => {
    await debug()
    if (!(await p.locator('details').evaluate((el) => el.open))) await p.locator('summary').click()
    for (const n of names) await click(n)
    await debug()
  }
  const inn = () => door(711, 390, '进入同福', '大堂')
  const stairs = () => door(1252, 287, '上二楼', '回廊')
  await inn()
  await door(1615, 239, '后院', '后院')
  await door(258, 215, '厨房', '厨房')
  await p.mouse.click(600, 302)
  await click('向阿禾请教')
  await shot('before')
  await door(1563, 256, '后院', '后院')
  await door(1142, 180, '侧巷', '侧巷')
  await door(76, 665, '灯市街', '灯市街')
  await inn()
  await stairs()
  await door(260, 234, '东客房', '东客房')
  await door(859, 844, '回廊', '回廊')
  await go(480, 200, '木门')
  await click('好啊')
  await settings('亲近')
  await key('e')
  await ridge()
  await click('坐一会儿')
  await click('聊聊')
  const list = () => p.locator('.night-card button').allTextContents()
  const options = await list()
  await click('收起')
  await click('坐一会儿')
  await click('聊聊')
  assert.deepEqual(await list(), options)
  await click(options[0])
  await click('静静坐着')
  await settings('私语试种')
  await click('坐一会儿')
  await click('聊聊')
  await click('故乡的灯')
  await shot('secret')
  await click('静静坐着')
  await click('坐一会儿')
  await click('分块桂花饼')
  await shot('share')
  await click('知道了')
  await click('坐一会儿')
  await click('聊聊')
  for (let i = 0; i < 3 && !(await list()).includes('说起揉面'); i++)
    await click((await list())[0]).then(() => click('接着聊'))
  await click('说起揉面')
  await shot('lesson')
  await click('静静坐着')
  await click('坐一会儿')
  await down('一道下楼')
  await door(107, 761, '下楼', '大堂')
  await door(700, 864, '灯市街', '灯市街')
  console.log('J pass')
  await debug()
  await pick('kitchen')
  await debug()
  await p.mouse.click(600, 302)
  await click('找阿禾学揉面')
  await shot('after')
  await debug()
  await pick('gallery')
  await debug()
  await go(480, 200, '木门')
  await ridge()
  await settings('有人来')
  await shot('arrival')
  await click('想独处')
  await settings('有人来')
  await click('一起坐')
  await shot('company')
  await down()
  for (const k of ['疏远', '白天', '夜晚', '下雨', '下雪']) {
    await settings(k)
    await key('e')
    await wait(200)
    assert.ok(!(await p.locator('.ridge').count()))
    await shot('denied-' + k)
  }
  await settings('晴', '亲近', '来客0', '回应接受')
  await click('约见')
  await click('邀请阿禾')
  await key('e')
  await ridge()
  await click('坐一会儿')
  await down('一道下楼')
  await settings('回应忙碌')
  await click('约见')
  await click('邀请阿禾')
  await click('等一会儿')
  await click('好啊')
  await key('e')
  await ridge()
  await settings('将晓')
  await click('坐一会儿')
  await click('等一会儿')
  await shot('dawn')
  await action.waitFor()
  await settings('恢复普通')
  const prior = await p.evaluate(() => JSON.parse(localStorage.getItem('qixia:inn08:rehearsal:1')))
  assert.equal(prior.first, null)
  assert.equal(prior.promise, null)
  assert.equal(prior.offer, '接受')
  await key('e')
  await ridge()
  await down()
  await p.keyboard.down('d')
  await wait(670)
  await p.keyboard.up('d')
  await action.filter({ hasText: '木门' }).waitFor({ state: 'hidden' })
  console.log('C D E F G H J and sandbox recovery passed')
  assert.deepEqual(errors, [])
} catch (e) {
  await shot('failed')
  console.log(await p.innerText('body'))
  throw e
} finally {
  await b.close()
}
