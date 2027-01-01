export const minute = 60000,
  day = 1440 * minute
// Mechanism fixtures only. Julian 1485-01-17, not proleptic Gregorian.
const years = [
  [30, 29, 30, 29, -30, 29, 30, 29, 30, 29, 30, 29, 30],
  [29, 30, 29, 30, 29, 30, 29, 30, 29, 30, 29, 30],
]
export const months: {
  start: number
  era: number
  month: number
  leap: boolean
  length: number
}[] = []
let days = 0
years.forEach((year, i) => {
  let month = 0
  for (const size of year) {
    if (size > 0) month++
    months.push({
      start: days,
      era: 21 + i,
      month,
      leap: size < 0,
      length: Math.abs(size),
    })
    days += Math.abs(size)
  }
})
export const limit = days * day - 1
export const terms = [71, 436] // 合成节气表，独立于农历月日
export function calendar(ms: number) {
  if (!Number.isSafeInteger(ms) || ms < 0 || ms > limit)
    throw RangeError('超出合成历范围')
  const index = Math.floor(ms / day),
    m = months.find((m) => m.start + m.length > index)!
  const h = Math.floor(ms / (60 * minute)) % 24
  const time = [h, Math.floor(ms / minute) % 60, Math.floor(ms / 1000) % 60]
    .map((v) => String(v).padStart(2, '0'))
    .join(':')
  const western = index + 16
  return {
    ...m,
    index,
    date: index - m.start + 1,
    year: 1485 + Math.floor(western / 365),
    time,
    branch: '子丑寅卯辰巳午未申酉戌亥'[Math.floor((h + 1) / 2) % 12],
  }
}
