// Export editable candidates from the same Tiled sources the game reads.
// Optional: node tools/inn.mjs yard hens 10 -4 (preview a relative move).
import { mkdirSync, readFileSync, writeFileSync, readdirSync } from 'node:fs'
const [scene, uid, dx, dy] = process.argv.slice(2)
const files = readdirSync('public/maps').filter(
  (f) => f.endsWith('.tmj') && (!scene || f === scene + '.tmj'),
)
if (!files.length) throw Error('找不到地图 ' + scene)
mkdirSync('artifacts/maps', { recursive: true })
for (const file of files) {
  const map = JSON.parse(readFileSync('public/maps/' + file, 'utf8'))
  if (uid) {
    const layer = map.layers.find((l) => {
      const id = l.properties?.find((p) => p.name === 'owner')?.value
      return (
        id &&
        l.objects.find((o) => o.id === id)?.properties.some((p) => p.name === 'uid' && p.value === uid)
      )
    })
    if (!layer || ![Number(dx), Number(dy)].every(Number.isFinite))
      throw Error('检查设施 uid 和偏移量 ' + uid)
    layer.offsetx = (layer.offsetx ?? 0) + Number(dx)
    layer.offsety = (layer.offsety ?? 0) + Number(dy)
  }
  writeFileSync('artifacts/maps/' + file, JSON.stringify(map, null, 2) + '\n')
}
