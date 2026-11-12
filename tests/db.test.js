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
let pragmaCols = { products: [], orders: [], order_items: [] }  // PRAGMA 返回的列
let sqliteOpen = false // 模拟原生侧同名连接是否已打开（热同步重入场景）
let openCalls = 0      // openDatabase 调用次数
let failWith1402 = false // 模拟同名连接已开时 openDatabase 报 -1402

globalThis.plus = {
  sqlite: {
    openDatabase({ success, fail }) {
      openCalls++
      if (failWith1402) fail({ code: -1402, message: 'Same Name Already Open' })
      else { sqliteOpen = true; success() }
    },
    executeSql({ sql, success, fail }) {
      executed.push(sql)
      if (failOn && sql === failOn) fail(failError)
      else success()
    },
    selectSql({ sql, success }) {
      const m = sql.match(/^PRAGMA table_info\((\w+)\)$/)
      success(m ? (pragmaCols[m[1]] || []) : [])
    }
  }
}

const { transaction, ensureColumns, openDB } = await import('../app/utils/db.js')

// —— openDB：热同步（差量编译）重入幂等 ——
await run('openDB：首次打开成功', async () => {
  failWith1402 = false; openCalls = 0
  await openDB()
  assert.strictEqual(openCalls, 1, '应正常 openDatabase')
})

await run('openDB：同名连接已开（-1402）视为成功，不向调用方抛错', async () => {
  failWith1402 = true; openCalls = 0
  await openDB()
  assert.strictEqual(openCalls, 1, '仍应尝试 openDatabase（不做前置 isOpen 检查）')
})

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

// —— 批次 A：ensureColumns 老库无损迁移 ——
await run('ensureColumns：全缺列时按序执行 15 条 ALTER', async () => {
  executed.length = 0
  pragmaCols = { products: [], orders: [], order_items: [] }   // purchases 未定义也按缺列补
  await ensureColumns()
  const alters = executed.filter(s => s.startsWith('ALTER TABLE'))
  assert.strictEqual(alters.length, 15)
  assert.ok(alters.some(s => s.includes("ADD COLUMN unit_type TEXT DEFAULT 'fixed'")))
  assert.ok(alters.some(s => s.includes('ADD COLUMN is_quick')))
  assert.ok(alters.some(s => s.includes('ADD COLUMN discount_total')))
  assert.ok(alters.some(s => s.includes('ADD COLUMN price_orig')))
  assert.ok(alters.some(s => s.includes("ADD COLUMN status TEXT DEFAULT 'ok'")))
  assert.ok(alters.some(s => s.includes('ALTER TABLE purchases ADD COLUMN supplier TEXT')))
  assert.ok(alters.some(s => s.includes('ALTER TABLE products ADD COLUMN supplier TEXT')))
  assert.ok(alters.some(s => s.includes('ADD COLUMN category')))
  assert.ok(alters.some(s => s.includes('ADD COLUMN shelf_no')))
  assert.ok(alters.some(s => s.includes('ADD COLUMN expire_date')))
  assert.ok(alters.some(s => s.includes('ALTER TABLE products ADD COLUMN plu TEXT')), '功能 8：秤码编码列')
  // 设计稿：规格/单位/照片/临期提醒天数
  assert.ok(alters.some(s => s.includes('ADD COLUMN spec TEXT')))
  assert.ok(alters.some(s => s.includes('ADD COLUMN unit TEXT')))
  assert.ok(alters.some(s => s.includes('ADD COLUMN image TEXT')))
  assert.ok(alters.some(s => s.includes('ADD COLUMN expire_warn_days INTEGER DEFAULT 30')))
})
await run('ensureColumns：列已存在时不执行 ALTER（幂等）', async () => {
  executed.length = 0
  pragmaCols = {
    products: [{ name: 'unit_type' }, { name: 'is_quick' }, { name: 'supplier' }, { name: 'category' }, { name: 'shelf_no' }, { name: 'expire_date' }, { name: 'plu' }, { name: 'spec' }, { name: 'unit' }, { name: 'image' }, { name: 'expire_warn_days' }],
    orders: [{ name: 'discount_total' }, { name: 'status' }],
    order_items: [{ name: 'price_orig' }],
    purchases: [{ name: 'supplier' }]
  }
  await ensureColumns()
  assert.strictEqual(executed.filter(s => s.startsWith('ALTER')).length, 0)
})
await run('ensureColumns：部分缺列只补缺的', async () => {
  executed.length = 0
  pragmaCols = { products: [{ name: 'unit_type' }], orders: [], order_items: [{ name: 'price_orig' }] }
  await ensureColumns()
  const alters = executed.filter(s => s.startsWith('ALTER'))
  // products: is_quick + supplier + category + shelf_no + expire_date + plu + spec/unit/image/expire_warn_days = 10；orders: 2；purchases(缺表): supplier = 1
  assert.strictEqual(alters.length, 13)
  assert.ok(alters.every(s =>
    s.includes('is_quick') || s.includes('discount_total') || s.includes('status') || s.includes('supplier') ||
    s.includes('category') || s.includes('shelf_no') || s.includes('expire_date') || s.includes('plu') ||
    s.includes('spec') || s.includes('unit') || s.includes('image') || s.includes('expire_warn_days')
  ))
})

await run('ensureColumns：ALTER 报 duplicate column 视为成功', async () => {
  executed.length = 0
  pragmaCols = { products: [], orders: [], order_items: [] }
  failOn = "ALTER TABLE products ADD COLUMN unit_type TEXT DEFAULT 'fixed'"
  failError = new Error('duplicate column name: unit_type')
  await ensureColumns()   // 不应 reject
  failOn = null
  failError = null
  const alters = executed.filter(s => s.startsWith('ALTER TABLE'))
  assert.strictEqual(alters.length, 15, '其余 14 条照常执行')
})

// —— 批次 B：orders.status 迁移 + 新表 ——
await run('ensureColumns：orders 缺 status 列时补齐', async () => {
  executed.length = 0
  pragmaCols = {
    products: [{ name: 'unit_type' }, { name: 'is_quick' }, { name: 'supplier' }, { name: 'category' }, { name: 'shelf_no' }, { name: 'expire_date' }, { name: 'plu' }, { name: 'spec' }, { name: 'unit' }, { name: 'image' }, { name: 'expire_warn_days' }],
    orders: [{ name: 'discount_total' }],
    order_items: [{ name: 'price_orig' }],
    purchases: [{ name: 'supplier' }]
  }
  await ensureColumns()
  const alters = executed.filter(s => s.startsWith('ALTER'))
  assert.strictEqual(alters.length, 1)
  assert.match(alters[0], /ALTER TABLE orders ADD COLUMN status TEXT DEFAULT 'ok'/)
})
await run('initDB：建 op_logs/purchases/refunds 三张新表', async () => {
  executed.length = 0
  const { initDB } = await import('../app/utils/db.js')
  await initDB()
  const tables = executed.filter(s => s.startsWith('CREATE TABLE IF NOT EXISTS')).join('\n')
  assert.match(tables, /CREATE TABLE IF NOT EXISTS op_logs/, '含 op_logs')
  assert.match(tables, /CREATE TABLE IF NOT EXISTS purchases/, '含 purchases')
  assert.match(tables, /CREATE TABLE IF NOT EXISTS refunds/, '含 refunds')
  assert.match(tables, /action TEXT NOT NULL/, 'op_logs.action 非空')
  assert.match(tables, /cost REAL DEFAULT 0/, 'refunds.cost 默认 0（整单退无退款行，单商品退记成本冲毛利）')
})

// —— 批次 C：settings 键值配置表 ——
await run('initDB：建 settings 键值表', async () => {
  executed.length = 0
  const { initDB } = await import('../app/utils/db.js')
  await initDB()
  const tables = executed.filter(s => s.startsWith('CREATE TABLE IF NOT EXISTS')).join('\n')
  assert.match(tables, /CREATE TABLE IF NOT EXISTS settings/, '含 settings')
  assert.match(tables, /key TEXT PRIMARY KEY/, 'key 为主键')
})

// —— 批次 D：赊账表与商品扩展列 ——
await run('initDB：建 credit_ledger 表，预约表不再创建', async () => {
  executed.length = 0
  const { initDB } = await import('../app/utils/db.js')
  await initDB()
  const tables = executed.filter(s => s.startsWith('CREATE TABLE IF NOT EXISTS')).join('\n')
  assert.match(tables, /CREATE TABLE IF NOT EXISTS credit_ledger/, '含 credit_ledger')
  assert.doesNotMatch(tables, /CREATE TABLE IF NOT EXISTS reservations/, '预约功能已下线')
  assert.match(tables, /status TEXT DEFAULT 'open'/, 'credit_ledger 含 open 状态默认值')
})
await run('ensureColumns：products 缺 supplier/category/shelf_no/expire_date 时补齐', async () => {
  executed.length = 0
  pragmaCols = { products: [{ name: 'unit_type' }], orders: [{ name: 'discount_total' }, { name: 'status' }], order_items: [{ name: 'price_orig' }] }
  await ensureColumns()
  const alters = executed.filter(s => s.startsWith('ALTER')).join('\n')
  assert.match(alters, /ALTER TABLE products ADD COLUMN supplier TEXT/)
  assert.match(alters, /ALTER TABLE products ADD COLUMN category TEXT/)
  assert.match(alters, /ALTER TABLE products ADD COLUMN shelf_no TEXT/)
  assert.match(alters, /ALTER TABLE products ADD COLUMN expire_date TEXT/)
})

console.log(`\n${passed} passed, ${failed} failed`)
process.exit(failed ? 1 : 0)
