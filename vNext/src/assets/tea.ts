// Only this small, production-safe entry is used by the scene catalog.
export const teaSet = {
  id: 'furniture.tea-set',
  name: '木制茶案',
  category: '家具',
  status: '正式',
  scope: '公共',
  source: { file: '/inn/furniture.png', crop: [110, 641, 560, 312] },
  form: '整组',
  tags: ['桌子', '茶桌', '桌凳'],
  note: '桌凳与桌面陈设已合并，不能单独抽凳或取杯。',
} as const
