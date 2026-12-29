import data from './poses.json'
export type Pose = { size: number[]; hip: number[]; soles: number[][]; behind?: boolean }
export const poses: Record<string, Pose> = data.poses
export const chairs = data.chairs
export const actors = [
  { id: 'hero', name: '主角', tea: true },
  { id: 'cook', name: '掌柜', tea: false },
  { id: 'seller', name: '果贩', tea: false },
]
export const frames = () => [
  ...Object.entries(poses).flatMap(([key, p]) => (p.behind ? [key, key + '-behind'] : [key])),
  'tray-one',
  'tray-two',
  'stool-a',
  'stool-b',
]
export function layout(x: number, y: number, chair: keyof typeof chairs, p: Pose) {
  const { size, seat } = chairs[chair]
  const left = x - Math.floor(size[0]! / 2),
    top = y - size[1]!
  const cx = left + seat[0]!,
    cy = top + seat[1]!
  return { left, top, cx, cy, ox: cx - p.hip[0]!, oy: cy - p.hip[1]! }
}
export function teaFrame(elapsed: number) {
  if (elapsed < 0) return 'rest'
  for (const [i, ms] of data.duration.entries()) {
    if (elapsed < ms) return data.order[i]!
    elapsed -= ms
  }
  return 'rest'
}
export const teaEnd = data.duration.reduce((s, n) => s + n, 0)
export const traySize = data.traySize
