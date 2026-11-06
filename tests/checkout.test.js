import assert from 'node:assert'
import { findShortage, buildSettleSqls } from '../app/utils/checkout.js'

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

console.log(`\n${passed} passed, ${failed} failed`)
process.exit(failed ? 1 : 0)
