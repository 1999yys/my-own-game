// Run with node --test tests/r09-compat.mjs. No game database or file writes.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { readActor, trackCache } from '../test-scenes/r09/action-compat.mjs'

const old = { id: 'resident-1', appearance: { head: 'A', clothing: '1' }, memories: ['tea'], job: 'farmer' }
const side = [
  { version: 2, sequence: ['step', 'pass1', 'other', 'pass2'], stride: 100 },
  { version: 1, sequence: ['step', 'side', 'other', 'side'], stride: 100 },
  { version: 0, sequence: ['side'], stride: 100 },
]
const actor = readActor(old)
const long = { ...actor, id: 'resident-2', clothing: '3' }
const another = { ...actor, head: 'C' }
function fixture() {
  const kit = () => Object.fromEntries(['step','side','other','sit'].map(p => [p,{ revision: '1', neck: [184,241] }]))
  return {
    recipe: { headRatio: 0.95, revision: 1 },
    profiles: { ordinary: { side: structuredClone(side), sit: [{ version: 1, sequence: ['sit'] }] } },
    heads: { A: { revision: '1' }, C: { revision: '1' } },
    clothes: { 1: kit(), 3: kit() },
  }
}

test('旧测试档只在内存升级，保留身份与记忆，拒绝未知版本', () => {
  const restored = readActor(JSON.parse(JSON.stringify(old)))
  assert.deepEqual(readActor(restored), restored)
  assert.deepEqual(restored, { ...old, schema: 1, head: 'A', clothing: '1', profile: 'ordinary' })
  assert.equal(old.schema, undefined)
  assert.throws(() => readActor({ ...restored, schema: 2 }))
})

test('一万条相同外观记录按需共享，补齐后按衣装、动作和头部精确更新', () => {
  const db = fixture()
  let built = 0, released = 0
  const cache = trackCache(() => ++built, () => released++)
  const walk = a => cache.use(a, 'side', db)
  for (let i=0; i<10000; i++) walk({ ...actor, id: String(i) })
  assert.equal(built, 1)
  walk(long)
  walk(another)
  cache.use(actor, 'sit', db)
  db.clothes[1].pass1 = { revision: '1', neck: [184,241] }
  assert.deepEqual(walk(actor).missing[0].absent, ['pass2'])
  assert.equal(built, 4)
  db.clothes[1].pass2 = { revision: '1', neck: [184,241] }
  assert.equal(walk(readActor(old)).rule.version, 2)
  assert.equal(built, 5)
  assert.equal(walk(long).rule.version, 1)
  assert.ok(cache.use(actor, 'sit', db).hit)
  assert.equal(built, 5)
  assert.equal(walk(another).rule.version, 2)
  db.profiles.ordinary.side[0].stride = 90
  assert.equal(walk(actor).rule.stride, 90)
  assert.equal(built, 6)
  db.clothes[1].pass2.revision = '2'
  assert.equal(walk(actor).hit, false)
  assert.ok(walk(long).hit)
  db.heads.A.revision = '2'
  assert.equal(walk(actor).hit, false)
  delete db.clothes[1].pass1
  assert.equal(walk(actor).rule.version, 1)
  delete db.clothes[1].step
  assert.equal(walk(actor).rule.version, 0)
  delete db.clothes[1].side
  assert.throws(() => walk(actor), /无可用动作/)
  cache.clear()
  assert.equal(cache.size, 0)
  assert.equal(built, released)
})

test('用本机 B5-5 与 B5-7 实际分件核对新旧帧序和选择性失效', t => {
  const read = path => readFileSync(new URL('../artifacts/r09-b5-' + path, import.meta.url))
  const json = path => JSON.parse(read(path))
  const db = fixture()
  try {
    const rig = json('5/anchors.json'), patch = json('7/anchors.json')
    const part = (path, neck) => {
      const data = read(path)
      assert.equal(data.toString('ascii',1,4),'PNG')
      assert.deepEqual([data.readUInt32BE(16), data.readUInt32BE(20)], [368,640])
      return { revision: createHash('sha256').update(data).digest('hex'), neck }
    }
    for (const id of ['1','3']) for (const p of Object.keys(db.clothes[id]))
      db.clothes[id][p] = part('5/parts/'+id+'-'+p+'.png', rig.bodyNeck[id][p])
    const cache = trackCache(plan => plan.frames.map(([p]) => p))
    const walk = a => cache.use(a, 'side', db)
    assert.deepEqual(walk(actor).rule.sequence, patch.old.slice(0,4))
    walk(long)
    for (const p of ['pass1','pass2'])
      db.clothes[1][p] = part('7/1-'+p+'.png', patch.parts[p].neck)
    assert.deepEqual(walk(readActor(old)).rule.sequence, patch.new.slice(0,4))
    assert.ok(walk(long).hit)
    assert.equal(walk(long).rule.version, 1)
  } catch (e) {
    if (e.code === 'ENOENT' && !process.env.REQUIRE_B5) return t.skip('缺少本机实验包 ' + e.path)
    throw e
  }
})
