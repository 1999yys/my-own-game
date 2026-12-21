import Phaser from 'phaser'
import type { Area, Art, Point } from './MapLoader'

import type { SceneAssets } from './SceneAssets'
type Sprite = Phaser.GameObjects.Image

// Project each actual alpha silhouette onto the pavement. Keep this separate from
// terrain and cache it across scene restarts. No source art is modified.
function castShadows(scene: Phaser.Scene, area: Area, key: string, entries: [Sprite, Art['shadow']][]) {
  if (!scene.textures.exists(key)) {
    const layer = scene.textures.createCanvas(key, area.width, area.height)!
    const ctx = layer.getContext()
    for (const [sprite, style] of entries) {
      const { x, y, displayWidth: w, displayHeight: h } = sprite
      const { source, cutX, cutY, cutWidth, cutHeight } = sprite.frame
      const facade = style === 'facade'
      const tree = style === 'tree'
      const person = style === 'actor'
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
  scene.add.image(0, 0, key).setOrigin(0).setDepth(5)
}

function facade(scene: Phaser.Scene, sprite: Sprite, item: Art, front: number) {
  const { x, y, width, height, cut, sign } = item
  if (cut) {
    // A second draw of just the overhang lets the player walk behind the fringe.
    const edge = scene.add
      .image(x, y, sprite.texture.key, sprite.frame.name)
      .setOrigin(0.5, 1)
      .setScale(sprite.scale)
      .setDepth(front)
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
      .setDepth(front + 1)
  }
}

export function scenery(
  scene: Phaser.Scene,
  area: Area,
  feet: Point,
  pack: ReturnType<SceneAssets['enter']>,
) {
  scene.add.image(0, 0, pack.ground).setOrigin(0).setDepth(-10)
  const animate = !matchMedia('(prefers-reduced-motion: reduce)').matches
  const entries: [Sprite, Art['shadow']][] = []
  const foreground: Sprite[] = []
  for (const item of area.art) {
    const { x, y, width, frame, depth } = item
    const sprite = scene.add.image(x, y, pack.pages.get(frame)!, frame).setOrigin(0.5, 1).setDepth(depth)
    sprite.setName(frame).setFlipX(item.flipX)
    if (item.npcId) sprite.setName('npc:' + item.npcId)
    sprite.setScale(width / sprite.width)
    if (item.motion === 'fire') {
      sprite.setBlendMode(Phaser.BlendModes.ADD).setAlpha(0.11)
      if (animate)
        scene.tweens.add({
          targets: sprite,
          alpha: 0.31,
          yoyo: true,
          duration: 225,
          repeat: -1,
          ease: 'Sine.easeInOut',
        })
    }
    if (item.motion === 'steam') {
      sprite.setBlendMode(Phaser.BlendModes.SCREEN).setAlpha(0.17)
      if (animate)
        scene.tweens.add({
          targets: sprite,
          y: y - 54,
          x: x + 10,
          alpha: 0,
          duration: item.duration || 2600,
          repeat: -1,
        })
    }
    if (item.bob && animate)
      scene.tweens.add({
        targets: sprite,
        y: y + item.bob,
        duration: item.duration,
        ease: 'Sine.easeInOut',
        yoyo: true,
        repeat: -1,
      })
    if (item.shadow !== 'none') entries.push([sprite, item.shadow])
    if (item.occludes) foreground.push(sprite)
    if (item.cut || item.sign) facade(scene, sprite, item, area.height + 2)
  }

  const lamps = new Map<string, (on: boolean) => void>()
  for (const lamp of area.targets) {
    if (lamp.kind !== 'lamp') continue
    const x = lamp.x + lamp.width / 2,
      y = lamp.y + lamp.height
    const post = scene.add
      .image(x, y, 'props', 'lantern')
      .setOrigin(0.5, 1)
      .setDepth(y - 6)
    post.setScale(lamp.height / post.height)
    entries.push([post, 'prop'])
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
    const display = (on: boolean) => {
      post.setTint(on ? 0xffffff : 0xa8a4a5)
      fire.setVisible(on)
    }
    lamps.set(lamp.uid, display)
    display(Boolean(scene.registry.get(lampKey(area, lamp.uid))))
  }
  if (entries.length) castShadows(scene, area, pack.shadow, entries)
  function occluder() {
    return foreground.reduce(
      (depth, s) =>
        feet.y < s.depth &&
        feet.y > s.y - s.displayHeight &&
        Math.abs(feet.x - s.x) < s.displayWidth * 0.5 + 20
          ? Math.max(depth, s.depth)
          : depth,
      0,
    )
  }
  return { lamps, occluder }
}

export const lampKey = (area: Area, uid: string) => 'lit:' + area.key + ':' + uid
