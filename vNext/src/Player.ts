import Phaser from 'phaser'
import type { Point, Area } from './MapLoader'

export class Player {
  private body!: Phaser.GameObjects.Image
  private glimpse!: Phaser.GameObjects.Image
  private shade!: Phaser.GameObjects.Image
  private stepLength!: number
  private dir: 'front' | 'side' | 'back' = 'front'
  private stride = 0
  attach(scene: Phaser.Scene, p: Point, { scale, stepLength }: Area['player'], face = 'front') {
    this.dir = 'front'
    this.stride = 0
    this.stepLength = stepLength
    this.shade = scene.add
      .image(p.x, p.y, 'props', 'front0')
      .setTintFill(0x321907)
      .setOrigin(0.5, 1)
      .setScale(scale * 0.92, scale * 0.35)
      .setAlpha(0.4)
      .setAngle(106)
    this.shade.setVisible(scene.game.renderer.type !== Phaser.CANVAS)
    this.body = scene.add.image(p.x, p.y, 'props', 'front0').setOrigin(0.5, 1).setScale(scale)
    this.glimpse = scene.add.image(p.x, p.y, 'props', 'front0').setOrigin(0.5, 1).setScale(scale)
    this.sync(p, 0, false, { face, motion: 0, sit: false })
    return [this.body, this.shade, this.glimpse]
  }
  sync(p: Point, occluder = 0, seated = false, pose?: { face: string; motion: number; sit: boolean }) {
    const dx = p.x - this.shade.x,
      dy = p.y - this.shade.y,
      d = Math.hypot(dx, dy)
    let frame = 0
    if (d > 0.001) {
      this.stride = (this.stride + d / this.stepLength) % 1
      this.dir = Math.abs(dx) > Math.abs(dy) * 0.75 ? 'side' : dy < 0 ? 'back' : 'front'
      const step = Math.floor(this.stride * 4)
      frame = [2, 1, 2, 3][step]!
      this.body.setFlipX(this.dir === 'side' ? dx < 0 : step >= 2)
    } else {
      this.stride = 0
      if (this.dir !== 'side') this.body.setFlipX(false)
    }
    if (seated) {
      this.dir = 'front'
      this.body.setFlipX(false)
      occluder = 0
    }
    if (pose) {
      this.dir = pose.face === 'front' ? 'front' : pose.face === 'back' ? 'back' : 'side'
      this.body.setFlipX(pose.face === 'left')
      frame = pose.motion > 0.45 ? 1 : 0
      this.body.setAngle((pose.face === 'left' ? -1 : 1) * pose.motion * 9)
    } else this.body.setAngle(0)
    this.shade.setVisible(!pose?.sit && !seated && this.body.scene.game.renderer.type !== Phaser.CANVAS)
    this.shade
      .setFrame(this.dir + frame)
      .setPosition(p.x, p.y)
      .setDepth(p.y - 0.1)
    // Match the camera's quantized translation. Keep physics, depth and
    // distance-based stride in continuous world coordinates.
    const { zoom, width, height } = this.body.scene.cameras.main
    const bob = d ? Math.sin(this.stride * Math.PI * 2) ** 2 * 2 : 0
    const x = (Math.round(p.x * zoom + width / 2) - width / 2) / zoom
    const y =
      (Math.round(
        (p.y - bob + (seated ? 38 : pose?.sit ? 43 : (pose?.motion ?? 0) * 6)) * zoom + height / 2,
      ) -
        height / 2) /
      zoom
    this.body
      .setFrame(this.dir + frame)
      .setPosition(x, y)
      .setDepth(p.y)
    if (pose?.sit) this.body.setCrop(0, 0, 92, 125)
    else this.body.setCrop()
    // Repeat only the occluded walker faintly above the foreground. The street,
    // tree and every other sprite remain fully opaque.
    this.glimpse.setVisible(occluder > 0)
    if (occluder)
      this.glimpse
        .setFrame(this.body.frame)
        .setPosition(this.body.x, this.body.y)
        .setFlipX(this.body.flipX)
        .setAlpha(0.49)
        .setDepth(occluder + 0.1)
  }
}
