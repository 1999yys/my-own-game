import { writeFileSync } from 'node:fs'
for (const k of ['a', 'b']) {
  const a = k === 'a',
    layers = [{ id: 1, type: 'imagelayer', name: '空房', image: 'room.png' }]
  let id = 0
  const props = (p) =>
    Object.entries(p).map(([name, value]) => ({
      name,
      value,
      type: ['owner', 'stand'].includes(name)
        ? 'object'
        : typeof value === 'number'
          ? 'float'
          : 'string',
    }))
  function group(name, offsetx = 0, offsety = 0) {
    layers.push({ id: layers.length + 1, name, type: 'objectgroup', offsetx, offsety, objects: [] })
  }
  function obj(type, x, y, width, height, p = {}, name = type) {
    layers.at(-1).objects.push({ id: ++id, type, name, x, y, width, height, properties: props(p) })
    return id
  }
  const art = (frame, x, y, w, h, depth) =>
    obj('art', x - w / 2, y - h, w, h, { frame, depth, shadow: 'none' }, frame)
  group('室内')
  obj('floor', 269, 419, 1062, 356)
  obj('floor', 684, 732, 210, 80)
  obj('spawn', 790, 792, 0, 0)
  art('rail', a ? 1172 : 386, 349, 180, 150, 100)
  art('sun-' + k, 820, 580, 520, 160, 0)
  function furniture(uid, label, x, y, w, h, sw, sh, sx, sy, frame = uid, delta = 0) {
    group(uid, x, y)
    const anchor = obj('anchor', sx, sy, 0, 0),
      owner = obj('inspect', -w / 2, delta - h, w, h, { uid, stand: anchor, detail: label }, label)
    layers.at(-1).properties = props({ owner })
    obj('solid', -sw / 2, -sh, sw, sh)
    art(uid.split('-')[0] + '-shade', 0, 44, 340, 128, 10 - y)
    art(frame, 0, delta, w, h, -sh / 2)
  }
  furniture(
    'bed',
    '床边',
    ...(a ? [389, 548] : [1192, 490]),
    246,
    164,
    232,
    73,
    a ? 9 : -2,
    a ? 51 : 52,
    'bed-' + k,
    12,
  )
  furniture('chest', '衣箱', ...(a ? [1224, 653] : [386, 460]), 145, 95, 144, 42, a ? -14 : 0, 55)
  furniture(
    'table',
    a ? '针线桌' : '茶桌',
    ...(a ? [780, 477] : [850, 661]),
    134,
    100,
    134,
    32,
    a ? 102 : 0,
    a ? 0 : 48,
  )
  art(a ? 'sew' : 'tea', 0, -70, 110, 60, -15)
  for (const [i, [x, y]] of (a
    ? [
        [756, 537],
        [1105, 665],
      ]
    : [
        [732, 666],
        [969, 666],
      ]
  ).entries())
    furniture(
      'stool-' + (i + 1),
      '矮凳',
      x,
      y,
      59,
      60,
      59,
      20,
      a && !i ? 5 : -2,
      a && !i ? 47 : 39,
      'stool',
    )
  if (a)
    for (const layer of layers.filter((l) => ['table', 'stool-1'].includes(l.name))) {
      for (const o of [...layer.objects].filter((o) =>
        ['table', 'sew', 'stool'].includes(o.name),
      )) {
        const extra = structuredClone(o)
        extra.id = ++id
        extra.properties[0].value += '-lit'
        o.properties[0].value += '-base'
        layer.objects.push(extra)
      }
    }
  writeFileSync(
    'test-scenes/r02/' + k + '.tmj',
    JSON.stringify(
      {
        type: 'map',
        orientation: 'orthogonal',
        width: 1600,
        height: 900,
        tilewidth: 1,
        tileheight: 1,
        infinite: false,
        layers,
      },
      null,
      2,
    ) + '\n',
  )
}
