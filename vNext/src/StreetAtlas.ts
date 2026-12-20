import type Phaser from 'phaser'
import type { Area } from './MapLoader'

export const sources = [
  'base',
  'inn',
  'bun',
  'silk',
  'bamboo',
  'string',
  'skiff',
  'tree',
  'market',
  'folk',
] as const
// Bounds in the two hand-spaced transparent sheets, in source pixels.
const slices: Record<string, [string, number, number, number, number]> = {
  fruit: ['market', 15, 15, 615, 604],
  crates: ['market', 650, 100, 650, 500],
  plants: ['market', 20, 630, 580, 530],
  bench: ['market', 630, 660, 675, 510],
  seller: ['folk', 140, 18, 340, 865],
  cook: ['folk', 660, 10, 460, 870],
  reader: ['folk', 1270, 5, 390, 876],
}
export function prepareStreet(textures: Phaser.Textures.TextureManager, area: Area) {
  const source = (key: string) => textures.get('ds-' + key).getSourceImage() as HTMLImageElement
  const ground = area.ground!
  const floor = textures.createCanvas('street', area.width, area.height)!
  const base = source('base')
  const { w, h, columns } = ground
  if (base.width % w || (Math.floor(base.height / h) * base.width) / w !== 190)
    throw new Error('地面图块尺寸不符')
  ground.data.forEach((gid, i) => {
    const sy = Math.floor(((gid - 1) * w) / base.width) * h
    floor
      .getContext()
      .drawImage(
        base,
        ((gid - 1) * w) % base.width,
        sy,
        w,
        h,
        (i % columns) * w,
        Math.floor(i / columns) * h,
        w,
        h,
      )
  })
  floor.refresh()

  // Downsample once from the originals, with gutters for WebGL mipmaps.
  // Keep the largest instance of each frame at up to 2x world resolution.
  const items = [...area.art].sort((a, b) => a.width - b.width)
  const unique = [...new Map(items.map((a) => [a.frame, a])).values()].sort(
    (a, b) => b.height - a.height,
  )
  let page = 0,
    x = 8,
    y = 8,
    row = 0
  const next = () => textures.createCanvas('street-' + page++, 2048, 2048)!
  let sheet = next()
  for (const item of unique) {
    const src = source(slices[item.frame]?.[0] ?? item.frame)
    const [, sx, sy, sw, sh] = slices[item.frame] ?? [item.frame, 0, 0, src.width, src.height]
    const width = Math.min(sw, Math.round(item.width * 2)),
      height = Math.round((width * sh) / sw)
    if (width > 2032 || height > 2032 || Math.abs(item.height - (item.width * sh) / sw) > 1)
      throw new Error('素材尺寸不匹配 ' + item.frame)
    if (x + width + 8 > 2048) {
      x = 8
      y += row + 16
      row = 0
    }
    if (y + height + 8 > 2048) {
      sheet.refresh()
      sheet = next()
      x = y = 8
      row = 0
    }
    const ctx = sheet.getContext()
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(src, sx, sy, sw, sh, x, y, width, height)
    sheet.add(item.frame, 0, x, y, width, height)
    row = Math.max(row, Math.ceil(height / 2) * 2)
    x += Math.ceil(width / 2) * 2 + 16
  }
  sheet.refresh()
  for (const key of sources) textures.remove('ds-' + key)
}
