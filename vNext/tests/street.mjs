import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'

const dir = process.env.DENGSHI_REGRESSION === '1' ? 'artifacts/regression' : 'artifacts/dengshi'
await mkdir(dir, { recursive: true })
const browser = await chromium.launch({ channel: 'chrome' })
const page = await browser.newPage({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 1 })
const errors = []
page.on('pageerror', (error) => errors.push(error.message))
page.on('response', (response) => {
  if (response.status() >= 400) errors.push(response.url())
})
page.setDefaultTimeout(11000)
const wait = (ms) => page.waitForTimeout(ms)
const debug = () => page.keyboard.press('F3')
const metrics = () => page.locator('#metrics').innerText()
async function shot(name) {
  await wait(350)
  await page.screenshot({ path: dir + '/' + name + '.png' })
}
async function walk(name, clickX, clickY, x = clickX, y = clickY) {
  await debug()
  await wait(125)
  const camera = (await metrics()).match(/CAM ([\d.]+) \/ ([\d.]+)/)
  assert.ok(camera)
  await page.mouse.click(800 + clickX - Number(camera[1]), 450 + clickY - Number(camera[2]))
  await page.mouse.move(3, 300)
  try {
    await page.waitForFunction(
      ([x, y]) => {
        const xy = document.querySelector('#metrics').textContent.match(/XY +([\d.]+) \/ ([\d.]+)/)
        return xy && Math.hypot(Number(xy[1]) - x, Number(xy[2]) - y) < 1.8
      },
      [x, y],
    )
  } catch (error) {
    console.error(name, await metrics())
    await shot('failed')
    throw error
  }
  await wait(380)
  console.log(name, (await metrics()).split('\n').slice(3, 5).join(' '))
  await debug()
  await shot(name)
}
try {
  await page.goto('http://127.0.0.1:5174/')
  await page.locator('#loading').waitFor({ state: 'hidden' })
  await shot('01-street')
  await walk('02-inn', 720, 352, 716, 500)
  assert.match(await page.locator('#use').innerText(), /进入同福/)
  // Separate annotated reference only. No actor or camera manipulation.
  await page.evaluate(() => {
    const guide = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
    guide.setAttribute('viewBox', '0 0 1600 900')
    guide.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none'
    guide.innerHTML =
      '<g fill="none" stroke="#ffebb5" stroke-width="2" style="filter:drop-shadow(0 1px 2px #2c1b0d)"><path d="M677 377h14m-7 0v103m-7 0h14 M737 423h14m-7 0v77m-7 0h14"/></g><g fill="#ffefcb" stroke="#302519" stroke-width="5" paint-order="stroke" font-family="Microsoft YaHei" font-size="18"><text x="669" y="414" text-anchor="end">门洞约 103 px</text><text x="759" y="460">主角约 77 px</text><text x="800" y="790" text-anchor="middle">灯市街　·　1600 × 900　／　默认镜头 1×</text></g>'
    document.body.append(guide)
  })
  await shot('scale')
  await page.locator('body > svg').evaluate((el) => el.remove())
  await walk('03-tree', 1216, 682)
  await walk('04-eaves', 1011, 398)
  await walk('05-shop', 1370, 401, 1429, 523)
  assert.match(await page.locator('#use').innerText(), /包子铺/)
  await page.locator('#use').click()
  await page.getByText(/竹屉叠了/).waitFor()
  await walk('06-stall', 400, 650, 520, 731)
  assert.match(await page.locator('#use').innerText(), /果摊/)
  await walk('07-curtain', 210, 395, 210, 496)
  assert.match(await page.locator('#use').innerText(), /布庄/)
  await walk('08-alley', 1091, 189)
  // Approach the reader from the west. This sample has no NPC dialogue or E action.
  await page.reload()
  await page.locator('#loading').waitFor({ state: 'hidden' })
  await walk('09-npc', 982, 651)
  assert.equal(await page.locator('#use').isVisible(), false)
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
}
