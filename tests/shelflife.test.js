import assert from 'node:assert'
import { shelfStatus, daysLeft } from '../app/utils/shelflife.js'

let passed = 0, failed = 0
async function run(name, fn) {
  try { await fn(); passed++; console.log(`  ok - ${name}`) }
  catch (e) { failed++; console.error(`  FAIL - ${name}: ${e.message}`) }
}

// today 统一用本地当天 00:00（页面传 new Date() 日期串或时间戳均可）
const TODAY = new Date(2026, 10, 6) // 2026-11-06
const d = days => {
  const t = new Date(TODAY)
  t.setDate(t.getDate() + days)
  const p = n => String(n).padStart(2, '0')
  return `${t.getFullYear()}-${p(t.getMonth() + 1)}-${p(t.getDate())}`
}

await run('expire_date 为空 → null（不跟踪）', () => {
  assert.strictEqual(shelfStatus({ expire_date: '' }, TODAY), null)
  assert.strictEqual(shelfStatus({ expire_date: null }, TODAY), null)
  assert.strictEqual(shelfStatus({}, TODAY), null)
})
await run('已过期（今天 > 到期日）→ expired', () => {
  assert.strictEqual(shelfStatus({ expire_date: d(-1) }, TODAY), 'expired')
})
await run('今天 = 到期日 → expired（当天到期即处理）', () => {
  assert.strictEqual(shelfStatus({ expire_date: d(0) }, TODAY), 'expired')
})
await run('30 天内到期 → soon（设计稿默认提前 30 天标黄）', () => {
  assert.strictEqual(shelfStatus({ expire_date: d(7) }, TODAY), 'soon')
  assert.strictEqual(shelfStatus({ expire_date: d(1) }, TODAY), 'soon')
  assert.strictEqual(shelfStatus({ expire_date: d(30) }, TODAY), 'soon')
})
await run('31 天后到期 → null', () => {
  assert.strictEqual(shelfStatus({ expire_date: d(31) }, TODAY), null)
})
await run('商品自定义提醒天数：覆盖默认 30 天', () => {
  assert.strictEqual(shelfStatus({ expire_date: d(8), expire_warn_days: 7 }, TODAY), null)
  assert.strictEqual(shelfStatus({ expire_date: d(7), expire_warn_days: 7 }, TODAY), 'soon')
  assert.strictEqual(shelfStatus({ expire_date: d(60), expire_warn_days: 90 }, TODAY), 'soon')
})
await run('daysLeft：返回剩余天数，过期/无到期日口径正确', () => {
  assert.strictEqual(daysLeft({ expire_date: d(3) }, TODAY), 3)
  assert.strictEqual(daysLeft({ expire_date: d(-2) }, TODAY), -2)
  assert.strictEqual(daysLeft({}, TODAY), null)
})
await run('today 传时间戳同样可用', () => {
  assert.strictEqual(shelfStatus({ expire_date: d(3) }, TODAY.getTime()), 'soon')
})
await run('非法日期串 → null（不误报）', () => {
  assert.strictEqual(shelfStatus({ expire_date: 'abc' }, TODAY), null)
})

console.log(`\n${passed} passed, ${failed} failed`)
process.exit(failed ? 1 : 0)
