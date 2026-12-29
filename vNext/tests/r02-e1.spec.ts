import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, existsSync } from 'node:fs'
import {
  actors,
  chairs,
  frames,
  layout,
  poses,
  teaFrame,
  teaEnd,
} from '../test-scenes/r02/e1/layout'
import { MapLoader } from '../src/MapLoader'
import { MovementSystem } from '../src/MovementSystem'

test('E1: common hip placement, two chairs, every actor and action', () => {
  for (const n of frames()) assert.ok(existsSync('test-scenes/r02/e1/' + n + '.png'), n)
  for (const a of actors)
    for (const dir of ['front', 'back', 'side']) {
      for (const state of a.tea && dir === 'side' ? ['-rest', '-hold', '-sip'] : ['']) {
        const pose = poses[a.id + '-' + dir + state]!
        for (const k of ['a', 'b'] as const) {
          const r = layout(736, 659, k, pose)
          assert.equal(r.ox + pose.hip[0]!, 736)
          assert.equal(r.oy + pose.hip[1]!, 659 - chairs[k].size[1]! + chairs[k].seat[1]!)
        }
      }
    }
  for (const s of ['hold', 'sip']) {
    const frame = poses['hero-side-' + s]!
    assert.deepEqual(frame.hip, poses['hero-side-rest']!.hip)
    assert.deepEqual(frame.soles, poses['hero-side-rest']!.soles)
  }
})
test('E1: stable tea sequence returns to two cups', () => {
  assert.equal(teaEnd, 3750)
  assert.deepEqual([-1, 0, 1300, 1950, 3100, 3750].map(teaFrame), [
    'rest',
    'rest',
    'hold',
    'sip',
    'hold',
    'rest',
  ])
})
test('E1: seat footpoints remain outside furniture and can reach exit', () => {
  for (const k of ['a', 'b']) {
    const area = MapLoader.parse(
      'r02-e1-' + k,
      JSON.parse(readFileSync('test-scenes/r02/e1/' + k + '.tmj', 'utf8')),
    )
    const seats = area.targets.filter((t) => t.kind === 'seat')
    assert.equal(seats.length, k === 'a' ? 2 : 1)
    for (const t of seats) {
      const move = new MovementSystem(area, t.stand)
      assert.ok(move.free(t.stand) && move.go(area.spawn))
      assert.ok(!move.free(area.life.groups.get(t.uid)!))
    }
  }
})
