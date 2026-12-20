import Phaser from 'phaser'
import type { Area, Art, Point } from './MapLoader'

type Sprite = Phaser.GameObjects.Image

// Project each actual alpha silhouette onto the pavement. Keep this separate from
// terrain and cache it across scene restarts. No source art is modified.
function castShadows(scene: Phaser.Scene, area: Area, entries: [Sprite, string][]) {
  if (!scene.textures.exists('street-shade')) {
    const layer = scene.textures.createCanvas('street-shade', area.width, area.height)!
    const ctx = layer.getContext()
    for (const [sprite, frame] of entries) {
      const { x, y, displayWidth: w, displayHeight: h } = sprite
      const { source, cutX, cutY, cutWidth, cutHeight } = sprite.frame
      const facade = ['silk', 'inn', 'bun'].includes(frame)
      const tree = frame === 'tree'
      const person = ['cook', 'seller', 'reader'].includes(frame)
      function cast(dx: number, dy: number, opacity: number, soft: number) {
        ctx.save()
        ctx.transform(1, 0, -dx / h, -dy / h, x, y - (person ? 3 : tree ? 20 : 10))
        ctx.globalAlpha = opacity
        ctx.filter = 'blur(' + soft + 'px)'
        ctx.drawImage(
          source.image as HTMLCanvasElement,
          cutX,
          cutY,
          cutWidth,
          cutHeight,
          -w / 2,
          -h,
          w,
          h,
        )
        ctx.restore()
      }
      cast(
        tree ? 98 : facade ? 36 : person ? 23 : 22,
        tree ? 38 : facade ? 36 : person ? 12 : 18,
        tree ? 0.27 : 0.22,
        tree ? 3 : 1.3,
      )
      if (!tree) cast(3, person ? 6 : 14, 0.3, 1)
    }
    ctx.globalCompositeOperation = 'source-in'
    ctx.fillStyle = '#422710'
    ctx.fillRect(0, 0, area.width, area.height)
    layer.refresh()
  }
  scene.add.image(0, 0, 'street-shade').setOrigin(0).setDepth(5)
}

function facade(scene: Phaser.Scene, sprite: Sprite, item: Art) {
  const { x, y, width, height, cut, sign } = item
  if (cut) {
    // A second draw of just the overhang lets the player walk behind the fringe.
    const edge = scene.add
      .image(x, y, sprite.texture.key, sprite.frame.name)
      .setOrigin(0.5, 1)
      .setScale(sprite.scale)
      .setDepth(930)
    edge.setCrop(0, 0, edge.width, Math.round(cut * edge.height))
  }
  if (sign) {
    scene.add
      .text(x - width * 0.006, y - height * 0.343, sign, {
        fontFamily: 'KaiTi, STKaiti, serif',
        fontSize: '26px',
        fontStyle: 'bold',
        color: '#ffe1a0',
        stroke: '#521e0e',
        strokeThickness: 1,
        resolution: 3,
        shadow: { offsetX: 1, offsetY: 2, color: '#1d0e06', fill: true },
      })
      .setOrigin(0.5)
      .setDepth(931)
  }
}

export function scenery(scene: Phaser.Scene, area: Area, feet: Point) {
  scene.add.image(0, 0, area.key).setOrigin(0).setDepth(-10)
  const animate = !matchMedia('(prefers-reduced-motion: reduce)').matches
  const pages = scene.textures.getTextureKeys().filter((key) => key.startsWith('street-'))
  const entries: [Sprite, string][] = []
  const foreground: Sprite[] = []
  for (const item of area.art) {
    const { x, y, width, frame, depth } = item
    const key = pages.find((k) => scene.textures.get(k).has(frame))!
    const sprite = scene.add.image(x, y, key, frame).setOrigin(0.5, 1).setDepth(depth)
    sprite.setScale(width / sprite.width)
    if (frame === 'string' || frame === 'skiff') {
      if (animate)
        scene.tweens.add({
          targets: sprite,
          y: y + (frame === 'string' ? 2 : 3),
          duration: frame === 'string' ? 2050 : 3100,
          ease: 'Sine.easeInOut',
          yoyo: true,
          repeat: -1,
        })
    } else if (frame !== 'bamboo') {
      entries.push([sprite, frame])
      if (frame === 'tree' || frame === 'fruit') foreground.push(sprite)
      if (depth < 20) facade(scene, sprite, item)
    }
  }
  const lamp = area.targets.find((t) => t.kind === 'lamp')
  if (!lamp) return
  const x = lamp.x + lamp.width / 2,
    y = lamp.y + lamp.height
  const post = scene.add
    .image(x, y, 'props', 'lantern')
    .setOrigin(0.5, 1)
    .setDepth(y - 6)
  post.setScale(lamp.height / post.height)
  entries.push([post, 'post'])
  castShadows(scene, area, entries)
  const fire = scene.add
    .image(x, y, 'props', 'lantern')
    .setOrigin(0.5, 1)
    .setScale(post.scale)
    .setCrop(0, 0, post.width, post.height * 0.62)
    .setBlendMode(Phaser.BlendModes.ADD)
    .setDepth(post.depth + 0.1)
  if (animate)
    scene.tweens.add({
      targets: fire,
      alpha: { from: 0.24, to: 0.49 },
      duration: 950,
      yoyo: true,
      repeat: -1,
    })
  function light(on: boolean) {
    post.setTint(on ? 0xffffff : 0xa8a4a5)
    fire.setVisible(on)
  }
  light(Boolean(scene.registry.get('lit')))
  function occluder() {
    return foreground.find(
      (s) =>
        feet.y < s.depth &&
        feet.y > s.y - s.displayHeight &&
        Math.abs(feet.x - s.x) < s.displayWidth * 0.5 + 20,
    )?.depth
  }
  return { light, occluder }
}
