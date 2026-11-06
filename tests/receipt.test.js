import assert from 'node:assert'
import { buildReceiptData, PAY_TYPE_NAMES, formatTs } from '../app/utils/receipt.js'

let passed = 0, failed = 0
async function run(name, fn) {
  try { await fn(); passed++; console.log(`  ok - ${name}`) }
  catch (e) { failed++; console.error(`  FAIL - ${name}: ${e.message}`) }
}

// 1700000000000 = 2023-11-14T22:13:20Z = 北京时间 2023-11-15 06:13
await run('formatTs：北京时间格式化 + 补零', () => {
  assert.strictEqual(formatTs(1700000000000), '2023-11-15 06:13')
})
await run('PAY_TYPE_NAMES：四种支付中文映射', () => {
  assert.strictEqual(PAY_TYPE_NAMES.cash, '现金')
  assert.strictEqual(PAY_TYPE_NAMES.wechat, '微信')
  assert.strictEqual(PAY_TYPE_NAMES.alipay, '支付宝')
  assert.strictEqual(PAY_TYPE_NAMES.credit, '赊账')
})
await run('buildReceiptData：折扣单含优惠行/称重行斤数/金额分位整算', () => {
  const d = buildReceiptData(
    { id: 7, total: 19.9, discount_total: 0.3, pay_type: 'wechat', created_at: 1700000000000 },
    [
      { name: '可乐', price: 3, qty: 2, unitType: 'fixed', priceOrig: 3 },
      { name: '散糖', price: 13.6, qty: 1.5, unitType: 'weight', priceOrig: 13.6 }
    ]
  )
  assert.strictEqual(d.title, 'TillSense 收银小票')
  assert.strictEqual(d.orderNo, '单号 7')
  assert.match(d.time, /2023-11-15 06:13/)
  assert.strictEqual(d.lines[0].qty, '×2')
  assert.strictEqual(d.lines[0].amount, '¥6.00')
  assert.strictEqual(d.lines[0].changed, false)
  assert.strictEqual(d.lines[1].qty, '×1.5 斤')
  assert.strictEqual(d.lines[1].amount, '¥20.40', '13.6 元/斤 × 1.5 斤分位整算')
  assert.strictEqual(d.discount, '已优惠 ¥0.30')
  assert.strictEqual(d.total, '¥19.90')
  assert.strictEqual(d.pay, '微信')
})
await run('buildReceiptData：无折扣不含优惠行；改价行带标记；未知支付回退原值', () => {
  const d = buildReceiptData(
    { id: 8, total: 2.5, discount_total: 0, pay_type: 'credit', created_at: 1700000000000 },
    [{ name: '可乐', price: 2.5, qty: 1, unitType: 'fixed', priceOrig: 3.5 }]
  )
  assert.strictEqual('discount' in d, false)
  assert.strictEqual(d.lines[0].changed, true, 'price 2.5 ≠ priceOrig 3.5')
  assert.strictEqual(d.pay, '赊账')
})

console.log(`\n${passed} passed, ${failed} failed`)
process.exit(failed ? 1 : 0)
