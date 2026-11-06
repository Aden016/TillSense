# 批次 B：数据运营闭环 实现计划（功能 25 / 7 / 11 / 15+26）

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 补齐本地数据运营闭环：敏感操作留痕（25）、退货/作废与报表冲减（7）、采购入库（11）、CSV 导入导出（15/26）。

**Architecture:** 沿用批次 A 模式——SQL 生成放 `app/utils/*.js` 纯函数（Node 直测），页面只做查询/组装/调 `transaction()`。退货冲减两条路：整单退/作废走 `orders.status`（统计 SQL 过滤），单商品退走 `refunds` 表（`summarize` 扣减）。改价日志随结算事务一起提交。

**Tech Stack:** uni-app (Vue2 选项式) + plus.sqlite + Node 原生测试（无框架）。

---

## 文件结构总览

- Create: `app/utils/oplog.js` — 操作日志 SQL 纯函数
- Create: `app/utils/refund.js` — 作废/退货 SQL 纯函数
- Create: `app/utils/purchase.js` — 采购入库 SQL 纯函数
- Create: `app/utils/csv.js` — toCSV / parseCSV / 导入 upsert SQL 纯函数
- Modify: `app/utils/db.js` — orders.status 迁移列 + op_logs/purchases/refunds 建表
- Modify: `app/utils/stats.js` — summarize 支持 refunds 扣减
- Create: `app/pages/orders/orders.vue` — 订单记录 + 退货/作废
- Create: `app/pages/data/data.vue` — 导入导出
- Modify: `app/pages/stats/stats.vue` — 入口链接到订单记录
- Modify: `app/pages/products/products.vue` — 入库入口 + 数据导入导出入口
- Modify: `app/pages/cashier/cashier.vue` — 结算事务附带改价日志
- Modify: `app/pages.json` — 注册两个新页面
- Test: `tests/oplog.test.js`、`tests/refund.test.js`、`tests/purchase.test.js`、`tests/csv.test.js`（新建），`tests/db.test.js`、`tests/stats.test.js`（扩充）

**购物车/明细行契约（沿用批次 A）：** 结算行 `{ id, barcode, name, price, cost, stock, qty, unitType, priceOrig }`；order_items 行含 `price_orig`。称重商品（unitType==='weight'）不参与库存增减。

---

### Task 1: op_logs 表 + 操作日志纯函数（功能 25）

**Files:**
- Modify: `app/utils/db.js`
- Create: `app/utils/oplog.js`
- Test: `tests/db.test.js`（扩充）、`tests/oplog.test.js`（新建）

- [ ] **Step 1: 写失败测试（db.test.js 追加）**

```js
// —— 批次 B：新表与 orders.status 迁移 ——
await run('ensureColumns：orders 缺 status 列时补齐', async () => {
  executed.length = 0
  pragmaCols = { products: [{ name: 'unit_type' }, { name: 'is_quick' }], orders: [{ name: 'discount_total' }], order_items: [{ name: 'price_orig' }] }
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
  assert.match(tables, /op_logs/, '含 op_logs')
  assert.match(tables, /purchases/, '含 purchases')
  assert.match(tables, /refunds/, '含 refunds')
  assert.match(tables, /action TEXT NOT NULL/, 'op_logs.action 非空')
})
```

注意：initDB 会 openDB（走 mock 的 executeSql，success 直接回调），mock 已覆盖。

- [ ] **Step 2: 跑测试确认失败**

Run: `node tests/db.test.js`
Expected: FAIL（无 status 迁移、无新表）

- [ ] **Step 3: 实现 db.js**

MIGRATIONS 追加：

```js
{ table: 'orders', column: 'status', ddl: "ALTER TABLE orders ADD COLUMN status TEXT DEFAULT 'ok'" }
```

initDB 中 order_items 建表后追加：

```js
await exec(`CREATE TABLE IF NOT EXISTS op_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    action TEXT NOT NULL,
    target TEXT,
    detail TEXT,
    created_at INTEGER
  )`)
await exec(`CREATE TABLE IF NOT EXISTS purchases (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    product_id INTEGER NOT NULL,
    qty REAL NOT NULL,
    cost REAL NOT NULL,
    created_at INTEGER
  )`)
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
```

（purchases/refunds 表在本 Task 一并建好，供 Task 3/4 使用。）

- [ ] **Step 4: 写失败测试 oplog.test.js**

```js
import assert from 'node:assert'
import { buildOpLogSql } from '../app/utils/oplog.js'

let passed = 0, failed = 0
await run('生成 INSERT，字段齐全', ...)
assert.match(sql, /INSERT INTO op_logs/)
assert.match(sql, /'改价'/)
assert.match(sql, /'可乐'/)
assert.match(sql, /3\.5 → 3 元改价明细/); // detail 透传
assert.match(sql, /1700000000000/)
await run('单引号转义', detail "O'Kola" → `'O''Kola'`)
```

- [ ] **Step 5: 跑失败 → Step 6: 实现 oplog.js**

```js
/** 敏感操作日志 SQL（功能 25）。契约：esc 必须与 db.js 的 esc 一致，修改任一处须同步另一处 */
function esc(v) {
  if (typeof v === 'string') return `'${v.replace(/'/g, "''")}'`
  return v
}

/**
 * @param {string} action 改价|入库|退货|作废|导入|盘点
 * @param {string} target 商品名/订单号
 * @param {string} detail 人读明细
 * @param {number} now 时间戳
 */
export function buildOpLogSql(action, target, detail, now) {
  return `INSERT INTO op_logs (action, target, detail, created_at)
     VALUES (${esc(action)}, ${esc(target)}, ${esc(detail)}, ${now})`
}
```

- [ ] **Step 7: 跑全部测试通过 → Step 8: Commit**

`git commit -m "feat(oplog): 操作日志表与 SQL 纯函数（TDD）"`

---

### Task 2: 结算附带改价日志（功能 25 收口功能 4 的尾巴）

**Files:**
- Modify: `app/pages/cashier/cashier.vue` confirmSettle

- [ ] **Step 1: confirmSettle 中 buildSettleSqls 之后追加改价日志**

```js
const sqls = buildSettleSqls(this.cart, this.payType, now, { discountCents: this.discountCents })
// 改价行留痕（功能 25）：price 与 priceOrig 不一致即视为本单改价
for (const i of snapshot) {
  if (i.price !== i.priceOrig) {
    sqls.push(buildOpLogSql('改价', i.name, `¥${i.priceOrig} → ¥${i.price}`, now))
  }
}
```

（import buildOpLogSql。）页面逻辑无 Node 测试（与批次 A 同口径：纯逻辑下沉 utils，页面靠真机验收清单覆盖）。在 docs/offline-packaging.md 批次 B 验收清单补"改价结算后 op_logs 有记录"。

- [ ] **Step 2: 全测试回归 → Commit**

`git commit -m "feat(cashier): 结算事务附带改价操作日志"`

---

### Task 3: 退货/作废纯函数 + summarize 扣减（功能 7）

**Files:**
- Create: `app/utils/refund.js`
- Modify: `app/utils/stats.js`
- Test: `tests/refund.test.js`（新建）、`tests/stats.test.js`（扩充）

- [ ] **Step 1: 写失败测试 refund.test.js**

用例：
1. `buildVoidSqls(order, items, now)`（作废）：生成 3 条 SQL——status 置 void、固定商品回库存、op_log('作废')；称重商品不回库存；空 items 只 2 条。
2. `buildRefundOrderSqls(order, items, now)`（整单退）：status 置 refunded、回库存、op_log('退货')。
3. `buildItemRefundSqls(order, item, qty, now)`（单商品退）：INSERT refunds（amount=price*qty、cost=cost*qty）+ 固定商品回库存 + op_log('退货')；qty > item.qty 抛错；qty <= 0 抛错；称重商品不回库存但金额照冲。
4. 单引号转义。

- [ ] **Step 2: 跑失败 → Step 3: 实现 refund.js**

```js
/**
 * 退货/作废 SQL 纯函数（功能 7）。调用方把返回数组包进 transaction()
 * 冲减口径：整单退/作废置 orders.status（统计 SQL 过滤 status='ok'）；单商品退写 refunds 行（summarize 扣减）
 * 称重商品：只冲金额/状态，不回库存（散称库存不精确管理，与结算口径一致）
 * esc 契约同 db.js
 */
function esc(v) {
  if (typeof v === 'string') return `'${v.replace(/'/g, "''")}'`
  return v
}

/** 状态置位 + 固定商品回库存 + 操作日志，作废与整单退共用 */
function statusAndRestockSqls(order, items, status, action, now) {
  const sqls = [
    `UPDATE orders SET status = ${esc(status)} WHERE id = ${order.id} AND status = 'ok'`
  ]
  for (const it of items) {
    if (it.unit_type !== 'weight') {
      sqls.push(`UPDATE products SET stock = stock + ${it.qty}, updated_at = ${now} WHERE id = ${it.product_id}`)
    }
  }
  sqls.push(buildOpLogSql(action, `订单#${order.id}`, `金额 ¥${order.total}`, now))
  return sqls
}

export function buildVoidSqls(order, items, now) {
  return statusAndRestockSqls(order, items, 'void', '作废', now)
}

export function buildRefundOrderSqls(order, items, now) {
  return statusAndRestockSqls(order, items, 'refunded', '退货', now)
}

/**
 * 单商品退货：refunds 行 + 回库存 + 日志
 * @param {number} qty 退货数量（可小数，称重按斤）
 */
export function buildItemRefundSqls(order, item, qty, now) {
  if (!(qty > 0)) throw new Error('退货数量须大于 0')
  if (qty > item.qty) throw new Error('退货数量不能超过购买数量')
  const amount = Math.round(item.price * qty * 100) / 100
  const cost = Math.round(item.cost * qty * 100) / 100
  const sqls = [
    `INSERT INTO refunds (order_id, product_id, name, qty, amount, cost, created_at)
     VALUES (${order.id}, ${item.product_id}, ${esc(item.name)}, ${qty}, ${amount}, ${cost}, ${now})`
  ]
  if (item.unit_type !== 'weight') {
    sqls.push(`UPDATE products SET stock = stock + ${qty}, updated_at = ${now} WHERE id = ${item.product_id}`)
  }
  sqls.push(buildOpLogSql('退货', item.name, `订单#${order.id} 退 ${qty} 件 ¥${amount}`, now))
  return sqls
}
```

refund.js import buildOpLogSql from './oplog.js'。

- [ ] **Step 4: 写失败测试 summarize + refunds（stats.test.js 追加）**

```js
await run('summarize：refunds 扣减销售额与毛利，orderCount 不变', () => {
  const orders = [{ total: 10, cost_total: 6, item_count: 2 }]
  const refunds = [{ amount: 3.5, cost: 2 }]
  const s = summarize(orders, refunds)
  assert.strictEqual(s.sales, 6.5)
  assert.strictEqual(s.profit, 2.5)   // (10-6) - (3.5-2)
  assert.strictEqual(s.orderCount, 1)
})
```

- [ ] **Step 5: 实现 stats.js**：`export function summarize(orders, refunds = [])`，salesCents 与 profitCents 上扣 `toCents(r.amount)` 与 `toCents(r.amount) - toCents(r.cost)`。

- [ ] **Step 6: 全绿 → Commit**

`git commit -m "feat(refund): 作废/退货 SQL 与统计冲减（TDD）"`

---

### Task 4: 订单记录页（退货/作废 UI）

**Files:**
- Create: `app/pages/orders/orders.vue`
- Modify: `app/pages/stats/stats.vue`（头部加"订单记录"入口卡）
- Modify: `app/pages.json`

- [ ] **Step 1: pages.json 注册** `pages/orders/orders`（navigationBarTitleText: 订单记录，非 tab）。

- [ ] **Step 2: orders.vue**

数据流：onShow 加载 `SELECT o.*, (SELECT COUNT(*) FROM order_items WHERE order_id = o.id) AS line_count FROM orders o ORDER BY id DESC LIMIT 100`；点行展开明细 `SELECT oi.*, p.unit_type FROM order_items oi LEFT JOIN products p ON p.id = oi.product_id WHERE order_id = ${id}`；每行显示状态标签（ok 不显示 / void 已作废 / refunded 已整单退）。

操作（均 uni.showModal 确认）：
- 作废（status='ok' 时显示）：`transaction(buildVoidSqls(order, items, now))`
- 整单退货（status='ok' 时显示）：`transaction(buildRefundOrderSqls(order, items, now))`
- 单商品"退"按钮：prompt 输数量（uni.showModal editable App 支持，退化为输入框页面内 sheet——用底部 sheet + input，与 cashier 面板样式一致），确认后 `transaction(buildItemRefundSqls(order, item, qty, now))`

操作完成后重载列表。金额展示用 fmt。

- [ ] **Step 3: stats.vue 头部 masthead 下加入口卡**

```html
<view class="card orders-entry" @click="uni.navigateTo({ url: '/pages/orders/orders' })">
  <text>订单记录 · 退货 / 作废</text>
</view>
```

- [ ] **Step 4: Commit**

`git commit -m "feat(orders): 订单记录页与退货/作废操作"`

---

### Task 5: 采购入库（功能 11）

**Files:**
- Create: `app/utils/purchase.js`
- Modify: `app/pages/products/products.vue`
- Test: `tests/purchase.test.js`（新建）

- [ ] **Step 1: 写失败测试 purchase.test.js**

用例：
1. `buildPurchaseSqls(product, { qty: 10, cost: 2.5 }, now)` 生成 3 条：INSERT purchases（product_id/qty/cost/created_at）、UPDATE products（stock = stock + 10、cost = 2.5、updated_at）、op_log('入库')。
2. qty <= 0 抛错；cost < 0 抛错。
3. 称重商品 qty 可小数（1.5 斤），不断言整数。
4. 单引号转义（product.name）。

- [ ] **Step 2: 实现 purchase.js**

```js
/** 采购入库 SQL（功能 11）：进货记录 + 加库存 + 更新最新进价 + 日志。esc 契约同 db.js */
function esc(v) {
  if (typeof v === 'string') return `'${v.replace(/'/g, "''")}'`
  return v
}

export function buildPurchaseSqls(product, { qty, cost }, now) {
  if (!(qty > 0)) throw new Error('入库数量须大于 0')
  if (!(cost >= 0)) throw new Error('进价不能为负')
  return [
    `INSERT INTO purchases (product_id, qty, cost, created_at)
     VALUES (${product.id}, ${qty}, ${cost}, ${now})`,
    `UPDATE products SET stock = stock + ${qty}, cost = ${cost}, updated_at = ${now} WHERE id = ${product.id}`,
    buildOpLogSql('入库', product.name, `+${qty} @ ¥${cost}`, now)
  ]
}
```

- [ ] **Step 3: products.vue 加入库入口与面板**

商品卡片 `p-foot` 加"入库"按钮（@click.stop）；底部 sheet 输数量+进价（进价默认填当前 cost），确认调 transaction，成功 toast 并 reload。页面头部加"数据导入导出"入口（Task 6 页面）。

- [ ] **Step 4: Commit**

`git commit -m "feat(purchase): 采购入库记录与库存增加（TDD）"`

---

### Task 6: CSV 导入导出（功能 15 + 26）

**Files:**
- Create: `app/utils/csv.js`
- Create: `app/pages/data/data.vue`
- Modify: `app/pages.json`
- Test: `tests/csv.test.js`（新建）

- [ ] **Step 1: 写失败测试 csv.test.js**

toCSV 用例：
1. 基本两行两列，逗号分隔，`\n` 行尾。
2. 值含逗号 → 双引号包裹；含双引号 → 内部 `""` 转义并包裹；含换行 → 包裹。
3. 数字原样输出，null/undefined 输出空串。

parseCSV 用例：
4. 基本解析还原行对象。
5. 带引号字段含逗号/换行/双引号正确还原。
6. `\r\n` 行尾兼容；空行跳过。
7. 表头映射为对象 key。

buildProductUpsertSqls 用例：
8. 新条码 → INSERT INTO products（barcode/name/price/cost/stock/created_at/updated_at）。
9. 已有条码 → UPDATE name/price/cost（不改 stock，库存以入库为准），1 条 UPDATE。
10. 缺 name 或 barcode 的行跳过并计入 skipped；rows 空返回 `{ sqls: [], skipped: 0 }`。
11. price/cost 非数字行跳过。

- [ ] **Step 2: 实现 csv.js**

```js
/** CSV 纯函数（功能 15/26）：导出转义、导入解析、商品 upsert SQL。esc 契约同 db.js */
function esc(v) {
  if (typeof v === 'string') return `'${v.replace(/'/g, "''")}'`
  return v
}

function csvCell(v) {
  if (v == null) return ''
  const s = String(v)
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

export function toCSV(rows, columns) {
  const head = columns.map(c => csvCell(c.label)).join(',')
  const body = rows.map(r => columns.map(c => csvCell(r[c.key])).join(','))
  return [head, ...body].join('\n')
}

/** RFC4180 简化解析：支持引号字段（含逗号/换行/双引号转义），\r\n 兼容，空行跳过 */
export function parseCSV(text) { ...状态机实现... }

/**
 * 商品导入（按条码 upsert）：新条码 INSERT 全量；已有条码 UPDATE 名称/价格/成本（不覆盖库存，库存走入库）
 * @returns {{ sqls: string[], inserted: number, updated: number, skipped: number }}
 */
export function buildProductUpsertSqls(rows, now) { ... }
```

parseCSV 状态机：逐字符扫描，`inQuote` 状态；`""` → 字面引号；`,`/换行分字段分记录。表头行作 key。

buildProductUpsertSqls：先 `SELECT id, barcode FROM products` 由页面传入 existing Map？——纯函数不吃 DB。设计：签名 `buildProductUpsertSqls(rows, existingByBarcode, now)`，existingByBarcode 是页面查好的 `{ barcode: id }` 映射，函数据此分 INSERT/UPDATE，返回统计。测试相应构造。

- [ ] **Step 3: pages.json 注册** `pages/data/data`（标题：导入导出）。

- [ ] **Step 4: data.vue**

导出（三按钮：商品 / 库存 / 订单）：
1. select 查数据（订单导出：`SELECT o.id, o.created_at, o.pay_type, o.total, o.discount_total, o.status, oi.name, oi.qty, oi.price, oi.cost FROM orders o JOIN order_items oi ON oi.order_id = o.id ORDER BY o.id DESC LIMIT 5000`）。
2. `toCSV(rows, columns)` → 前缀 `'\uFEFF'`（Excel 中文兼容）。
3. plus.io 写 `_doc/export/<类型>-<YYYYMMDD-HHmm>.csv`。
4. `uni.shareWithSystem({ filePath })` 分享出去（发微信/保存）。

导入（商品）：
1. `uni.chooseFile({ extension: ['.csv'] })`（App 端）；plus.io 读文本。
2. `parseCSV` → `buildProductUpsertSqls(rows, existing, now)` → transaction → toast `新增 x / 更新 y / 跳过 z`，写 op_log('导入')。

- [ ] **Step 5: products.vue 头部入口跳转 data 页**

- [ ] **Step 6: Commit**

`git commit -m "feat(csv): 商品/库存/订单导出与商品导入（TDD）"`

---

### Task 7: 收尾

- [ ] 全测试回归：`Get-ChildItem tests/*.test.js | ForEach-Object { node $_ }` 全绿。
- [ ] Feature.md：7/11/15/25/26 标 ✅（15 标 ✅，26 标 ✅，注明 Excel 即 CSV）；批次进度行更新为"批次 B 已完成，待真机验收"。
- [ ] docs/offline-packaging.md 追加批次 B 验收清单（退货回库存、op_logs 记录、CSV 导出可被 Excel 打开、导入统计正确）。
- [ ] `git commit -m "docs: 批次B完成状态与验收清单"`。

## 自查（writing-plans Self-Review）

- 覆盖：25（Task1/2）、7（Task3/4）、11（Task5）、15+26（Task6）✔；改价日志（Feature 4 尾巴）随 Task2 ✔
- 类型一致：`unit_type`（DB 蛇形）与页面 `unitType`（车行驼峰）区分——refund/purchase 吃 DB 行故用 `unit_type` ✔
- 无占位符：parseCSV 状态机在实现时按用例 4-7 落地，plan 已给接口与行为约定 ✔
