import assert from 'node:assert'
import { buildCreditCreateSqls, buildCreditSettleSqls } from '../app/utils/credit.js'

let passed = 0, failed = 0
async function run(name, fn) {
  try { await fn(); passed++; console.log(`  ok - ${name}`) }
  catch (e) { failed++; console.error(`  FAIL - ${name}: ${e.message}`) }
}

const NOW = 1700000000000

await run('create：INSERT credit_ledger（open 状态）+ 赊账日志', () => {
  const sqls = buildCreditCreateSqls('张三', 35.5, '微信说下次给', 12, NOW)
  assert.strictEqual(sqls.length, 2)
  assert.match(sqls[0], /INSERT INTO credit_ledger/)
  assert.match(sqls[0], /'张三'/)
  assert.match(sqls[0], /35\.5/)
  assert.match(sqls[0], /'微信说下次给'/)
  assert.match(sqls[0], /12/)
  assert.match(sqls[0], /'open'/)
  assert.match(sqls[1], /'赊账'/)
})
await run('create：无备注/无订单号也合法', () => {
  const sqls = buildCreditCreateSqls('李四', 10, '', null, NOW)
  assert.match(sqls[0], /VALUES \('李四', 10, '', NULL, 'open'/)
})
await run('create：customer 空 / amount<=0 抛错', () => {
  assert.throws(() => buildCreditCreateSqls('', 10, '', null, NOW), /客户/)
  assert.throws(() => buildCreditCreateSqls('张三', 0, '', null, NOW), /金额/)
  assert.throws(() => buildCreditCreateSqls('张三', -5, '', null, NOW), /金额/)
})
await run('settle：status 条件置 settled + 收款日志', () => {
  const sqls = buildCreditSettleSqls(3, 35.5, NOW)
  assert.strictEqual(sqls.length, 2)
  assert.match(sqls[0], new RegExp(`UPDATE credit_ledger SET status = 'settled', settled_at = ${NOW}`))
  assert.match(sqls[0], /WHERE id = 3 AND status = 'open'/)
  assert.match(sqls[1], /'收款'/)
  assert.match(sqls[1], /35\.5/)
})
await run('settle：amount<=0 抛错', () => {
  assert.throws(() => buildCreditSettleSqls(3, 0, NOW), /金额/)
})
await run('单引号转义', () => {
  const sqls = buildCreditCreateSqls("O'Kola", 1, "it's ok", null, NOW)
  assert.match(sqls[0], /'O''Kola'/)
  assert.match(sqls[0], /'it''s ok'/)
})

console.log(`\n${passed} passed, ${failed} failed`)
process.exit(failed ? 1 : 0)
