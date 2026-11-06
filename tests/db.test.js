import assert from 'node:assert'

let passed = 0, failed = 0
async function run(name, fn) {
  try { await fn(); passed++; console.log(`  ok - ${name}`) }
  catch (e) { failed++; console.error(`  FAIL - ${name}: ${e.message}`) }
}

// db.js 的 exec/openDB/select 均在函数体内运行时读全局 plus（无顶层 import），
// 故在动态 import db.js 之前注入 globalThis.plus 即可打桩。
// transaction 仅经由 exec 使用 plus.sqlite.executeSql，mock 覆盖该 API 即可。
const executed = []
let failOn = null      // 脚本化失败：执行到该 SQL 时 reject（null 表示全部成功）
let failError = null   // 注入的原始错误对象

globalThis.plus = {
  sqlite: {
    executeSql({ sql, success, fail }) {
      executed.push(sql)
      if (failOn && sql === failOn) fail(failError)
      else success()
    }
  }
}

const { transaction } = await import('../app/utils/db.js')

await run('transaction：全部成功则按序执行到 COMMIT', async () => {
  executed.length = 0
  failOn = null
  await transaction(['A', 'B'])
  assert.deepStrictEqual(executed, ['BEGIN', 'A', 'B', 'COMMIT'])
  assert.ok(!executed.includes('ROLLBACK'), '全部成功不应出现 ROLLBACK')
})

await run('transaction：中途失败回滚并抛原错误', async () => {
  executed.length = 0
  failOn = 'B'
  failError = new Error('mock fail: B')
  let err = null
  try { await transaction(['A', 'B']) } catch (e) { err = e }
  assert.ok(err, '应 reject 并抛错')
  assert.strictEqual(err, failError, '抛出的应是原始错误对象，而非 ROLLBACK 错误')
  assert.deepStrictEqual(executed, ['BEGIN', 'A', 'B', 'ROLLBACK'])
  assert.ok(!executed.includes('COMMIT'), '失败后不应 COMMIT')
})

console.log(`\n${passed} passed, ${failed} failed`)
process.exit(failed ? 1 : 0)
