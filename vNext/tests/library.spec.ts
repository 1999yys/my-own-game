import { test } from 'node:test'
import assert from 'node:assert/strict'
import { entries } from '../src/assets/registry'
import { teaSet } from '../src/assets/tea'
import { catalog } from '../src/scenes'
import { scan } from '../tools/library/scan'

test('library separates exact tea sources, placed instances, effects and optional declarations', () => {
  const { items, errors } = scan()
  assert.deepEqual(errors, [])
  const get = (id: string) => items.find((i) => i.id === id)!
  const tea = get(teaSet.id)
  assert.deepEqual(tea.source, { file: '/inn/furniture.png', crop: [110, 641, 560, 312] })
  assert.deepEqual(tea.pixels, [1536, 1024])
  const placed = tea.uses.filter((u) => u.kind === '景物')
  assert.deepEqual(
    placed.map((u) => u.scene),
    ['room', 'room', 'guest-a', 'guest-b'],
  )
  for (const u of placed) {
    assert.equal(catalog.get(u.scene)?.frames?.tea, teaSet.source)
    assert.ok(
      u.size &&
        u.size[0] === (u.scene === 'room' ? 194 : 197) &&
        u.size[1] !== undefined &&
        Math.abs(u.size[1] - (u.scene === 'room' ? 108 : (197 * 312) / 560)) < 1e-6,
    )
  }
  assert.ok(tea.uses.some((u) => u.kind === '可选配置'))
  assert.ok(get('utensil.tea-tray').uses.every((u) => u.scene.startsWith('r02-')))
  for (const k of ['a', 'b'])
    assert.deepEqual(
      get('furniture.stool-' + k).uses.map((u) => u.kind),
      ['动态声明', '动态声明'],
    )
  assert.deepEqual(
    get('actor.scholar').uses.map((u) => u.scene),
    ['street', 'room', 'practice-room'],
  )
  assert.deepEqual(
    get('facility.animal-shed')
      .needs.filter((n) => n.owner.startsWith('yard/'))
      .map((n) => [n.frame, n.count]),
    [
      ['hen', 3],
      ['white', 1],
      ['tan', 1],
    ],
  )
})
test('missing runtime dependency identifies facility and frame, even with a static frame still present', () => {
  for (const [key, uid] of Object.entries({
    bucket: 'well',
    axe: 'wood',
    lever: 'mill',
    hen: 'hens',
    white: 'rabbits',
    tan: 'rabbits',
  })) {
    const scenes = structuredClone(catalog)
    delete scenes.get('yard')!.effects![key]
    const message = scan(entries, scenes).errors.find(
      (s) => s.includes('yard/' + uid) && s.includes(key),
    )
    console.log(message)
    assert.ok(message)
  }
})
test('in-memory duplicate ID, missing file, bad crop, mismatched binding and optional pairing', () => {
  const copy = structuredClone(entries)
  copy.push({ ...copy[0]!, source: { file: '/missing.png' } })
  copy[1]!.source = { file: '/dengshi/folk.png', crop: [0, 0, 9999, 9999] }
  const errors = scan(copy).errors
  console.log(errors)
  for (const part of ['重复 ID', '来源缺失', '裁框越界', 'street/reader 来源与映射不符'])
    assert.ok(errors.some((e) => e.includes(part)))
  const optional = structuredClone(entries)
  optional[0]!.pairs = ['not.registered']
  assert.deepEqual(scan(optional).errors, [])
})
