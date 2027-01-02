import { chromium } from 'playwright-core'
import fs from 'node:fs'
const b = await chromium.launch({ channel: 'chrome' })
const dir = 'artifacts/r09-e5/recheck/'
try {
  for (const n of [100, 1000, 5000]) {
    const p = await b.newPage({ viewport: { width: 1366, height: 850 } })
    await p.goto('http://127.0.0.1:5174/e5.html?entries=' + n)
    await p.waitForSelector('#list button')
    const data = await p.evaluate((n) => {
      const button = (name) =>
        [...document.querySelectorAll('button')].find(
          (x) => x.textContent === name,
        )
      const click = (name) => button(name).click()
      const paged = !!button('下一页')
      const search = (value) => {
        const el = document.querySelector('input')
        el.value = value
        el.dispatchEvent(new Event('input'))
      }
      const rows = () => [...document.querySelectorAll('#list button')]
      const check = (x) => {
        if (!x) throw Error('分页不符 ' + x)
      }
      const times = {}
      const measure = (key, fn) => {
        document.body.offsetHeight
        const t = performance.now()
        fn()
        document.body.offsetHeight
        ;(times[key] ??= []).push(+(performance.now() - t).toFixed(2))
      }
      let rendered = 0
      for (let i = 0; i < 9; i++) {
        search('')
        click('近三日')
        measure('open', () => click('全部往事'))
        rendered = rows().length
        if (paged) {
          measure('next', () => click('下一页'))
          click('尾页')
          check(rows().at(-1).innerText.includes('山道0001'))
        }
        measure('search', () => search('山道0001'))
        check(rows().length === 1)
        measure('select', () => document.querySelector('#list button').click())
        measure('talk', () => click('如实'))
        check(document.querySelector('#log').innerText.includes('山道0001'))
        if (paged)
          check(document.querySelector('#list+small').innerText.includes('#1'))
      }
      if (paged) {
        search('无匹配')
        check(!rows().length && !button('如实'))
        search('')
        const scan = (q, total) => {
          search(q)
          const seen = new Set()
          do {
            const items = rows()
            check(items.length <= 10)
            for (const el of items) {
              const id = el.textContent.match(/山道(\d+)/)[1]
              check(!seen.has(id))
              seen.add(id)
            }
            if (button('下一页').disabled) break
            click('下一页')
          } while (seen.size <= n)
          check(seen.size === total)
        }
        scan('', n)
        scan('山道00', 99)
        click('首页')
        rows()[0].click()
        click('下一页')
        check(!button('如实'))
        rows()[0].click()
        const topic = rows()[0].innerText
        click('如实')
        check(
          document
            .querySelector('#log')
            .innerText.split('\n')
            .at(-1)
            .includes(topic),
        )
        click('近三日')
        check(!button('如实'))
        search('')
        click('全部往事')
      }
      return { rendered, paged, times }
    }, n)
    console.log(n, data.rendered)
    fs.writeFileSync(
      dir + (data.paged ? 'after' : 'before') + n + '.json',
      JSON.stringify(data),
    )
    if (data.paged && n === 5000)
      await p.screenshot({ path: dir + 'pages.png', fullPage: true })
    await p.close()
  }
} finally {
  await b.close()
}
