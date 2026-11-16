import assert from 'node:assert'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
import {
  applyDateWheelChange,
  createDatePickerState,
  daysInMonth,
  formatDateFromWheel,
  parseDateValue
} from '../app/utils/date-picker.js'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const source = readFileSync(join(root, 'app', 'components', 'pos-picker', 'pos-picker.vue'), 'utf8')

let passed = 0, failed = 0
async function run(name, fn) {
  try { await fn(); passed++; console.log(`  ok - ${name}`) }
  catch (e) { failed++; console.error(`  FAIL - ${name}: ${e.message}`) }
}

const now = new Date(2026, 10, 16, 12, 0, 0)

await run('日期选择：打开时索引与已选年月日准确对齐', () => {
  const state = createDatePickerState('2028-02-29', now)
  assert.equal(state.yearFrom, 2016)
  assert.equal(state.yearTo, 2056)
  assert.deepEqual(state.wheelIndex, [12, 1, 28])
  assert.equal(state.yearOptions[12], '2028年')
  assert.equal(state.monthOptions[1], '2月')
  assert.equal(state.dayOptions[28], '29日')
})

await run('日期选择：切换年份后日索引收敛到当月合法天数', () => {
  const state = createDatePickerState('2028-02-29', now)
  const next = applyDateWheelChange({
    yearFrom: state.yearFrom,
    yearTo: state.yearTo,
    next: [14, 1, 30]
  })
  assert.deepEqual(next.wheelIndex, [14, 1, 27])
  assert.equal(next.dayOptions.length, 28)
  assert.equal(formatDateFromWheel(state.yearFrom, next.wheelIndex), '2030-02-28')
})

await run('日期选择：预览和确认使用同一套年月日索引', () => {
  const state = createDatePickerState('', now)
  const next = applyDateWheelChange({
    yearFrom: state.yearFrom,
    yearTo: state.yearTo,
    next: [14, 0, 14]
  })
  assert.equal(formatDateFromWheel(state.yearFrom, next.wheelIndex), '2030-01-15')
})

await run('日期选择：非法日期回退到今天，月份天数正确', () => {
  assert.equal(parseDateValue('2026-02-30'), null)
  assert.equal(daysInMonth(2026, 1), 28)
  assert.equal(daysInMonth(2028, 1), 29)
  const state = createDatePickerState('2026-02-30', now)
  assert.deepEqual(state.wheelIndex, [10, 10, 15])
})

await run('日期组件：年份和月份列表固定，只更新天数并显示选中框', () => {
  assert.match(source, /this\.yearOptions = state\.yearOptions/)
  assert.match(source, /this\.monthOptions = state\.monthOptions/)
  assert.match(source, /this\.dayOptions = state\.dayOptions/)
  assert.match(source, /indicator-style="height: 88rpx;"/)
  assert.match(source, /class="pp-wheel__selection"/)
  const change = source.slice(source.indexOf('onWheelChange(e)'), source.indexOf('/** selector 点选即确认'))
  assert.match(change, /applyDateWheelChange/)
  assert.doesNotMatch(change, /yearOptions\s*=/)
  assert.doesNotMatch(change, /monthOptions\s*=/)
})

console.log(`\ndate-picker: ${passed} passed, ${failed} failed`)
process.exit(failed ? 1 : 0)
