import type { Night } from './State'
type Topic = {
  id: string
  type: string
  title: string
  line: string
  weight: number
  actor?: string
  only?: boolean
  once?: boolean
  when?: (s: Night) => boolean
}
const lines = [
  ['听风', '风穿过竹梢，沙沙地响。'],
  ['看月亮', '月光沿着瓦沟流下来。'],
  ['静坐', '两人靠着屋脊，谁都没开口。'],
  ['早市', '“明早第一笼包子，得趁热吃。”'],
  ['灯笼', '“街头的灯笼，今天刚换了穗子。”'],
  ['井水', '“井里吊着半个瓜，冰凉的。”'],
  ['夜鸟', '“听，是不是檐下那窝燕子？”'],
  ['赶集', '“下回赶集，捎两把蒲扇吧。”'],
]
export const topics: Topic[] = [
  ...lines.map(([title, line], i) => ({
    id: 'small-' + i,
    type: i < 3 ? 'BASIC' : 'DAILY',
    title: title!,
    line: line!,
    weight: 1,
  })),
  {
    id: 'cook',
    type: 'PERSONAL',
    actor: '阿禾',
    title: '灶边的日子',
    line: '“我小时候，踩着板凳才够得着锅。”',
    weight: 2,
  },
  {
    id: 'last',
    type: 'MEMORY',
    title: '上回的月色',
    line: '“那天的云，比今晚厚。”',
    weight: 2,
    when: (s) => s.met && s.first?.host === s.people[0],
  },
  {
    id: 'cake',
    type: 'DAILY',
    title: '饼里的花香',
    line: '“原来是桂花蜜。”',
    weight: 4,
    when: (s) => s.shared && s.people[0] === s.sharedWith,
  },
  {
    id: 'letter',
    type: 'HIDDEN',
    actor: '阿禾',
    title: '故乡的灯',
    line: '“其实我悄悄给家里写了信。先别告诉旁人。”',
    weight: 0.35,
    only: true,
    once: true,
    when: (s) => s.bond >= 2 && s.said > 0,
  },
  {
    id: 'lesson',
    type: 'OPPORTUNITY',
    actor: '阿禾',
    title: '说起揉面',
    line: '“成，下楼去厨房找我，我教你。”',
    weight: 2,
    only: true,
    once: true,
    when: (s) => s.invited && s.bond >= 3 && s.asked > 0 && s.said > 0 && !s.promise,
  },
]
export function pool(s: Night) {
  return topics.map((t, i) => {
    const last = s.history[t.id]
    const eligible =
      !!s.people.length &&
      (!t.only || s.people.length === 1) &&
      (!t.actor || t.actor === s.people[0]) &&
      (last === undefined || (!t.once && s.minute - last >= 30)) &&
      (!t.when || t.when(s)) &&
      s.said < 6
    const weight = t.weight + (t.id === 'lesson' ? s.asked * 3 : 0)
    const roll = Math.abs(Math.sin((i + 1) * 345.61 + s.seed * 790.31))
    return { ...t, eligible, weight, score: Math.pow(roll, 1 / weight) }
  })
}
export function choices(s: Night) {
  const list = pool(s)
    .filter((t) => t.eligible)
    .sort((a, b) => b.score - a.score)
  return [
    ...new Set([...list.filter((t) => t.id === 'cake' || (t.id === 'lesson' && s.asked >= 2)), ...list]),
  ].slice(0, 4)
}
export function talk(s: Night, id: string) {
  const t = choices(s).find((t) => t.id === id)
  if (!t) return ''
  s.history[id] = s.minute
  s.said++
  if (id === 'letter') s.secret = { source: id, knownBy: ['我', ...s.people], private: true }
  if (id === 'lesson')
    s.promise = {
      id: 'practice-dough',
      from: s.people[0]!,
      to: '我',
      event: id,
      status: '待履行',
      type: '示范揉面',
      place: 'kitchen',
      done: false,
    }
  return t.line
}
