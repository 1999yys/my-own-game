// Standalone development model. Catalog revisions change independently of saved identities.
export function readActor(record) {
  const version = record.schema ?? 0
  if (version !== 0 && version !== 1) throw Error('未知测试档版本')
  const head = version ? record.head : record.appearance?.head
  const clothing = version ? record.clothing : record.appearance?.clothing
  if (![head, clothing].every(x => typeof x === 'string' && x.length)) throw Error('缺少外观 ID')
  return { ...record, schema: 1, head, clothing: clothing === 'linen-old' ? '1' : clothing, profile: record.profile ?? 'ordinary' }
}

// A track is one action in one direction. All poses in a version must be available.
export function resolveTrack(actor, action, catalog) {
  const profile = catalog.profiles[actor.profile]
  const rules = profile?.[action]
  if (!rules) throw Error('未配置动作 ' + action)
  const head = catalog.heads[actor.head]
  const kit = catalog.clothes[actor.clothing]
  if (!head || !kit) throw Error('外观缺失，保留原 ID ' + actor.head + '/' + actor.clothing)
  const missing = []
  for (const rule of rules) {
    const poses = [...new Set([...rule.sequence, ...(rule.idle ? [rule.idle] : [])])]
    if (!poses.length) throw Error('空帧序')
    const absent = poses.filter(p => !kit[p]?.revision || !kit[p]?.neck)
    if (absent.length) {
      missing.push({ version: rule.version, absent })
      continue
    }
    // Playback speed and ordering do not change the pixels of a named frame.
    const frames = poses.sort().map(p => [p, kit[p]])
    const signature = JSON.stringify([catalog.recipe, head, frames])
    const slot = JSON.stringify([actor.head, actor.clothing, action, actor.profile])
    return { slot, signature, frames, head, rule, missing, recipe: catalog.recipe }
  }
  throw Error('无可用动作 ' + action + ' ' + JSON.stringify(missing))
}

// Refresh only on demand. The caller owns active instances and supplies the renderer.
export function trackCache(render, dispose = () => {}) {
  const slots = new Map()
  return {
    get size() { return slots.size },
    use(actor, action, catalog) {
      const plan = resolveTrack(actor, action, catalog)
      const old = slots.get(plan.slot)
      if (old?.signature === plan.signature) return { ...plan, image: old.image, hit: true }
      const image = render(plan)
      slots.set(plan.slot, { signature: plan.signature, image })
      if (old) dispose(old.image)
      return { ...plan, image, hit: false }
    },
    clear() {
      for (const entry of slots.values()) dispose(entry.image)
      slots.clear()
    },
  }
}
