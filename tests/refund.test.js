import assert from 'node:assert'
import { buildVoidSqls, buildRefundOrderSqls, buildItemRefundSqls } from '../app/utils/refund.js'

let passed = 0, failed = 0
async function run(name, fn) {
  try { await fn(); passed++; console.log(`  ok - ${name}`) }
  catch (e) { failed++; console.error(`  FAIL - ${name}: ${e.message}`) }
}

const order = { id: 7, total: 10.5 }
const items = [
  { product_id: 1, name: '可乐', qty: 2, unit_type: 'fixed' },
  { product_id: 9, name: '散糖', qty: 1.5, unit_type: 'weight' }
]
const now = 1700000000000

await run('buildVoidSqls：状态置 void + 固定商品回库存 + 作废日志', () => {
  const sqls = buildVoidSqls(order, items, now)
  assert.strictEqual(sqls.length, 3, '1 状态 + 1 回库存（仅固定商品）+ 1 日志')
  assert.match(sqls[0], /UPDATE orders SET status = 'void' WHERE id = 7 AND status = 'ok'/)
  assert.match(sqls[1], /UPDATE products SET stock = stock \+ 2, updated_at = 1700000000000 WHERE id = 1/)
  assert.ok(!sqls.some(s => /UPDATE products/.test(s) && /id = 9/.test(s)), '称重商品不回库存')
  assert.match(sqls[2], /'作废'/)
  assert.match(sqls[2], /订单#7/)
})
await run('buildVoidSqls：全称重明细只 2 条（状态 + 日志）', () => {
  const sqls = buildVoidSqls(order, [items[1]], now)
  assert.strictEqual(sqls.length, 2)
  assert.ok(!sqls.some(s => /UPDATE products/.test(s)), '无回库存 SQL')
})
await run('buildRefundOrderSqls：状态置 refunded + 退货日志', () => {
  const sqls = buildRefundOrderSqls(order, items, now)
  assert.match(sqls[0], /UPDATE orders SET status = 'refunded' WHERE id = 7 AND status = 'ok'/)
  assert.match(sqls[sqls.length - 1], /'退货'/)
})
await run('buildItemRefundSqls：refunds 行 + 回库存 + 日志，金额分位整算', () => {
  const item = { product_id: 1, name: '可乐', qty: 3, price: 3.5, cost: 2, unit_type: 'fixed' }
  const sqls = buildItemRefundSqls(order, item, 1, now)
  assert.strictEqual(sqls.length, 4)
  assert.match(sqls[0], /INSERT INTO refunds/, 'refunds 行先写')
  assert.match(sqls[0], /order_id, product_id, name, qty, amount, cost, created_at/)
  assert.match(sqls[0], /7, 1, '可乐', 1, 3\.5, 2,/, 'amount=3.5×1、cost=2×1')
  assert.match(sqls[1], /stock = stock \+ 1, updated_at = 1700000000000 WHERE id = 1/)
  assert.match(sqls[2], /UPDATE orders SET status = 'refunded'/, '全部退完时结束订单')
  assert.match(sqls[3], /'退货'/)
})
await run('buildItemRefundSqls：称重商品只冲金额不回库存', () => {
  const item = { product_id: 9, name: '散糖', qty: 1.5, price: 13.6, cost: 10, unit_type: 'weight' }
  const sqls = buildItemRefundSqls(order, item, 0.5, now)
  assert.strictEqual(sqls.length, 3, 'refunds 行 + 状态更新 + 日志，无回库存')
  assert.match(sqls[0], /6\.8/, '13.6 × 0.5 = 6.8')
})
await run('buildItemRefundSqls：已退数量计入上限，不能重复超退', () => {
  const item = { product_id: 1, name: '可乐', qty: 3, refunded_qty: 2, price: 3.5, cost: 2, unit_type: 'fixed' }
  assert.throws(() => buildItemRefundSqls(order, item, 2, now), /剩余可退/)
  assert.doesNotThrow(() => buildItemRefundSqls(order, item, 1, now))
})
await run('buildRefundOrderSqls：部分退款后只回剩余库存', () => {
  const partialItems = [
    { ...items[0], qty: 3, refunded_qty: 1 }
  ]
  const sqls = buildRefundOrderSqls({ ...order, net_total: 7 }, partialItems, now)
  assert.ok(sqls.some(s => /stock = stock \+ 2/.test(s)), '只回剩余 2 件')
  assert.ok(!sqls.some(s => /stock = stock \+ 3/.test(s)), '不得重复回已退 1 件')
})
await run('buildItemRefundSqls：qty 超购买数量抛错', () => {
  const item = { product_id: 1, name: '可乐', qty: 2, price: 3.5, cost: 2, unit_type: 'fixed' }
  assert.throws(() => buildItemRefundSqls(order, item, 3, now), /不能超过/)
})
await run('buildItemRefundSqls：qty <= 0 抛错', () => {
  const item = { product_id: 1, name: '可乐', qty: 2, price: 3.5, cost: 2, unit_type: 'fixed' }
  assert.throws(() => buildItemRefundSqls(order, item, 0, now), /大于 0/)
})
await run('单引号商品名转义', () => {
  const item = { product_id: 1, name: "O'Kola", qty: 2, price: 3.5, cost: 2, unit_type: 'fixed' }
  const sqls = buildItemRefundSqls(order, item, 1, now)
  assert.match(sqls[0], /'O''Kola'/)
  assert.match(sqls[3], /'O''Kola'/)
})

console.log(`\n${passed} passed, ${failed} failed`)
process.exit(failed ? 1 : 0)
