import Phaser from 'phaser'
import { checkService } from './api'

import { prepareStreet, sources } from './StreetAtlas'
import { MapLoader } from './MapLoader'

export class BootScene extends Phaser.Scene {
  constructor() {
    super('boot')
  }
  preload() {
    this.load.json('street', '/maps/dengshi.tmj')
    this.load.json('room', '/maps/room.tmj')
    this.load.image('room', '/art/room.png')
    for (const key of sources) this.load.image('ds-' + key, '/dengshi/' + key + '.png')
    this.load.image('hero', '/art/hero.png')
    this.load.image('lamp', '/art/lamp.png')
    this.load.on('loaderror', (file: Phaser.Loader.File) => {
      document.querySelector('#loading')!.textContent = '素材载入失败 · ' + file.key
    })
  }
  create() {
    for (const key of ['street', 'room'] as const) {
      const area = MapLoader.parse(key, this.cache.json.get(key))
      if (key === 'street') prepareStreet(this.textures, area)
      const tex = this.textures.get(key).getSourceImage()
      if (tex.width * area.height !== tex.height * area.width) throw new Error('底图比例与 Tiled 不符')
      this.registry.set(key, area)
    }
    prepareAtlas(this.textures)
    void checkService().then((ok) => {
      this.registry.set('online', ok)
      document.getElementById('offline')!.hidden = ok
    })
    document.getElementById('loading')!.hidden = true
    this.scene.start('town', { key: 'street' })
  }
}

// Tested source sheet is hand-spaced, not an evenly padded spritesheet.
// Centers and sole lines are source pixels. Align every frame to the same feet.
const poses = {
  front: [
    [156, 409],
    [455, 414],
    [740, 408],
    [1028, 415],
  ],
  side: [
    [157, 848],
    [451, 838],
    [740, 848],
    [1040, 839],
  ],
  back: [
    [155, 1301],
    [451, 1304],
    [738, 1301],
    [1029, 1305],
  ],
} as const
function prepareAtlas(textures: Phaser.Textures.TextureManager) {
  // WebGL 1 requires power-of-two pages for mipmaps. Pack the two
  // transparent sources once to avoid shimmer while walking at small scales.
  const atlas = textures.createCanvas('props', 512, 1024)!
  const ctx = atlas.getContext()
  const sheet = textures.get('hero').getSourceImage() as HTMLImageElement
  const lamp = textures.get('lamp').getSourceImage() as HTMLImageElement
  ctx.imageSmoothingQuality = 'high'
  Object.entries(poses).forEach(([dir, row], j) => {
    row.forEach(([x, y], i) => {
      const left = i * 124 + 10,
        top = j * 200 + 8
      ctx.drawImage(sheet, x - 118, Math.max(0, y - 410), 236, 412, left, top, 92, 160)
      atlas.add(dir + i, 0, left, top, 92, 160)
    })
  })
  ctx.drawImage(lamp, 36, 624, 112, 212)
  atlas.add('lantern', 0, 36, 624, 112, 212)
  atlas.refresh()
  textures.remove('hero')
  textures.remove('lamp')
}
