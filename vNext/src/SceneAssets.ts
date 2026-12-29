import Phaser from 'phaser'
import type { Area } from './MapLoader'

// Only the current and most recently used areas retain their packed textures and decoded audio.
export class SceneAssets {
  private recent = new Map<string, Pack>()
  get size() {
    return this.recent.size
  }

  preload(scene: Phaser.Scene, area: Area) {
    if (this.recent.has(area.key)) return
    if (this.size >= 2) {
      const oldest = this.recent.keys().next().value!
      const pack = this.recent.get(oldest)!
      for (const key of pack.keys) if (scene.textures.exists(key)) scene.textures.remove(key)
      for (const key of pack.audio) scene.cache.audio.remove(key)
      this.recent.delete(oldest)
    }
    for (const path of sources(area)) scene.load.image(raw(area, path), path)
    for (const { channel, track } of area.tracks) scene.load.audio(soundKey(area, channel), track.file)
  }

  enter(scene: Phaser.Scene, area: Area, keepTiles = false) {
    const hit = this.recent.get(area.key)
    const prefix = 'area:' + area.key + ':'
    const pack: Pack = hit ?? {
      ground: prefix + 'ground',
      shadow: prefix + 'shade',
      pages: new Map(),
      keys: new Set(),
      audio: area.tracks.map((t) => soundKey(area, t.channel)),
    }
    if (!hit) {
      try {
        for (const path of sources(area))
          if (!scene.textures.exists(raw(area, path))) throw new Error('缺少图片 ' + path)
        prepare(scene.textures, area, pack, keepTiles)
        pack.keys.add(pack.shadow)
      } catch (error) {
        for (const key of pack.keys) if (scene.textures.exists(key)) scene.textures.remove(key)
        for (const key of pack.audio) scene.cache.audio.remove(key)
        throw error
      } finally {
        for (const path of sources(area)) {
          const key = raw(area, path)
          if (key !== pack.ground && scene.textures.exists(key)) scene.textures.remove(key)
        }
      }
    }
    this.recent.delete(area.key)
    this.recent.set(area.key, pack)
    const playing: Phaser.Sound.BaseSound[] = []
    for (const { channel, track } of area.tracks) {
      const key = soundKey(area, channel)
      if (!scene.cache.audio.exists(key)) continue // Missing audio must not block navigation.
      const sound = scene.sound.add(key, { loop: true, volume: track.volume })
      playing.push(sound)
      sound.play()
    }
    if (playing.length)
      scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
        for (const sound of playing) scene.sound.remove(sound)
      })
    return pack
  }
}

type Pack = {
  ground: string
  shadow: string
  pages: Map<string, string>
  keys: Set<string>
  audio: string[]
}
const sources = (area: Area) =>
  new Set([
    area.image,
    ...Object.values(area.effects).map((f) => f.file),
    ...area.art.map((item) => item.source.file),
  ])
const raw = (area: Area, path: string) => 'area:' + area.key + ':raw:' + path
const soundKey = (area: Area, channel: string) => 'area:' + area.key + ':' + channel

function prepare(textures: Phaser.Textures.TextureManager, area: Area, pack: Pack, keepTiles: boolean) {
  const source = (path: string) => textures.get(raw(area, path)).getSourceImage() as HTMLImageElement
  const base = source(area.image)
  if (!area.ground) {
    if (base.width !== area.width || base.height !== area.height)
      throw new Error('图像层须与世界尺寸相同 ' + area.image)
    pack.ground = raw(area, area.image)
    pack.keys.add(pack.ground)
  } else {
    const { w, h, columns, data, tileCount } = area.ground
    if (base.width % w || (Math.floor(base.height / h) * base.width) / w !== tileCount)
      throw new Error('地面图块尺寸不符 ' + area.image)
    if (keepTiles) {
      pack.ground = raw(area, area.image)
      pack.keys.add(pack.ground)
    } else {
      const floor = textures.createCanvas(pack.ground, area.width, area.height)!
      pack.keys.add(floor.key)
      data.forEach((gid, i) => {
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
    }
  }
  const effects = Object.entries(area.effects).map(([frame, source]) => ({
    frame,
    source,
    height: 100,
    width: frame === 'night' ? 300 : 84,
  }))
  if (!area.art.length && !effects.length) return
  for (const item of area.art) {
    const img = source(item.source.file)
    const [x, y, w, h] = item.source.crop ?? [0, 0, img.width, img.height]
    if (
      x < 0 ||
      y < 0 ||
      w <= 0 ||
      h <= 0 ||
      x + w > img.width ||
      y + h > img.height ||
      Math.abs(item.height - (item.width * h) / w) > 1
    )
      throw new Error('素材裁框或比例不匹配 ' + item.frame)
  }
  // Downsample once from the originals, with gutters for WebGL mipmaps.
  // Keep the largest instance of each frame at up to 2x world resolution.
  const items = [...area.art, ...effects].sort((a, b) => a.width - b.width)
  const unique = [...new Map(items.map((a) => [a.frame, a])).values()].sort(
    (a, b) => b.height - a.height,
  )
  let page = 0,
    x = 8,
    y = 8,
    row = 0
  const next = () => {
    const sheet = textures.createCanvas('area:' + area.key + ':atlas:' + page++, 2048, 2048)!
    pack.keys.add(sheet.key)
    return sheet
  }
  let sheet = next()
  for (const item of unique) {
    const src = source(item.source.file)
    const [sx, sy, sw, sh] = item.source.crop ?? [0, 0, src.width, src.height]
    const width = Math.min(sw, Math.round(item.width * 2)),
      height = Math.round((width * sh) / sw)
    if (width > 2032 || height > 2032) throw new Error('素材尺寸不匹配 ' + item.frame)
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
    pack.pages.set(item.frame, sheet.key)
    sheet.add(item.frame, 0, x, y, width, height)
    row = Math.max(row, Math.ceil(height / 2) * 2)
    x += Math.ceil(width / 2) * 2 + 16
  }
  sheet.refresh()
}
