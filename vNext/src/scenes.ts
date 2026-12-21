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
      tea: { file: furniture, crop: [110, 641, 560, 312] },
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
      'chicken-front': { file: '/inn/props/chicken-pen.png', crop: [0, 326, 736, 94] },
      'rabbit-front': { file: '/inn/props/rabbit-pen.png', crop: [0, 313, 729, 88] },
      chicken: { file: '/inn/props/chicken-pen.png' },
      rabbit: { file: '/inn/props/rabbit-pen.png' },
      sideDoor: { file: '/inn/structure/passage.png' },
      tea: { file: furniture, crop: [110, 641, 560, 312] },
    },
  })
}
// This room is deliberately outside public/. Neither its files nor the test shortcut ship.
// Node tests have no Vite environment and check the full development catalog.
if (import.meta.env?.DEV ?? true) {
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
