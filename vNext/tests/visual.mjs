import { chromium } from 'playwright-core'
import { createHash } from 'node:crypto'
import { readFile, stat, writeFile } from 'node:fs/promises'
import { execFileSync } from 'node:child_process'
import assert from 'node:assert/strict'
import { resolve } from 'node:path'

const base = resolve('../docs/baseline/dengshi-v1')
const current = resolve('artifacts/regression')
const reference = JSON.parse(await readFile(base + '/screens.json', 'utf8'))
assert.equal(reference.length, 14)
for (const { name, sha256 } of reference) {
  assert.match(name, /^[a-z0-9@-]+\.png$/)
  const digest = createHash('sha256')
    .update(await readFile(base + '/' + name))
    .digest('hex')
  assert.equal(digest, sha256, 'Reference changed: ' + name)
}

// Generate candidates without changing either the approved images or the previous manual captures.
const start = Date.now()
for (const file of ['street', 'browser']) {
  execFileSync(process.execPath, ['tests/' + file + '.mjs'], {
    stdio: 'inherit',
    env: { ...process.env, DENGSHI_REGRESSION: '1' },
  })
}

// Decode PNGs with the same Chrome installation as the game, using only local files.
const browser = await chromium.launch({ channel: 'chrome' })
const results = []
try {
  const page = await browser.newPage()
  await page.route('**/*', (route) => {
    const [, version, file] = new URL(route.request().url()).pathname.split('/')
    if (!version) return route.fulfill({ contentType: 'text/html', body: '<!doctype html>' })
    if (!reference.some((ref) => ref.name === file)) return route.abort()
    const dir = version === 'approved' ? base : current
    return route.fulfill({ path: dir + '/' + file, contentType: 'image/png' })
  })
  await page.goto('http://localhost/')
  for (const { name, focus } of reference) {
    assert.ok((await stat(current + '/' + name)).mtimeMs >= start - 1000, 'Stale image: ' + name)
    const result = await page.evaluate(
      async ({ name, focus }) => {
        const pixels = async (version) => {
          const img = new Image()
          img.src = '/' + version + '/' + name
          await img.decode()
          const ctx = new OffscreenCanvas(img.width, img.height).getContext('2d')
          ctx.drawImage(img, 0, 0)
          return ctx.getImageData(0, 0, img.width, img.height)
        }
        const a = await pixels('approved')
        const b = await pixels('candidate')
        if (a.width !== b.width || a.height !== b.height)
          return { name, pass: false, error: 'size mismatch' }
        function difference([x, y, w, h]) {
          let changed = 0
          for (let row = y; row < y + h; row++) {
            for (let i = 4 * (row * a.width + x), end = i + 4 * w; i < end; i += 4) {
              if (
                Math.abs(a.data[i] - b.data[i]) > 24 ||
                Math.abs(a.data[i + 1] - b.data[i + 1]) > 24 ||
                Math.abs(a.data[i + 2] - b.data[i + 2]) > 24
              )
                changed++
            }
          }
          return +((100 * changed) / (w * h)).toFixed(4)
        }
        const scenePct = difference([0, 0, a.width, a.height])
        const focusPct = difference(focus)
        return { name, scenePct, focusPct, pass: scenePct <= 1.5 && focusPct <= 3 }
      },
      { name, focus },
    )
    console.log(
      result.pass ? 'PASS' : 'REVIEW',
      name,
      result.error ?? 'scene ' + result.scenePct + '% / focus ' + result.focusPct + '%',
    )
    results.push(result)
  }
  await writeFile(current + '/comparison.json', JSON.stringify(results, null, 2) + '\n')
  assert.ok(
    results.every((row) => row.pass),
    'Open artifacts/regression beside docs/baseline/dengshi-v1 and inspect changes',
  )
} finally {
  await browser.close()
}
