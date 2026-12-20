// Measure browser presentation cadence on a moving street without debug overlays.
import { chromium } from 'playwright-core'
import { mkdir, writeFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
import { cpus } from 'node:os'

const browser = await chromium.launch({ channel: 'chrome' })
const report = {
  time: new Date().toISOString(),
  chrome: browser.version(),
  node: process.version,
  cpu: cpus()[0].model.trim(),
  results: [],
}
try {
  for (const [width, height, dpr] of [
    [1366, 768, 1],
    [1600, 900, 1],
    [1920, 1080, 1],
    [1366, 768, 2],
    [1920, 1080, 2],
  ]) {
    const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: dpr })
    const errors = []
    page.on('pageerror', (e) => errors.push(e.message))
    await page.goto('http://127.0.0.1:5174/')
    await page.waitForFunction(() => document.querySelector('#place')?.textContent.includes('灯市街'))
    const initial = await page.evaluate(() => {
      const canvas = document.querySelector('#game canvas')
      const gl = canvas.getContext('webgl') || canvas.getContext('webgl2')
      const ext = gl?.getExtension('WEBGL_debug_renderer_info')
      return {
        readyMs: Math.round(performance.now()),
        buffer: [canvas.width, canvas.height],
        renderer: gl ? (ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : 'WebGL') : 'Canvas',
      }
    })
    assert.deepEqual(initial.buffer, [width * dpr, height * dpr])
    await page.waitForTimeout(1500)
    const readX = async () => {
      await page.keyboard.press('F3')
      await page.locator('#metrics').waitFor({ state: 'visible' })
      await page.waitForTimeout(120)
      const text = await page.locator('#metrics').innerText()
      await page.keyboard.press('F3')
      return Number(text.match(/XY +([\d.]+)/)?.[1])
    }
    const startX = await readX()
    await page.evaluate(() => {
      const times = (window.sampleTimes = [])
      function sample(t) {
        times.push(t)
        window.nextSample = requestAnimationFrame(sample)
      }
      window.nextSample = requestAnimationFrame(sample)
    })
    for (let i = 0; i < 9; i++) {
      const k = i % 2 ? 'd' : 'a'
      await page.keyboard.down(k)
      await page.waitForTimeout(1000)
      await page.keyboard.up(k)
    }
    const times = await page.evaluate(() => {
      cancelAnimationFrame(window.nextSample)
      return window.sampleTimes
    })
    const endX = await readX()
    assert.ok(startX - endX > 90, 'Walker did not travel left')
    assert.deepEqual(errors, [])
    const gaps = times
      .slice(1)
      .map((t, i) => t - times[i])
      .sort((a, b) => a - b)
    const ms = times.at(-1) - times[0]
    assert.ok(ms > 8500 && gaps.length > 1)
    const percentile = (q) => +gaps[Math.ceil(gaps.length * q) - 1].toFixed(2)
    const sample = {
      width,
      height,
      dpr,
      ...initial,
      startX,
      endX,
      elapsedMs: Math.round(ms),
      intervals: gaps.length,
      rafPerSec: +((gaps.length * 1000) / ms).toFixed(1),
      p50Ms: percentile(0.5),
      p95Ms: percentile(0.95),
      p99Ms: percentile(0.99),
      maxMs: percentile(1),
      over33ms: gaps.filter((g) => g > 33.33).length,
    }
    console.log(JSON.stringify(sample))
    report.results.push(sample)
    await page.close()
  }
  await mkdir('artifacts', { recursive: true })
  await writeFile('artifacts/performance.json', JSON.stringify(report, null, 2) + '\n')
} finally {
  await browser.close()
}
