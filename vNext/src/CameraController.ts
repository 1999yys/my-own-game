import { defaultCamera } from './scenes'
import type Phaser from 'phaser'
import type { Area, Point } from './MapLoader'

// CSS pixels describe layout. Phaser uses physical buffer pixels. Tiled coordinates
// are world units. Camera zoom is the only conversion between buffer and world.
export function viewport(width: number, height: number, dpr: number, spec = defaultCamera) {
  const w = Math.round(width * dpr),
    h = Math.round(height * dpr)
  return {
    w,
    h,
    zoom: Math.max(
      w / spec.width,
      h / spec.height,
      dpr * 0.72,
      spec.bounds ? w / spec.bounds.width : 0,
      spec.bounds ? h / spec.bounds.height : 0,
    ),
  }
}
export class CameraController {
  private center: Point | undefined
  private readonly camera: Phaser.Cameras.Scene2D.Camera
  private dpr = 0
  private readonly observer: ResizeObserver
  constructor(
    private scene: Phaser.Scene,
    private area: Area,
    private subject: Point,
  ) {
    this.camera = scene.cameras.main
    this.observer = new ResizeObserver(() => this.resize())
    this.observer.observe(scene.game.canvas.parentElement!)
    this.resize()
  }
  private resize() {
    const el = this.scene.game.canvas.parentElement!
    if (!el.clientWidth || !el.clientHeight) return
    this.dpr = window.devicePixelRatio || 1
    const { w, h, zoom } = viewport(el.clientWidth, el.clientHeight, this.dpr, this.area.camera)
    this.scene.scale.resize(w, h)
    this.camera.setSize(w, h).setZoom(zoom)
    this.center = undefined
    this.update(0)
  }
  update(seconds: number) {
    if (this.dpr !== window.devicePixelRatio) {
      this.resize()
      return
    }
    const c = this.camera,
      hw = c.width / (2 * c.zoom),
      hh = c.height / (2 * c.zoom)
    const { bounds, offsetY } = this.area.camera
    const x = Math.max(bounds.x + hw, Math.min(bounds.x + bounds.width - hw, this.subject.x))
    const y = Math.max(bounds.y + hh, Math.min(bounds.y + bounds.height - hh, this.subject.y - offsetY))
    const center = (this.center ??= { x, y })
    const alpha = 1 - Math.exp(-seconds * 11)
    center.x += (x - center.x) * alpha
    center.y += (y - center.y) * alpha
    // Quantize the final translation only. Never round the simulation or zoom.
    c.centerOn(Math.round(center.x * c.zoom) / c.zoom, Math.round(center.y * c.zoom) / c.zoom)
  }
  destroy() {
    this.observer.disconnect()
  }
}
