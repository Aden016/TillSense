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
    order_item_id INTEGER,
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
  // 批次 D：赊账本（功能 29）。一次结算一行，status: open|settled
  await exec(`CREATE TABLE IF NOT EXISTS credit_ledger (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    customer TEXT NOT NULL,
    amount REAL NOT NULL,
    note TEXT,
    order_id INTEGER,
    status TEXT DEFAULT 'open',
    created_at INTEGER,
    settled_at INTEGER
  )`)
  // 设计稿：挂单。cart 为购物车 JSON，取单后删除
  await exec(`CREATE TABLE IF NOT EXISTS holds (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    cart TEXT NOT NULL,
    total REAL DEFAULT 0,
    created_at INTEGER
  )`)
  // 批次 D：预约订货（功能 31）。status: open|done
  await exec(`CREATE TABLE IF NOT EXISTS reservations (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    customer TEXT,
    phone TEXT,
    product_name TEXT NOT NULL,
    qty REAL DEFAULT 1,
    note TEXT,
    status TEXT DEFAULT 'open',
    created_at INTEGER,
    done_at INTEGER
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
  // 功能 7：退款精确关联订单明细，修复同商品多次部分退货的累计校验
  { table: 'refunds', column: 'order_item_id', ddl: 'ALTER TABLE refunds ADD COLUMN order_item_id INTEGER' },
  // 批次 B：订单状态 ok|void（作废）|refunded（整单退），统计 SQL 过滤 status='ok'（功能 7）
  { table: 'orders', column: 'status', ddl: "ALTER TABLE orders ADD COLUMN status TEXT DEFAULT 'ok'" },
  // 批次 B/D：入库供应商（功能 30）
  { table: 'purchases', column: 'supplier', ddl: 'ALTER TABLE purchases ADD COLUMN supplier TEXT' },
  // 批次 D：分类货架/供应商/到期日（功能 16/30/13）
  { table: 'products', column: 'supplier', ddl: 'ALTER TABLE products ADD COLUMN supplier TEXT' },
  { table: 'products', column: 'category', ddl: 'ALTER TABLE products ADD COLUMN category TEXT' },
  { table: 'products', column: 'shelf_no', ddl: 'ALTER TABLE products ADD COLUMN shelf_no TEXT' },
  { table: 'products', column: 'expire_date', ddl: 'ALTER TABLE products ADD COLUMN expire_date TEXT' },
  // 功能 8：称重条码解析——电子秤里设置的商品编码（PLU），秤码扫入后按此关联商品
  { table: 'products', column: 'plu', ddl: 'ALTER TABLE products ADD COLUMN plu TEXT' },
  // 设计稿：商品规格（550ml）、计量单位（瓶/包/袋）、商品照片、临期提醒天数
  { table: 'products', column: 'spec', ddl: 'ALTER TABLE products ADD COLUMN spec TEXT' },
  { table: 'products', column: 'unit', ddl: 'ALTER TABLE products ADD COLUMN unit TEXT' },
  { table: 'products', column: 'image', ddl: 'ALTER TABLE products ADD COLUMN image TEXT' },
  { table: 'products', column: 'expire_warn_days', ddl: 'ALTER TABLE products ADD COLUMN expire_warn_days INTEGER DEFAULT 30' }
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
