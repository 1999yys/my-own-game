import { test } from 'node:test'
import assert from 'node:assert/strict'
import { gait, options, lookKey, variants } from '../test-scenes/r09/motion'
test('four directions alternate, settle, restart and reverse on actual displacement', () => {
  for (const [dx, dy, base] of [
    [1, 0, 6],
    [-1, 0, 9],
    [0, 1, 0],
    [0, -1, 3],
  ] as const) {
    for (const adapt of [false, true]) {
      options.adapt = adapt
      const walk = gait(0, 0)
      const stride = adapt ? (dx ? 100 : 80) : 156
      const move = (n: number) => walk(dx * n, dy * n, 156)
      assert.deepEqual(
        [1, 2, 3, 4].map((i) => move((stride * (i - 0.5)) / 4)),
        [base + 1, base, base + 2, base],
      )
      assert.equal(move(stride * 0.875), base)
      assert.equal(move(stride * 0.875 + 2), base + 1)
      assert.equal(move(stride * 0.875), ({ 0: 4, 3: 1, 6: 10, 9: 7 } as const)[base])
    }
  }
  options.adapt = false
})
test('outfit and head scale partition the cache', () => {
  assert.equal(new Set(variants.flatMap((_, i) => [lookKey(i, true), lookKey(i, false)])).size, 16)
})
