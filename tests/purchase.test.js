import assert from 'node:assert'
import { buildPurchaseSqls } from '../app/utils/purchase.js'

let passed = 0, failed = 0
async function run(name, fn) {
  try { await fn(); passed++; console.log(`  ok - ${name}`) }
  catch (e) { failed++; console.error(`  FAIL - ${name}: ${e.message}`) }
}

const product = { id: 7, name: '可乐', cost: 2.2, stock: 5 }
const NOW = 1700000000000

await run('生成 3 条 SQL：purchases + 加库存换进价 + 日志', () => {
  const sqls = buildPurchaseSqls(product, { qty: 10, cost: 2.5 }, NOW)
  assert.strictEqual(sqls.length, 3)
  assert.match(sqls[0], /INSERT INTO purchases/)
  assert.match(sqls[0], /product_id, qty, cost, supplier, created_at/)
  assert.match(sqls[0], new RegExp(`VALUES \\(7, 10, 2\\.5, NULL, ${NOW}\\)`))
  assert.match(sqls[1], /UPDATE products SET stock = stock \+ 10/)
  assert.match(sqls[1], /cost = 2\.5/)
  assert.match(sqls[1], /WHERE id = 7/)
  assert.match(sqls[2], /'入库'/)
  assert.match(sqls[2], /'可乐'/)
})
await run('qty <= 0 抛错', () => {
  assert.throws(() => buildPurchaseSqls(product, { qty: 0, cost: 2.5 }, NOW), /入库数量/)
  assert.throws(() => buildPurchaseSqls(product, { qty: -1, cost: 2.5 }, NOW), /入库数量/)
})
await run('cost < 0 抛错', () => {
  assert.throws(() => buildPurchaseSqls(product, { qty: 1, cost: -0.1 }, NOW), /进价/)
})
await run('称重商品 qty 可小数（1.5 斤）', () => {
  const w = { id: 8, name: '苹果', cost: 3, stock: 0 }
  const sqls = buildPurchaseSqls(w, { qty: 1.5, cost: 3.2 }, NOW)
  assert.match(sqls[1], /stock = stock \+ 1\.5/)
})
await run('单引号转义', () => {
  const p = { id: 9, name: "O'Kola" }
  const sqls = buildPurchaseSqls(p, { qty: 1, cost: 1 }, NOW)
  assert.match(sqls[2], /'O''Kola'/)
})
await run('cost 为 0 允许（赠品入库）', () => {
  const sqls = buildPurchaseSqls(product, { qty: 1, cost: 0 }, NOW)
  assert.match(sqls[0], /VALUES \(7, 1, 0, /)
})
await run('supplier 选填：写入 purchases.supplier（批次 D 功能 30）', () => {
  const sqls = buildPurchaseSqls(product, { qty: 10, cost: 2.5, supplier: '华强批发' }, NOW)
  assert.match(sqls[0], /supplier,/)
  assert.match(sqls[0], /'华强批发'/)
})
await run('supplier 缺省写 NULL', () => {
  const sqls = buildPurchaseSqls(product, { qty: 10, cost: 2.5 }, NOW)
  assert.match(sqls[0], /, NULL, \d+\)/)
})

console.log(`\n${passed} passed, ${failed} failed`)
process.exit(failed ? 1 : 0)
