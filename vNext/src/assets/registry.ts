import type { FrameSpec } from '../scenes'
import { teaSet } from './tea'
import { chairs, poses, traySize } from '../../test-scenes/r02/e1/layout'

export const categories = ['家具', '器物', '人物', '设施', '动物', '建筑', '环境'] as const
export const statuses = ['正式', '候选', '测试', '历史保留'] as const
export const scopes = ['公共', '条件复用', '场景专属'] as const
export type Entry = {
  id: string
  name: string
  category: (typeof categories)[number]
  status: (typeof statuses)[number]
  scope: (typeof scopes)[number]
  source: FrameSpec
  form: '单件' | '整组' | '图集原图'
  tags?: readonly string[]
  note?: string
  pairs?: string[]
  anchor?: string
  size?: number[]
  // Explicit scene/local-key assertions, in addition to exact file + crop matching.
  bindings?: string[]
}
const yard = '/inn/spritesYard.png'
const home = '/test-scenes/r02/'
const furniture: Entry[] = [
  { ...teaSet, bindings: ['room/tea', 'guest-a/tea', 'guest-b/tea'] },
  {
    id: 'furniture.low-stool',
    name: '围坐矮木凳',
    category: '家具',
    status: '正式',
    scope: '条件复用',
    form: '单件',
    source: { file: yard, crop: [604, 405, 320, 260] },
    bindings: ['yard/stool'],
    tags: ['石磨', '座位'],
    note: '后院石磨围坐使用，未标定住宅坐姿。',
  },
  {
    id: 'furniture.square-table',
    name: '方木桌',
    category: '家具',
    status: '候选',
    scope: '条件复用',
    form: '单件',
    source: { file: home + 'table.png' },
    pairs: ['utensil.tea-tray', 'furniture.stool-a'],
    note: '窗下直射光需另配蒙版。',
  },
  {
    id: 'utensil.tea-tray',
    name: '茶具与木托盘',
    category: '器物',
    status: '候选',
    scope: '条件复用',
    form: '整组',
    source: { file: home + 'tea.png' },
    bindings: ['r02-b/tea', 'r02-e1-b/tea'],
    pairs: ['furniture.square-table'],
    note: '住宅静态桌面层，坐姿演示时由两态托盘替换。',
  },
  ...(['a', 'b'] as const).map(
    (k): Entry => ({
      id: 'furniture.stool-' + k,
      name: '独立木凳 ' + k.toUpperCase(),
      category: '家具',
      status: '候选',
      scope: '条件复用',
      form: '单件',
      source: { file: home + 'e1/stool-' + k + '.png' },
      size: chairs[k].size,
      anchor: '座心 ' + chairs[k].seat.join(', '),
      bindings: ['r02-e1-a/stool-' + k, 'r02-e1-b/stool-' + k],
      tags: ['座位', '坐姿'],
      note: k === 'a' ? '声明于试验资源包。默认画面由住宅底凳绘制。' : '坐姿实验按 B 切换显示。',
    }),
  ),
  {
    id: 'furniture.stool-base',
    name: '住宅木凳底件',
    category: '家具',
    status: '候选',
    scope: '条件复用',
    form: '单件',
    source: { file: home + 'stool.png' },
    tags: ['凳子'],
    note: '普通版与关光版共用，受光版独立。',
  },
  ...(['one', 'two'] as const).map(
    (n): Entry => ({
      id: 'utensil.tray-' + n,
      name: n === 'one' ? '单杯茶盘' : '双杯茶盘',
      category: '器物',
      status: '测试',
      scope: '条件复用',
      form: '整组',
      source: { file: home + 'e1/tray-' + n + '.png' },
      size: traySize,
      pairs: ['actor.hero.sip'],
      note: '饮茶切换左杯，B 住宅有茶桌。A 仅声明。',
    }),
  ),
]
const people: Entry[] = [
  {
    id: 'actor.scholar',
    name: '书生',
    category: '人物',
    status: '正式',
    scope: '公共',
    source: { file: '/dengshi/folk.png', crop: [1270, 5, 390, 876] },
    form: '单件',
    bindings: ['street/reader', 'room/reader'],
    tags: ['读书人', '居民'],
    note: '静态人物，按落脚点排序。',
  },
  ...(['cook', 'seller'] as const).map(
    (k): Entry => ({
      id: 'actor.' + k,
      name: k === 'cook' ? '掌柜' : '果贩',
      category: '人物',
      status: '正式',
      scope: '条件复用',
      form: '单件',
      source: {
        file: '/dengshi/folk.png',
        crop: k === 'cook' ? [660, 10, 460, 870] : [140, 18, 340, 865],
      },
      tags: ['居民'],
    }),
  ),
  ...(['rest', 'hold', 'sip'] as const).map((k): Entry => {
    const p = poses['hero-side-' + k]!
    return {
      id: 'actor.hero.' + k,
      name: '主角 · ' + { rest: '侧坐', hold: '持杯', sip: '饮茶' }[k],
      category: '人物',
      status: '测试',
      scope: '条件复用',
      form: '单件',
      source: { file: home + 'e1/hero-side-' + k + '.png' },
      tags: ['坐姿', '右向'],
      size: p.size,
      anchor: '臀点 ' + p.hip.join(', '),
      note: '显示坐标取自 E1 姿态配置，仅验证右向左席。',
    }
  }),
]
const facilities: Entry[] = []
function part(
  key: string,
  id: string,
  name: string,
  category: Entry['category'],
  crop: NonNullable<FrameSpec['crop']>,
) {
  facilities.push({
    id,
    name,
    category,
    status: '正式',
    scope: '条件复用',
    source: { file: yard, crop },
    form: '单件',
    bindings: ['yard/' + key],
    tags: ['后院', key],
  })
}
part('well', 'facility.well', '石砌水井', '设施', [65, 0, 406, 340])
part('bucket', 'utensil.bucket', '木水桶', '器物', [165, 359, 218, 313])
part('mill', 'facility.mill', '石磨盘', '设施', [570, 1, 400, 344])
part('lever', 'utensil.lever', '磨杆', '器物', [841, 10, 76, 120])
part('log', 'facility.chopping-block', '劈柴木桩', '设施', [1046, 52, 456, 282])
part('axe', 'utensil.axe', '斧头', '器物', [1098, 374, 362, 295])
part('hen', 'animal.hen', '母鸡', '动物', [111, 696, 332, 318])
part('white', 'animal.rabbit-white', '白兔', '动物', [578, 692, 348, 309])
part('tan', 'animal.rabbit-tan', '黄兔', '动物', [1082, 695, 355, 305])
export const entries: Entry[] = [
  furniture[0]!,
  people[0]!,
  facilities[0]!,
  ...furniture.slice(1, 4),
  ...people.slice(1, 3),
  {
    id: 'facility.animal-shed',
    name: '鸡兔饲养棚',
    category: '设施',
    status: '正式',
    scope: '场景专属',
    source: { file: '/inn/structure/lean-to.png' },
    form: '整组',
    bindings: ['yard/leanTo'],
    tags: ['鸡舍', '兔舍', '兔笼'],
    note: '共用实体棚架，鸡栏与兔栏分别驱动。前栏另裁。',
  },
  ...furniture.slice(4),
  ...facilities.slice(1),
  ...people.slice(3),
  {
    id: 'architecture.inn',
    name: '同福客栈门面',
    category: '建筑',
    status: '正式',
    scope: '场景专属',
    form: '整组',
    source: { file: '/dengshi/inn.png' },
  },
  {
    id: 'environment.hall',
    name: '客栈大堂底图',
    category: '环境',
    status: '正式',
    scope: '场景专属',
    form: '整组',
    source: { file: '/art/room.png' },
  },
  {
    id: 'environment.yard-sheet',
    name: '后院物件图集',
    category: '环境',
    status: '正式',
    scope: '场景专属',
    form: '图集原图',
    source: { file: yard },
    note: '整张图集仅用于取帧，不作为场景物件。',
  },
]
