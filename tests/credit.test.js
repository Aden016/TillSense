import assert from 'node:assert'
import { buildCreditCreateSqls, buildCreditSettleSqls, groupCreditByCustomer } from '../app/utils/credit.js'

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

// —— groupCreditByCustomer（赊账本页合并展示）——
await run('group：按客户分组，open/settled 正确归类', () => {
  const rows = [
    { id: 1, customer: '张三', amount: 10, status: 'open', created_at: 1, settled_at: null },
    { id: 2, customer: '张三', amount: 5, status: 'settled', created_at: 2, settled_at: 3 },
    { id: 3, customer: '李四', amount: 8, status: 'open', created_at: 4, settled_at: null }
  ]
  const g = groupCreditByCustomer(rows)
  assert.strictEqual(g.length, 2)
  const zs = g.find(x => x.customer === '张三')
  assert.strictEqual(zs.openTimes, 1)
  assert.strictEqual(zs.openTotal, 10)
  assert.strictEqual(zs.openRows.length, 1)
  assert.strictEqual(zs.settledRows.length, 1)
  assert.strictEqual(zs.settledRows[0].amount, 5)
})
await run('group：按未还总额降序', () => {
  const rows = [
    { id: 1, customer: '小欠', amount: 3, status: 'open', created_at: 1, settled_at: null },
    { id: 2, customer: '大欠', amount: 30, status: 'open', created_at: 2, settled_at: null }
  ]
  assert.deepStrictEqual(groupCreditByCustomer(rows).map(g => g.customer), ['大欠', '小欠'])
})
await run('group：金额分位整算无浮点误差', () => {
  const rows = [
    { id: 1, customer: '张三', amount: 10.1, status: 'open' },
    { id: 2, customer: '张三', amount: 20.2, status: 'open' }
  ]
  assert.strictEqual(groupCreditByCustomer(rows)[0].openTotal, 30.3)
})
await run('group：空输入返回空数组', () => {
  assert.deepStrictEqual(groupCreditByCustomer([]), [])
  assert.deepStrictEqual(groupCreditByCustomer(null), [])
})

console.log(`\n${passed} passed, ${failed} failed`)
process.exit(failed ? 1 : 0)
