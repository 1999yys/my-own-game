import { Ledger } from '../test-scenes/r09/e5-ledger'
import { year } from '../test-scenes/r09/e5-scale'
import assert from 'node:assert/strict'
const l = new Ledger()
year(l, 10000, 1)
const letters = structuredClone(l.d.mail)
assert.equal(letters.length, 1000)
function sample(run: () => unknown, setup = () => {}) {
  const times = []
  for (let i = 0; i < 5; i++) {
    setup()
    const start = performance.now()
    run()
    times.push(+(performance.now() - start).toFixed(3))
  }
  return times.sort((a, b) => a - b)
}
const first = sample(
  () => l.deliver(),
  () => {
    for (const msg of letters) {
      const key = l.key(msg.to, msg.story)
      if (l.index.delete(key)) l.d.books[msg.to]!.pop()
    }
    l.d.mail = structuredClone(letters)
  },
)
l.compact()
const base = JSON.stringify(l.d)
function cost() {
  const text = JSON.stringify(l.d)
  const save = sample(() => JSON.stringify(l.d))
  const load = sample(() => new Ledger(JSON.parse(text)))
  return { bytes: Buffer.byteLength(text), save, load }
}
const initial = cost()
const update = sample(
  () => l.deliver(),
  () => {
    l.d = JSON.parse(base)
    l.reindex()
    l.d.mail = structuredClone(letters)
    for (const letter of l.d.mail) {
      letter.story.revision = ++l.d.sequence
      letter.story.count += 2
    }
  },
)
const restored = new Ledger(JSON.parse(JSON.stringify(l.d)))
assert.equal(restored.index.size, 3000)
for (const m of letters)
  assert.equal(
    restored.index.get(l.key(m.to, m.story))?.correction?.previous,
    m.story.count,
  )
console.log(JSON.stringify({ first, initial, update, changed: cost() }))
