import assert from 'node:assert'
import { buildOpLogSql } from '../app/utils/oplog.js'

let passed = 0, failed = 0
async function run(name, fn) {
  try { await fn(); passed++; console.log(`  ok - ${name}`) }
  catch (e) { failed++; console.error(`  FAIL - ${name}: ${e.message}`) }
}

await run('生成 INSERT，字段齐全', () => {
  const sql = buildOpLogSql('改价', '可乐', '¥3.5 → ¥3', 1700000000000)
  assert.match(sql, /INSERT INTO op_logs/)
  assert.match(sql, /action, target, detail, created_at/)
  assert.match(sql, /'改价'/)
  assert.match(sql, /'可乐'/)
  assert.match(sql, /'¥3\.5 → ¥3'/)
  assert.match(sql, /1700000000000/)
})
await run('单引号转义为 SQL 双单引号', () => {
  const sql = buildOpLogSql('退货', "O'Kola", "订单#1 退 1 件", 1)
  assert.match(sql, /'O''Kola'/, "SQLite 用 '' 转义，非反斜杠")
  assert.match(sql, /'订单#1 退 1 件'/)
})
await run('detail 为空串照常生成', () => {
  const sql = buildOpLogSql('盘点', '可乐', '', 1)
  assert.match(sql, /''/, '空串写成两个单引号')
})

console.log(`\n${passed} passed, ${failed} failed`)
process.exit(failed ? 1 : 0)
