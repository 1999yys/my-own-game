import Phaser from 'phaser'
import { checkService } from './api'

import { catalog, firstScene } from './scenes'
import { MapLoader } from './MapLoader'

export class BootScene extends Phaser.Scene {
  constructor() {
    super('boot')
  }
  preload() {
    for (const { id, map } of catalog.values()) this.load.json(id, map)
    this.load.image('hero', '/art/hero.png')
    this.load.image('lamp', '/art/lamp.png')
    this.load.on('loaderror', (file: Phaser.Loader.File) => {
      document.querySelector('#loading')!.textContent = '素材载入失败 · ' + file.key
    })
  }
  create() {
    const maps = new Map<string, ReturnType<typeof MapLoader.parse>>()
    try {
      for (const id of catalog.keys()) {
        const data = this.cache.json.get(id)
        if (!data) throw new Error('地图未载入 ' + id)
        maps.set(id, MapLoader.parse(id, data))
        this.cache.json.remove(id)
      }
      MapLoader.validateLinks(maps)
      this.registry.set('areas', maps)
      prepareAtlas(this.textures)
    } catch (error) {
      document.getElementById('loading')!.textContent = '场景初始化失败 · ' + String(error)
      throw error
    }
    void checkService().then((ok) => {
      this.registry.set('online', ok)
      document.getElementById('offline')!.hidden = ok
    })
    const lab = import.meta.env.DEV && new URLSearchParams(location.search)
    if (lab && lab.has('f4')) {
      void import('../test-scenes/r09/f4-view').then(({experiment}) => {
        this.registry.set('f4',experiment())
        this.scene.start('town',{key:firstScene})
      })
      return
    }
    if(lab && lab.has('d24') && !lab.has('bench')){
      this.scene.start('town',{key:'r08-junction'})
      return
    }
    if (lab && (lab.has('d13') || lab.has('d24'))) {
      this.scene.start('town', { key: 'r04-mills' })
      return
    }
    if (lab && (lab.has('c1') || lab.has('c234') || lab.has('c5'))) {
      const panel = lab.has('c5')
        ? import('../test-scenes/r09/distance-panel')
        : lab.has('c234')
        ? import('../test-scenes/r09/resident-panel')
        : import('../test-scenes/r09/clock-panel')
      void panel.then(({mount}) => {
        const dispose = mount()
        if (dispose) this.game.events.once('destroy', dispose)
      })
      this.scene.start('town', { key: 'r08-junction', entry: 'porch' })
      return
    }
    this.scene.start('town', { key: firstScene })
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
