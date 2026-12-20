import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
mkdirSync('artifacts/maps', { recursive: true })
const file = (id) => 'public/maps/' + id + '.tmj'
const props = (p) =>
  Object.entries(p).map(([name, value]) => ({
    name,
    value,
    type:
      name === 'stand'
        ? 'object'
        : typeof value === 'number'
          ? 'float'
          : typeof value === 'boolean'
            ? 'bool'
            : 'string',
  }))
let m, objs
function start(id, x, y, floor, image = id, w = 1672, h = 941) {
  objs = []
  m = {
    type: 'map',
    version: '1.10',
    orientation: 'orthogonal',
    renderorder: 'right-down',
    width: w,
    height: h,
    tilewidth: 1,
    tileheight: 1,
    infinite: false,
    nextobjectid: 1,
    nextlayerid: 3,
    tilesets: [],
    layers: [
      { type: 'imagelayer', name: '环境', id: 1, image: '../inn/' + image + '.png' },
      { type: 'objectgroup', id: 2, name: '活动与出入口', objects: objs },
    ],
  }
  add('spawn', '出生点', [x, y])
  add('floor', '通行', floor)
}
function edit(id) {
  m = JSON.parse(readFileSync(file(id)))
  objs = []
  m.layers = m.layers.filter((l) => l.name !== '客栈扩建')
  m.nextobjectid = Math.max(...m.layers.flatMap((l) => l.objects?.map((o) => o.id) || [])) + 1
  m.layers.push({ type: 'objectgroup', name: '客栈扩建', id: m.layers.length + 1, objects: objs })
  m.nextlayerid = m.layers.length + 1
}
function save(id) {
  writeFileSync('artifacts/maps/' + id + '.tmj', JSON.stringify(m, null, 2) + '\n')
}
function add(type, name, [x, y, width = 0, height = 0], p = {}) {
  const id = m.nextobjectid++
  objs.push({
    type,
    name,
    id,
    x,
    y,
    width,
    height,
    ...(!width ? { point: true } : {}),
    visible: true,
    rotation: 0,
    properties: props(p),
  })
  return id
}
const wall = (name, ...box) => add('solid', name, box)
const anchor = (n, pos) => add('anchor', n, pos)
const entry = (uid, ...pos) => add('entry', uid, pos, { uid })
function door(connection, name, to, box, pos, dest = 'spawn', back = pos, priv = false) {
  const uid = to + '-door'
  add('door', name, box, {
    connection,
    uid,
    to,
    entry: dest,
    stand: anchor(name, pos),
    private: priv,
    reserved: to === 'roof',
    label: to === 'roof' ? '房顶 · 暂未开放' : priv ? '敲门 · ' + name : '前往' + name,
  })
  entry(to, ...back)
}
function use(uid, name, box, pos, detail, action = '', face = 'back') {
  add('inspect', name, box, { uid, stand: anchor(name, pos), detail: detail || name, action, face })
}
function art(frame, x, y, width, ratio, footOffset = 10) {
  const h = width * ratio
  add('art', frame, [x - width / 2, y - h, width, h], { frame, footOffset, occludes: true })
}
edit('dengshi')
door('C10', '客栈侧巷', 'lane', [1000, 75, 160, 150], [1091, 189], 'street', [1091, 230])
save('dengshi')
edit('room')
for (const o of m.layers.flatMap((l) => l.objects || [])) {
  const v = (k) => o.properties?.find((p) => p.name === k)
  if (v('uid')?.value === 'yard' || v('uid')?.value === 'stairs') {
    const yard = v('uid').value === 'yard'
    v('reserved').value = false
    v('to').value = yard ? 'yard' : 'gallery'
    v('label').value = yard ? '进入后院' : '上二楼'
  }
}
door('C14', '厨房传菜口', 'kitchen', [1004, 141, 121, 193], [1012, 415], 'room', [1012, 430])
add('art', '传菜口', [1004, 141, 121, (121 * 842) / 510], { frame: 'curtain', depth: 7, shadow: 'none' })
save('room')
start('yard', 320, 760, [62, 305, 1550, 590])
wall('鸡舍及兔笼', 40, 285, 189, 367)
wall('晾晒', 1460, 370, 215, 172)
wall('南厢', 1210, 745, 460, 200)
door('C03', '大堂', 'room', [55, 781, 200, 155], [166, 802], 'yard-return', [160, 760])
entry('hall', 160, 760)
door('C04', '厨房', 'kitchen', [166, 80, 167, 236], [266, 356], 'yard')
door('C12', '男寝', 'men', [625, 102, 146, 200], [700, 352], 'spawn', [700, 371], true)
door('C13', '女寝', 'women', [1212, 719, 456, 221], [1378, 690], 'spawn', [1380, 688], true)
door('C09', '侧巷', 'lane', [1036, 70, 233, 234], [1145, 346], 'yard')
door('C11', '木梯', 'roof', [1295, 70, 75, 239], [1322, 351])
art('well', 822, 588, 163, 340 / 406)
wall('井台', 757, 525, 132, 55)
use('well', '打水', [744, 450, 158, 139], [822, 614], '井水微凉', 'water')
art('mill', 480, 564, 143, 344 / 400)
wall('磨盘', 421, 510, 122, 48)
use('mill', '推磨', [410, 436, 142, 124], [570, 531], '磨盘慢慢停下', 'grind', 'left')
for (const [i, [x, y, f]] of [
  [355, 516, 'right'],
  [389, 602, 'right'],
  [504, 635, 'back'],
  [608, 615, 'left'],
].entries()) {
  art('stool', x, y, 43, 260 / 320)
  wall('凳脚', x - 14, y - 12, 28, 10)
  use('stool-' + i, '坐下', [x - 25, y - 38, 50, 42], [x, y - 27], '', 'sit', f)
}
art('log', 1398, 434, 100, 282 / 456)
wall('木桩', 1355, 402, 86, 27)
use('wood', '劈柴', [1345, 361, 108, 77], [1396, 457], '木柴裂成两半', 'chop')
use('shed', '柴棚', [1390, 60, 280, 257], [1450, 347], '干柴垫高了半尺，免得返潮。')
use('hens', '喂鸡', [12, 285, 221, 218], [260, 468], '母鸡围到了谷槽边', 'feed')
use('rabbits', '喂兔', [10, 504, 210, 154], [260, 587], '兔子凑过来吃菜叶', 'feed')
use('dry', '晾衣架', [1460, 310, 205, 222], [1452, 575], '背阴的衣角还没干。')
use('practice', '站桩', [984, 498, 270, 172], [1110, 599], '', 'train', 'front')
use('look', '近看', [947, 520, 35, 98], [963, 590], '', 'watch', 'right')
use('quiet', '静观', [1295, 535, 75, 110], [1302, 582], '', 'watch', 'left')
use('hidden', '借衣架遮身', [1442, 535, 142, 92], [1475, 563], '', 'watch', 'left')
use('far', '远观', [887, 730, 162, 125], [966, 800], '', 'watch', 'back')
save('yard')

start('lane', 820, 603, [0, 508, 1672, 416])
door('C09', '客栈后院', 'yard', [612, 150, 460, 359], [830, 558], 'lane')
door('C10', '灯市街', 'street', [0, 515, 210, 409], [96, 702], 'lane', [170, 702])
save('lane')
start('gallery', 158, 661, [53, 459, 1578, 284])
entry('hall', 160, 670)
door('C05', '下楼回大堂', 'room', [0, 672, 231, 265], [167, 678], 'stairs-return')
for (const [i, id] of ['guest-a', 'guest-b', 'keeper'].entries()) {
  const x = [270, 717, 1170][i]
  door(
    i === 2 ? 'C07' : 'C06',
    ['东客房', '西客房', '掌柜卧室'][i],
    id,
    [x - 111, 68, 215, 389],
    [x, 508],
    'spawn',
    [x, 535],
    i === 2,
  )
}
door('C08', '临屋脊的窗', 'roof', [1450, 58, 214, 381], [1544, 508])
save('gallery')
function bedroom(id, x, origin = 'gallery', floor = 514) {
  start(id, 840, 749, [82, floor, 1500, 410 - (floor - 514)], id.startsWith('guest') ? 'guest' : id)
  door(x, origin === 'gallery' ? '回廊' : '后院', origin, [625, 838, 420, 103], [840, 850], id)
}
bedroom('men', 'C12', 'yard', 490)
wall('两床西', 0, 390, 313, 242)
wall('东床', 1360, 390, 320, 242)
wall('书案', 351, 380, 349, 197)
use('scholar', '吕秀才的床', [0, 220, 325, 404], [217, 680], '枕旁留着一卷翻到一半的书。')
use('cook', '李大嘴的床', [1350, 200, 322, 430], [1433, 682], '洗净的围裙挂在一旁。')
use('desk', '书案', [330, 200, 394, 386], [512, 624], '纸上还有半行没写完的小楷。')
use('box', '衣箱', [1150, 300, 207, 192], [1212, 540], '油灯放在箱盖的一角。')
save('men')
bedroom('keeper', 'C07', 'gallery', 492)
wall('架子床', 0, 340, 560, 213)
wall('小茶桌', 601, 390, 399, 193)
wall('妆台', 1050, 350, 190, 204)
use('bed', '掌柜的床', [35, 25, 519, 529], [389, 607], '帐幔拢在床头，被面绣着缠枝花。')
use('mirror', '梳妆台', [984, 98, 273, 426], [1138, 592], '铜镜旁有只小首饰匣。')
use('chest', '衣柜', [1266, 51, 397, 433], [1428, 555], '衣柜旁整齐叠着几匹布。')
use('ledger', '账册', [576, 120, 400, 278], [779, 628], '砚边压着摊开的账册。')
use('tea', '茶具', [615, 399, 367, 175], [964, 635], '茶盘上留了两只小杯。')
save('keeper')

bedroom('women', 'C13', 'yard', 505)
wall('西床', 0, 375, 343, 231)
wall('东床', 1380, 375, 300, 231)
wall('书凳', 893, 380, 174, 162)
use('west', '郭芙蓉的床', [0, 90, 354, 512], [222, 655], '靛蓝花被下收着一只小衣箱。')
use('east', '莫小贝的床', [1370, 90, 296, 511], [1449, 662], '粉花被叠在床上，玩具还搁在书桌边。')
use('desk', '课本', [765, 191, 571, 329], [951, 582], '练习纸铺在课本边，书包还没收好。')
use('comb', '梳洗台', [398, 113, 329, 371], [561, 564], '铜镜下面摆着一把木梳。')
save('women')

for (const [id, x, y] of [
  ['guest-a', 798, 613],
  ['guest-b', 1190, 725],
]) {
  bedroom(id, 'C06', 'gallery', 487)
  wall('床脚', 0, 361, 504, 217)
  wall('立柜', 1100, 342, 573, 190)
  use('bed', '客床', [30, 244, 475, 326], [321, 622], '床头放着一只干净的布枕。')
  use('chest', '衣柜', [1090, 90, 288, 450], [1234, 576], '柜里留着放行李的空格。')
  use('wash', '面盆', [1380, 207, 282, 325], [1498, 566], '架上搭着一条净巾。')
  art('tea', x, y, 197, 312 / 560)
  wall('茶案', x - 94, y - 68, 188, 65)
  use('table', '茶案', [x - 99, y - 110, 198, 112], [x, y + 45], '壶里温着茶。')
  save(id)
}
start('kitchen', 813, 690, [18, 409, 1632, 497])
wall('灶与橱柜', 224, 230, 1251, 213)
wall('出菜台', 0, 657, 249, 274)
door('C14', '传菜通道', 'room', [20, 71, 197, 343], [133, 455], 'kitchen')
door('C04', '后院', 'yard', [1480, 64, 192, 349], [1552, 464], 'kitchen')
for (const [id, n, x, w, d] of [
  ['water', '水缸', 222, 119, '缸边搭着一只竹勺。'],
  ['wash', '洗菜池', 341, 131, '清水沿着石槽流下。'],
  ['cut', '案板', 475, 251, '刀背沾了几粒葱花。'],
  ['fire', '灶台', 733, 328, '锅里的热气扑面而来。'],
  ['rice', '米缸与调料', 1066, 197, '米斗架在缸沿上。'],
  ['bowl', '碗柜', 1272, 198, '青花碗按大小码成一摞。'],
]) {
  use(id, n, [x, 108, w, 337], [x + w / 2, 493], d)
}
use('serve', '出菜台', [0, 613, 248, 303], [308, 700], '托盘正对着传菜通道。')
save('kitchen')
