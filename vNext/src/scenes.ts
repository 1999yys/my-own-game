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

const definitions: SceneSpec[] = [
  { id: 'street', name: '灯市街 · 客栈前', map: '/maps/dengshi.tmj', frames: streetFrames },
  {
    id: 'room',
    name: '同福客栈 · 大堂',
    map: '/maps/room.tmj',
    camera: { width: 1500, height: 824, offsetY: 96 },
    player: { scale: 0.8, stepLength: 112 },
  },
]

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
