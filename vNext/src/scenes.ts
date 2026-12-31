import homes from '../test-scenes/r07/catalog.json'
import { teaSet } from './assets/tea'
import { frames as seatFrames } from '../test-scenes/r02/e1/layout'
// Paths are relative to the Vite site root. Keep scene identity independent of display text.
export type Box = { x: number; y: number; width: number; height: number }
export type CameraSpec = { width: number; height: number; offsetY: number; bounds?: Box }
export type Track = { file: string; volume: number }
export type FrameSpec = { file: string; crop?: readonly [number, number, number, number] }
export interface SceneSpec {
  id: string
  name: string
  region?: string
  map: string
  camera?: CameraSpec
  player?: { scale: number; stepLength: number }
  effects?: Record<string, FrameSpec>
  frames?: Record<string, FrameSpec>
  music?: Track
  ambience?: Track
}

export const defaultCamera: CameraSpec = { width: 1600, height: 900, offsetY: 162 }
export const defaultPlayer = { scale: 0.5, stepLength: 81 }
export const firstScene = 'street'
const market = '/dengshi/market.png'
const folk = '/dengshi/folk.png'
const streetFrames = {
  fruit: { file: market, crop: [15, 15, 615, 604] },
  crates: { file: market, crop: [650, 100, 650, 500] },
  plants: { file: market, crop: [20, 630, 580, 530] },
  bench: { file: market, crop: [630, 660, 675, 510] },
  seller: { file: folk, crop: [140, 18, 340, 865] },
  cook: { file: folk, crop: [660, 10, 460, 870] },
  reader: { file: folk, crop: [1270, 5, 390, 876] },
} satisfies Record<string, FrameSpec>

export function catalogOf(definitions: SceneSpec[]) {
  const catalog = new Map<string, SceneSpec>()
  for (const spec of definitions) {
    if (
      !/^[a-z][a-z0-9-]*$/.test(spec.id) ||
      catalog.has(spec.id) ||
      !spec.name.trim() ||
      !spec.map.startsWith('/')
    )
      throw new Error('场景 ID 重复或配置无效 ' + spec.id)
    const c = spec.camera ?? defaultCamera,
      p = spec.player ?? defaultPlayer
    if (
      ![c.width, c.height, p.scale, p.stepLength].every((n) => Number.isFinite(n) && n > 0) ||
      !Number.isFinite(c.offsetY)
    )
      throw new Error('镜头或角色参数无效 ' + spec.id)
    for (const track of [spec.music, spec.ambience]) {
      if (track && (!track.file.startsWith('/') || !(track.volume >= 0 && track.volume <= 1)))
        throw new Error('声音配置无效 ' + spec.id)
    }
    catalog.set(spec.id, spec)
  }
  return catalog
}

const furniture = '/inn/furniture.png'
const definitions: SceneSpec[] = [
  { id: 'street', name: '灯市街 · 客栈前', map: '/maps/dengshi.tmj', frames: streetFrames },
  {
    id: 'room',
    name: '同福客栈 · 大堂',
    map: '/maps/room.tmj',
    effects: { night: { file: '/inn/spritesSleep.png' } },
    frames: {
      curtain: { file: furniture, crop: [1017, 86, 510, 842] },
      feast: { file: furniture, crop: [8, 100, 746, 482] },
      tea: teaSet.source,
      post: { file: furniture, crop: [782, 84, 194, 854] },
      reader: streetFrames.reader,
    },
    camera: { width: 1500, height: 824, offsetY: 96 },
    player: { scale: 0.7, stepLength: 105 },
  },
]

const yardFile = '/inn/spritesYard.png'
const props: Record<string, FrameSpec> = {}
for (const [id, crop] of Object.entries({
  well: [65, 0, 406, 340],
  mill: [570, 1, 400, 344],
  log: [1046, 52, 456, 282],
  stool: [604, 405, 320, 260],
  bucket: [165, 359, 218, 313],
  axe: [1098, 374, 362, 295],
  hen: [111, 696, 332, 318],
  white: [578, 692, 348, 309],
  tan: [1082, 695, 355, 305],
  lever: [841, 10, 76, 120],
} as const))
  props[id] = { file: yardFile, crop }
for (const [id, name, scale] of [
  ['yard', '后院', 0.68],
  ['lane', '客栈侧巷', 0.86],
  ['kitchen', '厨房', 0.95],
  ['roof', '房顶', 1],
  ['gallery', '二楼回廊', 0.96],
  ['guest-a', '东客房', 1.1],
  ['guest-b', '西客房', 1.1],
  ['keeper', '掌柜卧室', 1.07],
  ['men', '男寝', 1.12],
  ['women', '女寝', 1.12],
] as const) {
  definitions.push({
    id,
    name: '同福客栈 · ' + name,
    map: '/maps/' + id + '.tmj',
    camera: { width: 1672, height: 941, offsetY: 115 },
    player: { scale, stepLength: scale * 156 },
    effects: id === 'yard' ? props : {},
    frames: {
      ...props,
      fireGlow: { file: '/inn/kitchen.png', crop: [833, 350, 57, 44] },
      steam: { file: '/inn/kitchen.png', crop: [790, 123, 43, 77] },
      wing: { file: '/inn/structure/wing.png', crop: [0, 0, 413, 1903] },
      paving: { file: '/inn/ground/yard-paving.png' },
      leanTo: { file: '/inn/structure/lean-to.png' },
      penRail: { file: '/inn/structure/lean-to.png', crop: [0, 817, 1562, 190] },
      joint: { file: '/inn/yard.png', crop: [165, 84, 28, 222] },
      backPaving: { file: '/inn/yard.png', crop: [1200, 310, 232, 90] },
      apron: { file: '/inn/yard.png', crop: [1194, 399, 232, 160] },
      laundry: { file: '/inn/structure/wash-line.png', crop: [145, 120, 960, 1000] },
      woodFloor: { file: '/inn/men.png', crop: [1120, 530, 162, 263] },
      eastWall: { file: '/inn/structure/east-wall.png' },
      sideDoor: { file: '/inn/structure/passage.png' },
      tea: teaSet.source,
    },
  })
}
// This room is deliberately outside public/. Neither its files nor the test shortcut ship.
// Node tests have no Vite environment and check the full development catalog.
if (import.meta.env?.DEV ?? true) {
  const { fruit, crates, plants, bench } = streetFrames
  definitions.push({
    id: 'r08-road', name: 'R08 · 连续街道 A–C', map: '/test-scenes/r08/street.tmj',
    frames: { fruit, crates, plants, bench },
  })
  definitions.push({id:'r08-junction',name:'R08-D · 石街岔路',map:'/test-scenes/r08d/world.tmj'},
    {id:'r08-inside',name:'R08-D · 北宅',map:'/test-scenes/r08d/inside.tmj',frames:homes.find(h=>h.id==='r07-farm')!.frames,player:{scale:1,stepLength:156}})
  for (const {id,name,map,frames,effects} of homes) definitions.push({
    id,name,map,frames,effects:effects.neutral?{neutral:effects.neutral}:{},camera:{width:1600,height:900,offsetY:115},player:{scale:1,stepLength:156}
  })
  definitions.push({
    id: 'r04-mills',
    name: 'R04 · 河岸双磨',
    map: '/test-scenes/r04-mills.tmj',
    camera: { width: 1672, height: 940, offsetY: 115 },
    player: { scale: 0.68, stepLength: 0.68 * 156 },
    frames: { well: props.well!, mill: props.mill!, stool: props.stool! },
    effects: { bucket: props.bucket!, lever: props.lever! },
  })
  definitions.push({
    ...definitions.find(s => s.id === 'yard')!,
    id: 'r04-wells',
    name: 'R04 · 双井试验院',
    map: '/test-scenes/r04-wells.tmj',
  })
  for (const k of ['a', 'b']) {
    const root = '/test-scenes/r02/'
    const frames = ['bed-' + k, 'sun-' + k, 'rail', 'chest', 'table', 'stool',
      'bed-shade', 'chest-shade', 'table-shade', 'stool-shade', k === 'a' ? 'sew' : 'tea']
    definitions.push({
      id: 'r02-' + k,
      name: k === 'a' ? '住宅 A · 窗下做活' : '住宅 B · 中央待客',
      map: root + k + '.tmj',
      camera: { width: 1672, height: 941, offsetY: 115 },
      player: { scale: 1, stepLength: 156 },

      frames: Object.fromEntries(frames.flatMap(n => {
        const names = k === 'a' && ['table', 'sew', 'stool'].includes(n)
          ? [n, n + '-base', n + '-lit'] : [n]
        return names.map(name => [name, { file: root + name.replace(/-base$/, '') + '.png' }])
      })),
    })
    const original = definitions.at(-1)!
    if (k === 'b') definitions.push({...original,id:'r02-home',effects:{sew:{file:root+'sew.png'}},name:'R06 · 我的住宅',map:'/test-scenes/r05/b.tmj'})
    definitions.push({
      ...original,
      id: 'r02-compact-' + k,
      name: k === 'a' ? 'R05 · 紧凑 A 窗下针线' : 'R05 · 紧凑 B 围桌待客',
      map: '/test-scenes/r05/' + k + '.tmj',
    })
    definitions.push({
      ...original,
      id: 'r02-e1-' + k,
      name: k === 'a' ? '坐姿 A · 箱边与窗下' : '坐姿 B · 左席喝茶',
      map: root + 'e1/' + k + '.tmj',
      effects: Object.fromEntries(seatFrames().map(n => [n, {file: root + 'e1/' + n + '.png'}])),
    })
  }
  definitions.push({
    id: 'practice-room',
    name: '场景测试 · 室内',
    map: '/test-scenes/practice-room.tmj',
    camera: {
      width: 1500,
      height: 800,
      offsetY: 96,
      bounds: { x: 37, y: 20, width: 1700, height: 847 },
    },
    player: { scale: 0.8, stepLength: 112 },
    frames: { reader: streetFrames.reader, bench: streetFrames.bench },
    music: { file: '/test-scenes/music.wav', volume: 0.1 },
    ambience: { file: '/test-scenes/ambience.wav', volume: 0.08 },
  })
}
export const catalog = catalogOf(definitions)
