import { mkdirSync, writeFileSync } from 'node:fs'
import { scan } from './scan'
const index = scan()
mkdirSync('artifacts/r03-c', { recursive: true })
writeFileSync('artifacts/r03-c/index.json', JSON.stringify(index, null, 2))
console.log(
  index.scenes + ' 张地图 · ' + index.items.length + ' 项登记 · ' + index.errors.length + ' 项错误',
)
if (index.errors.length) {
  console.error(index.errors.join('\n'))
  process.exitCode = 1
}
