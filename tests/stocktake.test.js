import assert from 'node:assert'
import { buildStocktakeSqls, buildStockAdjustmentSqls } from '../app/utils/stocktake.js'

let passed = 0, failed = 0
async function run(name, fn) {
  try { await fn(); passed++; console.log(`  ok - ${name}`) }
  catch (e) { failed++; console.error(`  FAIL - ${name}: ${e.message}`) }
}

const now = 1700000000000
const products = [
  { id: 1, name: '可乐', stock: 10 },
  { id: 2, name: '薯片', stock: 5 },
  { id: 3, name: '未盘商品', stock: 2 }
]

await run('盘点：只更新实盘有差异的商品并写差异日志', () => {
  const r = buildStocktakeSqls(products, { 1: '8', 2: '5' }, now, '月末盘点')
  assert.strictEqual(r.changed, 1)
  assert.strictEqual(r.unchanged, 1)
  assert.strictEqual(r.sqls.length, 2)
  assert.match(r.sqls[0], /UPDATE products SET stock = 8/)
  assert.match(r.sqls[1], /'盘点'/)
  assert.match(r.sqls[1], /系统库存 10 → 实盘 8（差异 -2）/)
  assert.match(r.sqls[1], /月末盘点/)
})

await run('盘点：空输入跳过，负数计为非法', () => {
  const r = buildStocktakeSqls(products, { 1: '', 2: '-1', 3: 3 }, now)
  assert.strictEqual(r.skipped, 1)
  assert.strictEqual(r.changed, 1)
  assert.match(r.sqls[1], /差异 \+1/)
})

await run('盘点：小数库存按三位精度处理', () => {
  const r = buildStocktakeSqls(
    [{ id: 9, name: '散糖', stock: 1.5 }],
    { 9: '1.25' },
    now
  )
  assert.match(r.sqls[0], /stock = 1\.25/)
  assert.match(r.sqls[1], /差异 -0\.25/)
})

await run('库存调整：生成 UPDATE + 日志', () => {
  const sqls = buildStockAdjustmentSqls(
    { id: 1, name: '可乐' },
    10,
    7,
    now,
    { reason: '商品编辑页修改库存' }
  )
  assert.strictEqual(sqls.length, 2)
  assert.match(sqls[0], /stock = 7/)
  assert.match(sqls[1], /'库存调整'/)
  assert.match(sqls[1], /商品编辑页修改库存/)
})

await run('库存调整：数量未变不产生 SQL，非法负数抛错', () => {
  assert.deepStrictEqual(buildStockAdjustmentSqls({ id: 1, name: '可乐' }, 10, 10, now), [])
  assert.throws(() => buildStockAdjustmentSqls({ id: 1, name: '可乐' }, 10, -1, now), /非负/)
})

console.log(`\n${passed} passed, ${failed} failed`)
process.exit(failed ? 1 : 0)
