import assert from 'node:assert'
import { findShortage, buildSettleSqls, lineCents } from '../app/utils/checkout.js'

let passed = 0, failed = 0
async function run(name, fn) {
  try { await fn(); passed++; console.log(`  ok - ${name}`) }
  catch (e) { failed++; console.error(`  FAIL - ${name}: ${e.message}`) }
}

const cart = [
  { id: 1, barcode: '6901', name: '可乐', price: 3.5, cost: 2, stock: 10, qty: 2 },
  { id: 2, barcode: '6902', name: '薯片', price: 8.99, cost: 5.5, stock: 1, qty: 3 }  // 超库存
]

await run('findShortage：qty>stock 的商品', () => {
  const s = findShortage(cart)
  assert.deepStrictEqual(s.map(i => i.id), [2])
})
await run('findShortage：全部充足则空', () => {
  assert.deepStrictEqual(findShortage([{ ...cart[0] }]), [])
})

await run('buildSettleSqls：生成订单/明细/扣库存 SQL，金额快照正确', () => {
  const now = 1700000000000
  const sqls = buildSettleSqls([{ ...cart[0] }], 'cash', now)
  assert.strictEqual(sqls.length, 3)   // 1 orders + 1 order_items + 1 扣库存
  assert.match(sqls[0], /INSERT INTO orders [\s\S]*7\.00/, 'total = 3.5*2 分位整算 = 7.00（SQL 为多行模板，[\s\S] 允许跨行匹配）')
  assert.match(sqls[0], /4\.00/, 'cost_total = 2*2')
  assert.match(sqls[0], /'cash'/)
  assert.match(sqls[0], /, 2,/, 'item_count = 2')
  assert.match(sqls[1], /order_items/, '明细含名称/价格/成本快照')
  assert.match(sqls[1], /可乐/)
  assert.match(sqls[1], /SELECT MAX\(id\) FROM orders/, 'order_id 取事务内刚插入的订单')
  assert.match(sqls[2], /UPDATE products SET stock = stock - 2/, '批量扣库存：商品 1 扣 2（实现含 updated_at 字段，断言拆两条）')
  assert.match(sqls[2], /WHERE id = 1/, '扣库存目标商品 id = 1')
})
await run('buildSettleSqls：多商品一条订单+多条明细', () => {
  const sqls = buildSettleSqls([{ ...cart[0] }, { ...cart[1], qty: 1, stock: 5 }], 'qrcode', 1700000000000)
  assert.strictEqual(sqls.length, 5)   // 1 orders + 2 order_items + 2 扣库存（每商品一条 UPDATE，事务内原子）
})
await run('buildSettleSqls：空购物车抛错', () => {
  assert.throws(() => buildSettleSqls([], 'cash', 1), /购物车为空/)
})
await run('buildSettleSqls：单引号商品名转义为 SQL 双单引号', () => {
  const sqls = buildSettleSqls([{ id: 1, name: "O'Kola", price: 3.5, cost: 2, stock: 5, qty: 1 }], 'cash', 1)
  assert.match(sqls[1], /'O''Kola'/, "SQLite 用 '' 转义，非反斜杠")
})

// —— 批次 A：称重/改价快照/整单优惠 ——
await run('findShortage：称重商品跳过库存校验', () => {
  const s = findShortage([{ id: 9, name: '散糖', price: 13.6, stock: 0, qty: 1.5, unitType: 'weight' }])
  assert.deepStrictEqual(s, [])
})
await run('lineCents：件数行与称重行分位整算', () => {
  assert.strictEqual(lineCents({ price: 3.5, qty: 2 }), 700)
  assert.strictEqual(lineCents({ price: 13.6, qty: 1.5, unitType: 'weight' }), 2040)
})
await run('buildSettleSqls：称重行金额/成本取整、qty 小数、不扣库存', () => {
  const sqls = buildSettleSqls(
    [{ id: 9, name: '散糖', price: 13.6, cost: 10, qty: 1.5, unitType: 'weight', priceOrig: 13.6 }],
    'cash', 1700000000000
  )
  assert.strictEqual(sqls.length, 2, 'orders + order_items，无扣库存 UPDATE')
  assert.match(sqls[0], /20\.40/, '13.6 元/斤 × 1.5 斤 = 20.40')
  assert.match(sqls[0], /15\.00/, '成本 10 元/斤 × 1.5 = 15.00')
  assert.match(sqls[0], /, 1\.5,/, 'item_count 允许小数斤数')
  assert.match(sqls[1], /price_orig/)
})
await run('buildSettleSqls：discountCents 扣减 total 并写入 discount_total', () => {
  const sqls = buildSettleSqls([{ ...cart[0] }], 'cash', 1700000000000, { discountCents: 30 })
  assert.match(sqls[0], /6\.70/, '700 分 − 30 分 = 6.70')
  assert.match(sqls[0], /0\.30/, 'discount_total = 0.30')
})
await run('buildSettleSqls：优惠后 ≤ 0 抛错', () => {
  assert.throws(() => buildSettleSqls([{ ...cart[0] }], 'cash', 1, { discountCents: 700 }), /大于 0/)
})
await run('buildSettleSqls：priceOrig 快照写入 price_orig', () => {
  const sqls = buildSettleSqls(
    [{ ...cart[0], price: 3, priceOrig: 3.5 }], 'cash', 1700000000000
  )
  assert.match(sqls[1], /, 3, 2, 2, 3\.5\)/, 'price=3, cost=2, qty=2, price_orig=3.5')
})

await run('buildSettleSqls：discountCents 为负抛错', () => {
  assert.throws(() => buildSettleSqls([{ ...cart[0] }], 'cash', 1, { discountCents: -10 }), /不能为负/)
})

console.log(`\n${passed} passed, ${failed} failed`)
process.exit(failed ? 1 : 0)
