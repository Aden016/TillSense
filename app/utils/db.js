/**
 * SQLite（plus.sqlite）封装 + 建表
 * 仅 App 端可用（#ifdef APP-PLUS 场景）
 */
const DB_NAME = 'tillsense'

export function openDB() {
  return new Promise((resolve, reject) => {
    plus.sqlite.openDatabase({
      name: DB_NAME,
      path: `_doc/${DB_NAME}.db`,
      success: resolve,
      fail: reject
    })
  })
}

/** 执行写语句（INSERT/UPDATE/DELETE/CREATE） */
export function exec(sql) {
  return new Promise((resolve, reject) => {
    plus.sqlite.executeSql({ name: DB_NAME, sql, success: resolve, fail: reject })
  })
}

/** 查询，返回行数组 */
export function select(sql) {
  return new Promise((resolve, reject) => {
    plus.sqlite.selectSql({ name: DB_NAME, sql, success: resolve, fail: reject })
  })
}

/** 字符串转义，拼 SQL 用（selectSql 不支持参数绑定） */
export function esc(v) {
  if (typeof v === 'string') return `'${v.replace(/'/g, "''")}'`
  return v
}

/** 建表（幂等），启动时调用 */
export async function initDB() {
  await openDB()
  await exec(`CREATE TABLE IF NOT EXISTS products (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    barcode TEXT UNIQUE NOT NULL,
    name TEXT NOT NULL,
    price REAL NOT NULL,
    cost REAL DEFAULT 0,
    stock INTEGER DEFAULT 0,
    low_stock_threshold INTEGER DEFAULT 5,
    is_active INTEGER DEFAULT 1,
    created_at INTEGER,
    updated_at INTEGER
  )`)
  await exec(`CREATE TABLE IF NOT EXISTS orders (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    total REAL NOT NULL,
    cost_total REAL NOT NULL,
    pay_type TEXT,
    item_count INTEGER,
    created_at INTEGER
  )`)
  await exec(`CREATE TABLE IF NOT EXISTS order_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_id INTEGER NOT NULL,
    product_id INTEGER NOT NULL,
    name TEXT NOT NULL,
    price REAL NOT NULL,
    cost REAL NOT NULL,
    qty INTEGER NOT NULL
  )`)
  // 批次 B：敏感操作日志（功能 25）
  await exec(`CREATE TABLE IF NOT EXISTS op_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    action TEXT NOT NULL,
    target TEXT,
    detail TEXT,
    created_at INTEGER
  )`)
  // 批次 B：采购入库（功能 11）
  await exec(`CREATE TABLE IF NOT EXISTS purchases (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    product_id INTEGER NOT NULL,
    qty REAL NOT NULL,
    cost REAL NOT NULL,
    created_at INTEGER
  )`)
  // 批次 B：单商品退货（功能 7）。整单退/作废走 orders.status，不写本表
  await exec(`CREATE TABLE IF NOT EXISTS refunds (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_id INTEGER NOT NULL,
    product_id INTEGER,
    name TEXT NOT NULL,
    qty REAL NOT NULL,
    amount REAL NOT NULL,
    cost REAL DEFAULT 0,
    created_at INTEGER
  )`)
  // 批次 C：键值配置（daily_target 日目标 / fixed_cost 每日固定开支），value 为字符串化的数字
  await exec(`CREATE TABLE IF NOT EXISTS settings (
    key TEXT PRIMARY KEY,
    value TEXT
  )`)
  await ensureColumns()
}

/**
 * 老库无损升级：检查缺列并补齐（批次 A 新增字段），initDB 末尾调用
 */
const MIGRATIONS = [
  { table: 'products', column: 'unit_type', ddl: "ALTER TABLE products ADD COLUMN unit_type TEXT DEFAULT 'fixed'" },
  { table: 'products', column: 'is_quick', ddl: 'ALTER TABLE products ADD COLUMN is_quick INTEGER DEFAULT 0' },
  { table: 'orders', column: 'discount_total', ddl: 'ALTER TABLE orders ADD COLUMN discount_total REAL DEFAULT 0' },
  { table: 'order_items', column: 'price_orig', ddl: 'ALTER TABLE order_items ADD COLUMN price_orig REAL DEFAULT 0' },
  // 批次 B：订单状态 ok|void（作废）|refunded（整单退），统计 SQL 过滤 status='ok'（功能 7）
  { table: 'orders', column: 'status', ddl: "ALTER TABLE orders ADD COLUMN status TEXT DEFAULT 'ok'" }
]

export async function ensureColumns() {
  for (const m of MIGRATIONS) {
    const cols = await select(`PRAGMA table_info(${m.table})`)
    if (!cols.some(c => c.name === m.column)) {
      try {
        await exec(m.ddl)
      } catch (e) {
        // 并发/重入时另一路径已加列：列已存在即达成目标，其余错误照常抛出
        if (!String(e && (e.message || e)).includes('duplicate column')) throw e
      }
    }
  }
}

/**
 * 事务：逐条执行 sqls，任一失败整体回滚并抛错
 * 调用方须保证不在其他事务内嵌套调用
 */
export async function transaction(sqls) {
  await exec('BEGIN')
  try {
    for (const sql of sqls) await exec(sql)
    await exec('COMMIT')
  } catch (e) {
    try { await exec('ROLLBACK') }
    catch (re) { console.error('[TillSense] ROLLBACK 失败', re, '（原错误：', e, '）') }
    throw e
  }
}
