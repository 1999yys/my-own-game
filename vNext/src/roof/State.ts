export const guests = ['阿禾', '青竹', '阿棠']
export const fresh = () => ({
  minute: 1200,
  weather: '晴',
  first: null as null | { host: string; time: number; date: string },
  people: [] as string[],
  mood: '欢迎',
  bond: 2,
  reply: '接受',
  offer: '无',
  source: '',
  expires: 0,
  contact: false,
  arrival: false,
  met: false,
  shared: false,
  acceptFood: true,
  cakes: 1,
  sharedWith: '',
  asked: 0,
  askedAt: -1,
  invited: false,
  said: 0,
  history: {} as Record<string, number>,
  seed: Math.random(),
  secret: null as null | { source: string; knownBy: string[]; private: boolean },
  promise: null as null | {
    id: string
    from: string
    to: string
    type: string
    event: string
    status: string
    place: string
    done: boolean
  },
})
export type Night = ReturnType<typeof fresh>
export function conditions(s: Night) {
  if (s.minute < 1140 || s.minute >= 1740) return '天亮了，等入夜再来吧。'
  if (!['晴', '多云', '阴'].includes(s.weather)) return '外头' + s.weather + '，瓦滑，先回廊下避一避。'
  return ''
}
export function advance(s: Night, n: number) {
  s.minute += n
  if (['推迟', '忙碌'].includes(s.offer) && s.minute >= s.expires) invite(s, '阿禾')
  else if (['待答', '接受'].includes(s.offer) && s.minute >= s.expires) s.offer = '过期'
}
export function invite(s: Night, source: string) {
  if (source === '我' && (!s.first || ['待答', '接受', '忙碌', '推迟', '拒绝'].includes(s.offer)))
    return false
  s.source = source
  s.offer = source === '我' ? s.reply : '待答'
  s.expires = s.minute + (['忙碌', '推迟'].includes(s.offer) ? 20 : 120)
  return true
}
export function reason(s: Night) {
  const weather = conditions(s)
  if (weather) return weather
  const invited = s.offer === '接受' && s.minute < s.expires
  if (!s.first && (!invited || s.source !== '阿禾')) return '木门落了锁，得有人领你上去。'
  if (s.people.length || invited) {
    if (s.mood === '私谈') return '里面正谈私事，改日再来吧。'
    if (s.mood === '独处' || s.bond < 1) return '今晚想一个人坐坐，明晚再来好吗？'
  }
  return ''
}
export function enter(s: Night) {
  if (reason(s)) return false
  if (s.offer === '接受' && s.minute < s.expires) {
    s.first ??= { host: s.source, time: s.minute, date: new Date().toISOString() }
    s.people = [...new Set(['阿禾', ...s.people])]
    s.invited = true
    s.offer = '赴约'
  }
  return true
}
export function share(s: Night) {
  if (!s.cakes || !s.people.length || !s.acceptFood || s.shared) return false
  s.cakes--
  s.shared = true
  s.sharedWith = s.people[0]!
  return true
}
export function ask(s: Night) {
  if (s.people.includes('阿禾')) return '阿禾还在房顶。'
  if (!s.promise) {
    if (s.askedAt !== s.minute) {
      s.asked = Math.min(3, s.asked + 1)
      s.askedAt = s.minute
    }
    return '阿禾放下锅铲：“想学揉面？改天得空，先聊聊吧。”'
  }
  if (s.promise.done) return '揉面的要领已经讲过了。'
  s.promise.done = true
  s.promise.status = '已履行'
  return '阿禾依约示范了一遍揉面的手势。'
}
const key = 'qixia:inn08:rehearsal:1'
function restore() {
  try {
    return { ...fresh(), ...JSON.parse(localStorage.getItem(key) || '{}') } as Night
  } catch {
    return fresh()
  }
}
export const session = {
  state: restore(),
  sandbox: false,
  save() {
    if (!this.sandbox)
      try {
        localStorage.setItem(key, JSON.stringify(this.state))
      } catch {
        /* storage disabled */
      }
  },
  isolate() {
    if (!this.sandbox) this.state = structuredClone(this.state)
    this.sandbox = true
  },
  restore() {
    this.sandbox = false
    this.state = restore()
  },
}
