import { Ledger } from './e5-ledger'
// Fixed ring, stride 17. No pair matrix. Relative days only.
export function year(l: Ledger, n: number, y: number, offset = 0) {
  const id = (i: number) => 'p' + ((i + offset) % n)
  const d = l.d
  for (let i = 0; i < n; i++) d.names[id(i)] = '街坊' + i
  for (let j = 0; j < 4; j++) {
    d.day = (y - 1) * 365 + j * 80
    for (let i = 0; i < n; i++) {
      const a = id(i),
        b = id(i + 17),
        c = id(i + 31)
      l.bond(a, b).like = 1
      const f = l.fact('照面', a, b, '茶摊', '买茶')
      l.see(a, f, '常来')
      l.see(b, f, '招呼')
      if (j === 0 && i % 10 === 0) {
        const k = l.fact('避雨', a, b, '桥亭', '借伞')
        l.see(a, k, '借伞相助')
        l.see(b, k, '躲雨')
        d.items['伞' + k.id] = { ref: k.id, owner: b }
        l.promise(k.id, b, a, '保密')
        l.send(a, c, k.id)
      }
    }
  }
  d.day = y * 365
}
