import { readFileSync, writeFileSync } from 'node:fs'
const map = JSON.parse(readFileSync('public/maps/dengshi.tmj', 'utf8'))
const bodies = map.layers
  .flatMap((l) => l.objects ?? [])
  .filter((o) => o.type === 'npc')
  .map((o) => o.properties.find((p) => p.name === 'body').value)
for (const layer of map.layers)
  if (layer.objects)
    layer.objects = layer.objects.filter(
      (o) => !['door', 'entry', 'npcZone', 'npc'].includes(o.type) && !bodies.includes(o.id),
    )
writeFileSync(
  'test-scenes/r08/street.tmj',
  JSON.stringify(map).replaceAll('../dengshi/', '/dengshi/'),
)
