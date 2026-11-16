/** 日期滚轮的纯计算逻辑：范围固定、索引收敛、确认格式统一。 */

export function parseDateValue(value) {
  const match = String(value || '').match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/)
  if (!match) return null
  const year = Number(match[1])
  const month = Number(match[2]) - 1
  const day = Number(match[3])
  const date = new Date(year, month, day)
  if (
    date.getFullYear() !== year ||
    date.getMonth() !== month ||
    date.getDate() !== day
  ) return null
  return date
}

export function daysInMonth(year, month) {
  return new Date(year, month + 1, 0).getDate()
}

function buildDays(year, month) {
  const list = []
  for (let i = 1; i <= daysInMonth(year, month); i++) list.push(`${i}日`)
  return list
}

export function createDatePickerState(value, now = new Date()) {
  const base = now instanceof Date ? now : new Date(now)
  const selected = parseDateValue(value) || base
  const year = selected.getFullYear()
  const month = selected.getMonth()
  const day = selected.getDate()
  const currentYear = base.getFullYear()
  const yearFrom = Math.min(currentYear - 10, year)
  const yearTo = Math.max(currentYear + 30, year)
  const yearOptions = []
  for (let y = yearFrom; y <= yearTo; y++) yearOptions.push(`${y}年`)
  const monthOptions = []
  for (let m = 1; m <= 12; m++) monthOptions.push(`${m}月`)
  return {
    yearFrom,
    yearTo,
    yearOptions,
    monthOptions,
    dayOptions: buildDays(year, month),
    wheelIndex: [year - yearFrom, month, day - 1]
  }
}

export function applyDateWheelChange({ yearFrom, yearTo, next }) {
  const maxYearIndex = Math.max(0, Number(yearTo) - Number(yearFrom))
  const yearIndex = Math.max(0, Math.min(maxYearIndex, Number(next && next[0]) || 0))
  const monthIndex = Math.max(0, Math.min(11, Number(next && next[1]) || 0))
  const year = Number(yearFrom) + yearIndex
  const dayOptions = buildDays(year, monthIndex)
  const dayIndex = Math.max(0, Math.min(dayOptions.length - 1, Number(next && next[2]) || 0))
  return {
    wheelIndex: [yearIndex, monthIndex, dayIndex],
    dayOptions
  }
}

export function formatDateFromWheel(yearFrom, wheelIndex) {
  const y = Number(yearFrom) + (Number(wheelIndex && wheelIndex[0]) || 0)
  const m = (Number(wheelIndex && wheelIndex[1]) || 0) + 1
  const d = (Number(wheelIndex && wheelIndex[2]) || 0) + 1
  const p = n => String(n).padStart(2, '0')
  return `${y}-${p(m)}-${p(d)}`
}
