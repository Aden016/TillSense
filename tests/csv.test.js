import assert from 'node:assert'
import { toCSV, parseCSV, buildProductUpsertSqls } from '../app/utils/csv.js'

let passed = 0, failed = 0
async function run(name, fn) {
  try { await fn(); passed++; console.log(`  ok - ${name}`) }
  catch (e) { failed++; console.error(`  FAIL - ${name}: ${e.message}`) }
}

// —— toCSV ——
await run('toCSV：基本两行两列，逗号分隔', () => {
  const cols = [{ key: 'name', label: '名称' }, { key: 'price', label: '售价' }]
  const csv = toCSV([{ name: '可乐', price: 3 }, { name: '雪碧', price: 2.5 }], cols)
  assert.strictEqual(csv, '名称,售价\n可乐,3\n雪碧,2.5')
})
await run('toCSV：值含逗号 → 双引号包裹', () => {
  const csv = toCSV([{ a: 'x,y' }], [{ key: 'a', label: 'A' }])
  assert.strictEqual(csv, 'A\n"x,y"')
})
await run('toCSV：值含双引号 → 内部 "" 转义并包裹', () => {
  const csv = toCSV([{ a: 'he said "hi"' }], [{ key: 'a', label: 'A' }])
  assert.strictEqual(csv, 'A\n"he said ""hi"""')
})
await run('toCSV：值含换行 → 包裹', () => {
  const csv = toCSV([{ a: 'l1\nl2' }], [{ key: 'a', label: 'A' }])
  assert.strictEqual(csv, 'A\n"l1\nl2"')
})
await run('toCSV：数字原样，null/undefined 输出空串', () => {
  const csv = toCSV([{ a: 3.5, b: null, c: undefined }], [{ key: 'a', label: 'A' }, { key: 'b', label: 'B' }, { key: 'c', label: 'C' }])
  assert.strictEqual(csv, 'A,B,C\n3.5,,')
})

// —— parseCSV ——
await run('parseCSV：基本解析还原行对象', () => {
  const rows = parseCSV('名称,售价\n可乐,3\n雪碧,2.5')
  assert.deepStrictEqual(rows, [
    { 名称: '可乐', 售价: '3' },
    { 名称: '雪碧', 售价: '2.5' }
  ])
})
await run('parseCSV：带引号字段含逗号/换行/双引号正确还原', () => {
  const rows = parseCSV('A,B\n"x,y","l1\nl2"\n"say ""hi""",ok')
  assert.deepStrictEqual(rows, [
    { A: 'x,y', B: 'l1\nl2' },
    { A: 'say "hi"', B: 'ok' }
  ])
})
await run('parseCSV：\\r\\n 行尾兼容；空行跳过', () => {
  const rows = parseCSV('A,B\r\n1,2\r\n\r\n3,4\r\n')
  assert.deepStrictEqual(rows, [{ A: '1', B: '2' }, { A: '3', B: '4' }])
})
await run('parseCSV：空文本返回空数组', () => {
  assert.deepStrictEqual(parseCSV(''), [])
  assert.deepStrictEqual(parseCSV('\r\n'), [])
})

// —— buildProductUpsertSqls ——
const NOW = 1700000000000
await run('upsert：新条码 → INSERT 全量（含库存）', () => {
  const r = buildProductUpsertSqls(
    [{ barcode: '6901', name: '可乐', price: '3', cost: '2', stock: '10' }],
    {}, NOW
  )
  assert.strictEqual(r.inserted, 1)
  assert.strictEqual(r.updated, 0)
  assert.strictEqual(r.skipped, 0)
  assert.strictEqual(r.sqls.length, 1)
  assert.match(r.sqls[0], /INSERT INTO products/)
  assert.match(r.sqls[0], /'6901'/)
  assert.match(r.sqls[0], /'可乐'/)
  assert.match(r.sqls[0], /3, 2, 10/)
})
await run('upsert：已有条码 → UPDATE 名称/价格/成本，不改库存', () => {
  const r = buildProductUpsertSqls(
    [{ barcode: '6901', name: '可乐新', price: '3.5', cost: '2.2', stock: '99' }],
    { 6901: 7 }, NOW
  )
  assert.strictEqual(r.updated, 1)
  assert.strictEqual(r.sqls.length, 1)
  assert.match(r.sqls[0], /UPDATE products SET/)
  assert.match(r.sqls[0], /name = '可乐新'/)
  assert.match(r.sqls[0], /price = 3\.5/)
  assert.match(r.sqls[0], /cost = 2\.2/)
  assert.ok(!/stock/.test(r.sqls[0]), 'UPDATE 不覆盖库存')
  assert.match(r.sqls[0], /WHERE barcode = '6901'/)
})
await run('upsert：缺 name 或 barcode 跳过并计数', () => {
  const r = buildProductUpsertSqls(
    [{ barcode: '', name: 'A', price: '1' }, { barcode: 'x', name: '', price: '1' }, { barcode: 'y', name: 'B', price: '1' }],
    {}, NOW
  )
  assert.strictEqual(r.inserted, 1)
  assert.strictEqual(r.skipped, 2)
})
await run('upsert：price/cost 非数字跳过；缺省 cost/stock 视为 0', () => {
  const bad = buildProductUpsertSqls([{ barcode: 'x', name: 'A', price: 'abc' }], {}, NOW)
  assert.strictEqual(bad.skipped, 1)
  const ok = buildProductUpsertSqls([{ barcode: 'x', name: 'A', price: '3' }], {}, NOW)
  assert.strictEqual(ok.inserted, 1)
  assert.match(ok.sqls[0], /3, 0, 0/)
})
await run('upsert：rows 空返回空', () => {
  assert.deepStrictEqual(buildProductUpsertSqls([], {}, NOW), { sqls: [], inserted: 0, updated: 0, skipped: 0 })
})
await run('upsert：名称单引号转义', () => {
  const r = buildProductUpsertSqls([{ barcode: 'x', name: "O'Kola", price: '1' }], {}, NOW)
  assert.match(r.sqls[0], /'O''Kola'/)
})

console.log(`\n${passed} passed, ${failed} failed`)
process.exit(failed ? 1 : 0)
