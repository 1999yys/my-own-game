import test from 'node:test'
import assert from 'node:assert/strict'
import { Talk } from '../test-scenes/r09/f4'
import { voices, branches, companion } from '../test-scenes/r09/f4-lines'
const rabbit = (m: Talk) => m.journal('野兔')[0]!
function after(plan = true, went = true) {
  const m = new Talk()
  m.drink()
  if (plan) m.intend()
  const copy = new Talk()
  copy.load(m.save())
  copy.later(went)
  return copy
}
test('打算只在听到时入记忆，读档隔日关心，不预知结果', () => {
  for (const went of [true, false]) {
    const a = after(true, went)
    assert.equal(a.t.d.vows.length, 0)
    assert.equal(a.memory(a.s.result), undefined)
    assert.match(a.encounter(), /去成/)
    assert.equal(a.encounter(), '')
    assert.equal(a.answer(true), '嗯。')
    assert.equal(a.encounter(), '')
    assert.equal(a.memory(a.s.result), undefined)
    a.answer()
    assert.equal(a.memory(a.s.result)?.item, went ? '去了' : '没去')
    assert.equal(a.encounter(), '')
  }
  assert.equal(after(false).encounter(), '')
  for (const state of [
    { forgot: true },
    { busy: true },
    { private: false },
    { who: 'other' },
  ]) {
    const m = after()
    Object.assign(m.s, state)
    assert.equal(m.encounter(), '')
  }
  const lost = after()
  lost.forgetPlan()
  assert.equal(lost.memory(lost.s.plan), undefined)
  assert.equal(lost.encounter(), '')
  const known = after()
  known.report(known.s.result)
  assert.equal(known.encounter(), '')
  const late = after()
  late.t.advance(1440)
  assert.equal(late.encounter(), '')
})
test('四、两、两与迟到的转述，第三次不重复更正', () => {
  const a = new Talk(),
    f = rabbit(a)
  a.s.who = '08'
  a.street(f, '夸大')
  a.t.relay(f.id, a.s.who, a.t.s.guest, 6, 1)
  assert.equal(a.street(f, '分享').answer.code, 'B54')
  const raw = a.save()
  a.load(raw)
  const correction = structuredClone(a.memory(f.id)?.correction)
  assert.equal(a.street(f, '分享').answer.code, 'B57')
  assert.equal(a.memory(f.id)?.count, 2)
  assert.deepEqual(a.memory(f.id)?.correction, correction)
  assert.equal(a.memory(f.id, a.t.s.guest)?.count, 4)
  assert.match(a.encounter(), /两只/)
  assert.equal(a.encounter(), '')
  a.load(raw)
  a.t.secret(f.id, a.s.who)
  assert.equal(a.encounter(), '')
  const seen = new Talk()
  seen.s.seen = true
  assert.doesNotMatch(seen.encounter(), /南山|两只|猎到/)
  assert.equal(seen.memory(f.id), undefined)
})
test('人物配置、个人经历、兴趣、不同物品和知识上限', () => {
  const replies = voices.slice(0, 5).map((v) => {
    const a = new Talk()
    a.s.who = v.id
    return a.street(rabbit(a), '分享')
  })
  assert.equal(new Set(replies.map((r) => r.you)).size, 1)
  assert.equal(new Set(replies.map((r) => r.answer.text)).size, 5)
  const other = new Talk([{ ...companion, id: 'other' }])
  assert.equal(other.street(rabbit(other), '分享').answer.code, 'S02')
  for (const bow of [true, false]) {
    const a = new Talk()
    Object.assign(a.s, { who: '56', archery: true, bow })
    assert.equal(a.street(rabbit(a), '分享').answer.code, bow ? 'I01' : 'I02')
  }
  for (const item of ['鲫鱼', '鲤鱼']) {
    const m = new Talk()
    const f = m.journal(item)[0]!
    assert.match(m.street(f, '分享').you, /网了两条/)
    assert.equal(m.street(f, '请教').you, '')
  }
  const a = new Talk()
  a.s.who = '42'
  const line = branches['钓鱼']!
  a.s.hasPast = false
  assert.ok(a.optional(line, 1))
  a.s.hasPast = true
  a.say(line, 1)
  a.load(a.save())
  a.s.history = []
  assert.ok(a.optional(line, 1))
})
test('同义、跨人原句降频，不转移证据、不拦必要回应', () => {
  const a = new Talk(),
    f = rabbit(a)
  a.street(f, '诉苦')
  a.s.who = '56'
  assert.equal(a.memory(f.id), undefined)
  assert.equal(a.street(f, '诉苦').answer.code, 'S05')
  assert.equal(a.last, 'S06 · 同义重复')
  assert.equal(a.street(f, '分享').answer.code, 'B57')
  const b = new Talk()
  b.s.who = '42'
  b.street(b.journal('鲫鱼')[0]!, '诉苦')
  b.s.who = '31'
  b.street(b.journal('鲤鱼')[0]!, '诉苦')
  assert.match(b.last, /近期原句/)
})
test('邀饭依据与实际后果，隐情不泄露，已售可回忆', () => {
  const a = new Talk(),
    f = rabbit(a)
  const initial = a.recommend()
  a.s.refuse = true
  assert.deepEqual(a.recommend(), initial)
  a.street(f, '邀饭')
  assert.equal(a.t.d.vows.length, 0)
  a.s.refuse = false
  a.street(f, '邀饭')
  a.street(f, '邀饭')
  assert.equal(a.t.d.vows.length, 1)
  assert.equal(a.street(f, '邀饭').you, '')
  assert.ok(a.street(f, '分享').you)
  a.t.advance(2 * 1440)
  assert.equal(a.t.d.vows[0]!.result, '到场')
})
