import { readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { catalog } from '../src/scenes'
import { expand, mill, well, type MapFile } from './expand'

export const scene = 'r04-mills'
export const bank = JSON.parse(readFileSync('test-scenes/bank.tmj', 'utf8')) as MapFile
export const placements = [
  { prefab: mill, uid: 'west', x: 425, y: 465 },
  { prefab: mill, uid: 'east', x: 1335, y: 485 },
  { prefab: well, uid: 'river', x: 810, y: 395 },
]
if (resolve(process.argv[1]!) === fileURLToPath(import.meta.url)) {
  const map = expand(scene, bank, placements)
  writeFileSync('.' + catalog.get(scene)!.map, JSON.stringify(map, null, 2) + '\n')
}
