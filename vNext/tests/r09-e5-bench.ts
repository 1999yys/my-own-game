import { Ledger } from '../test-scenes/r09/e5-ledger'
import { year } from '../test-scenes/r09/e5-scale'
import fs from 'node:fs'
import assert from 'node:assert/strict'
import os from 'node:os'
import path from 'node:path'
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'qixia-'))
const file = path.join(temp, 'e5.json')
function bench(fn: () => unknown, n = 5) {
  const samples = Array.from({ length: n }, () => {
    const t = performance.now()
    fn()
    return +(performance.now() - t).toFixed(5)
  }).sort((a, b) => a - b)
  return [samples[Math.floor(n / 2)], samples[n - 1]]
}
function heap() {
  global.gc?.()
  return process.memoryUsage().heapUsed
}
function run(n: number) {
  const base = heap(),
    l = new Ledger()
  for (let i = 1; i <= (n === 10000 ? 10 : 1); i++) {
    year(l, n, i)
    if (![1, 5, 10].includes(i)) {
      l.deliver()
      l.compact()
      continue
    }
    const d = l.d,
      messages = d.mail.length
    const mails = d.mail.slice()
    const send = []
    for (let trial = 0; trial < 5; trial++) {
      d.mail = mails.slice()
      send.push(bench(() => l.deliver(), 1)[0]!)
      for (const m of mails) {
        d.books[m.to]!.pop()
        l.index.delete(l.key(m.to, m.story))
      }
    }
    send.sort((a, b) => a - b)
    d.mail = mails.slice()
    l.deliver()
    const raw = JSON.stringify(d)
    const clones = () => new Ledger(JSON.parse(raw))
    const times = []
    for (let k = 0; k < 5; k++) {
      const copy = clones()
      const t = performance.now()
      copy.compact()
      times.push(+(performance.now() - t).toFixed(2))
    }
    times.sort((a, b) => a - b)
    l.compact()
    const text = JSON.stringify(d)
    const startHeap = heap()
    const retained = new Ledger(JSON.parse(text))
    const restoredMB = (heap() - startHeap) / 1048576
    assert.equal(retained.index.size, l.index.size)
    const save = bench(() => JSON.stringify(d)),
      load = bench(() => new Ledger(JSON.parse(text)))
    const write = bench(() => fs.writeFileSync(file, text, { flush: true })),
      read = bench(() => fs.readFileSync(file, 'utf8'))
    const restored = new Ledger(JSON.parse(fs.readFileSync(file, 'utf8')))
    assert.equal(JSON.stringify(restored.d), text)
    for (const v of [...d.vows, ...Object.values(d.items)])
      assert.ok(d.facts[v.ref])
    for (const book of Object.values(d.books))
      for (const m of book) assert.ok(d.facts[m.id])
    assert.equal(Object.keys(d.items).length, (n * i) / 10)
    assert.equal(d.vows.length, (n * i) / 10)
    const edges = Object.values(d.edges).reduce(
      (a, b) => a + Object.keys(b).length,
      0,
    )
    const query = (q: string, recent = false) =>
      bench(() => {
        for (let j = 0; j < 1000; j++) l.find('p' + (j % n), q, recent)
      }, 21)
    const recent = query('', true),
      person = query('街坊17'),
      place = query('桥亭')
    console.log(
      JSON.stringify({
        n,
        i,
        edges,
        avg: edges / n,
        mem: l.index.size,
        facts: Object.keys(d.facts).length,
        vows: d.vows.length,
        messages,
        before: Buffer.byteLength(raw),
        bytes: Buffer.byteLength(text),
        save,
        load,
        write,
        read,
        send: [send[2], send[4]],
        compact: [times[2], times[4]],
        recent,
        person,
        place,
        restoredMB: +restoredMB.toFixed(2),
        heapMB: +((heap() - base) / 1048576).toFixed(2),
      }),
    )
  }
}
try {
  for (const n of [100, 1000, 10000]) run(n)
} finally {
  if (fs.existsSync(file)) fs.unlinkSync(file)
  fs.rmdirSync(temp)
}
