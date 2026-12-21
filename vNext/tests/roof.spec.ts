import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fresh, reason, enter, invite, advance, ask, share } from '../src/roof/State'
import { choices, talk, pool } from '../src/roof/Topics'
test('C08 checks at threshold, not offer', () => {
  const s = fresh()
  assert.ok(!invite(s, '我') && !enter(s))
  invite(s, '阿禾')
  s.offer = '接受'
  for (const weather of ['下雨', '下雪', '雷暴']) {
    s.weather = weather
    assert.ok(!enter(s))
  }
  s.weather = '晴'
  s.minute = 820
  assert.ok(!enter(s))
  assert.equal(s.first, null)
  s.minute = 1200
  s.bond = 0
  assert.ok(!enter(s))
  s.bond = 3
  assert.ok(enter(s))
  const first = s.first
  for (const mood of ['私谈', '独处']) {
    s.mood = mood
    assert.ok(reason(s))
  }
  s.people = []
  for (const w of ['晴', '阴', '多云']) {
    s.weather = w
    assert.ok(enter(s))
  }
  assert.equal(first, s.first)
  assert.equal(s.people.length, 0)
  s.reply = '忙碌'
  invite(s, '我')
  assert.ok(!invite(s, '我'))
  advance(s, 20)
  assert.equal(s.source, '阿禾')
  assert.equal(s.offer, '待答')
  advance(s, 121)
  assert.equal(s.offer, '过期')
})
test('topics, privacy, items and kitchen contract', () => {
  const s = fresh()
  s.bond = 3
  ask(s)
  assert.ok(!s.promise)
  invite(s, '阿禾')
  s.offer = '接受'
  enter(s)
  assert.deepEqual(choices(s), choices(s))
  const id = choices(s)[0]!.id
  assert.ok(talk(s, id))
  assert.equal(talk(s, id), '')
  s.acceptFood = false
  assert.ok(!share(s))
  assert.equal(s.cakes, 1)
  s.acceptFood = true
  assert.ok(share(s) && !share(s))
  assert.ok(choices(s).some((t) => t.id === 'cake'))
  for (let i = 1; i <= 10000 && !s.secret; i++) {
    s.seed = i / 10000
    talk(s, 'letter')
  }
  assert.deepEqual(s.secret?.knownBy, ['我', '阿禾'])
  s.people.push('青竹')
  assert.ok(!pool(s).some((t) => t.only && t.eligible))
  s.people.pop()
  for (let i = 1; i <= 10000 && !s.promise; i++) {
    s.seed = i / 10000
    talk(s, 'lesson')
  }
  s.people = []
  assert.match(ask(s), /依约/)
  assert.match(ask(s), /已经/)
  advance(s, 40)
  s.people = ['阿禾']
  assert.equal(talk(s, 'letter'), '')
  assert.equal(talk(s, 'lesson'), '')
})
