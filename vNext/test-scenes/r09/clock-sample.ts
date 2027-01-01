import { day, minute, months, terms, limit } from './calendar'
import { WorldClock, type Occurrence, type State } from './world-clock'
export const festival = months.find((m) => m.month === 5 && !m.leap)!.start + 4
export const start = (festival - 2) * day + 540 * minute
export function sample(state?: State, fireAt = 75) {
  const events: Occurrence[] = []
  function add(
    id: string,
    at: number,
    place: string,
    label: string,
    priority = 0,
  ) {
    events.push({ id, at, place, label, priority })
  }
  for (const m of months) {
    add(
      'month/' + m.start,
      m.start * day,
      '历书',
      m.month === 1 ? '新岁' : '换月',
    )
    if (m.month === 5 && !m.leap) {
      const d = m.start + 4
      add('sale/' + d, (d - 1) * day, '石街', '售粽')
      add('festival/' + d, d * day, '石街', '端午挂艾')
      add('clear/' + d, (d + 1) * day, '石街', '撤摊')
    }
  }
  for (const d of terms) add('term/' + d, d * day, '历书', '清明')
  for (let d = 0; d * day < limit; d++)
    add('bell/' + d, d * day + 360 * minute, '镇口', '晨钟')
  add('notice', start + 20 * minute, '京城', '颁告示（模拟）')
  add('visitor', start + 45 * minute, '北宅', '访客留信')
  add('news', start + 75 * minute, '七侠镇', '京城消息送达')
  add('fire', start + fireAt * minute, '附近', '失火', 10)
  const clock = new WorldClock(
    events,
    limit,
    (e, s) => {
      if (e.id === 'fire') {
        if (s.flags.fire === 'on') s.blocked = true
        else s.log.pop()
      } else s.flags[e.place] = e.label
    },
    state,
  )
  if (!state) {
    clock.advance(start)
    clock.s.log = []
  }
  return clock
}
export function until(now: number, minutes: number) {
  return (minutes * minute - (now % day) + day) % day || day
}
