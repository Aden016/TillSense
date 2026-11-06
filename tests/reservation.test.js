import assert from 'node:assert'
import { buildReservationCreateSqls, buildReservationDoneSqls } from '../app/utils/reservation.js'

let passed = 0, failed = 0
async function run(name, fn) {
  try { await fn(); passed++; console.log(`  ok - ${name}`) }
  catch (e) { failed++; console.error(`  FAIL - ${name}: ${e.message}`) }
}

const NOW = 1700000000000

await run('create：INSERT reservations（open）+ 预约日志', () => {
  const sqls = buildReservationCreateSqls({ customer: '王姐', phone: '13800000000', productName: '红牛', qty: 2, note: '周五来拿' }, NOW)
  assert.strictEqual(sqls.length, 2)
  assert.match(sqls[0], /INSERT INTO reservations/)
  assert.match(sqls[0], /'王姐'/)
  assert.match(sqls[0], /'13800000000'/)
  assert.match(sqls[0], /'红牛'/)
  assert.match(sqls[0], /'open'/)
  assert.match(sqls[1], /'预约'/)
})
await run('create：customer/phone 可空，qty 缺省 1', () => {
  const sqls = buildReservationCreateSqls({ productName: '盐' }, NOW)
  assert.match(sqls[0], /VALUES \(NULL, NULL, '盐', 1, '', 'open'/)
})
await run('create：productName 空抛错', () => {
  assert.throws(() => buildReservationCreateSqls({ customer: 'A' }, NOW), /商品/)
})
await run('done：status 条件置 done + done_at', () => {
  const sqls = buildReservationDoneSqls(5, NOW)
  assert.strictEqual(sqls.length, 1)
  assert.match(sqls[0], new RegExp(`UPDATE reservations SET status = 'done', done_at = ${NOW}`))
  assert.match(sqls[0], /WHERE id = 5 AND status = 'open'/)
})
await run('单引号转义', () => {
  const sqls = buildReservationCreateSqls({ customer: "O'Kola", productName: "5'英寸盆", note: "it's" }, NOW)
  assert.match(sqls[0], /'O''Kola'/)
  assert.match(sqls[0], /'5''英寸盆'/)
  assert.match(sqls[0], /'it''s'/)
})

console.log(`\n${passed} passed, ${failed} failed`)
process.exit(failed ? 1 : 0)
