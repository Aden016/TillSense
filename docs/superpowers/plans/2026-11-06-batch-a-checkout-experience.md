# TillSense 批次 A：收银体验强化 + 称重 + 小票 实现计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 在现有 MVP 上完成快捷商品键、整单优惠/抹零/改价、找零计算器、四支付方式、称重商品（底部面板双入口）与小票图片。

**Architecture:** 结算弹层内嵌收银页（方案 1），计算逻辑全部抽纯函数（`discount.js`/`receipt.js` + `checkout.js` 扩展）Node TDD；DB 老库无损迁移 `ensureColumns()`；UI 遵循简约卡片风（spec 4.0 令牌）。

**Tech Stack:** uni-app Vue3、plus.sqlite、Node 断言测试（`node tests/xxx.test.js`，tests/ 为 ESM）。

**设计文档:** `docs/superpowers/specs/2026-11-06-batch-a-checkout-experience-design.md`

---

## 文件结构总览

```
app/
├── utils/
│   ├── discount.js              # 新建：抹零/整单优惠纯函数
│   ├── checkout.js              # 改：lineCents 导出、称重行、price_orig、discount_total
│   ├── db.js                    # 改：ensureColumns() 迁移 + initDB 接线
│   └── receipt.js               # 新建：小票纯数据构建
├── pages/
│   ├── products/edit.vue        # 改：计价方式 + 快捷键开关
│   └── cashier/cashier.vue      # 整文件替换：快捷区/称重面板/输码/改价/结算弹层/小票
tests/
├── discount.test.js             # 新建
├── checkout.test.js             # 改：称重/优惠用例
├── db.test.js                   # 改：ensureColumns 打桩
└── receipt.test.js              # 新建
docs/offline-packaging.md        # 改：追加批次 A 真机验收清单
```

**购物车行数据契约**（后续任务统一引用）：

```js
{
  id, barcode, name,
  price,      // 本单成交单价（元，改价后被覆盖）
  priceOrig,  // 入车时原价快照（元）
  cost,       // 成本（元；称重商品为每斤成本）
  stock,      // 库存快照（称重商品不使用）
  unitType,   // 'fixed' | 'weight'
  qty         // 件数（fixed）或斤数（weight，可小数）
}
```

**决策记录**：称重商品不校验、不扣库存（散装商品库存难精确管理）；称重行金额 = `Math.round(每斤价分位 × 斤数)`；毛利口径仍为订单级 `total − cost_total`。

---

### Task 1: discount.js 抹零/整单优惠纯函数（TDD）

**Files:**
- Create: `tests/discount.test.js`
- Create: `app/utils/discount.js`

- [ ] **Step 1: 写失败测试** `tests/discount.test.js`：

```js
import assert from 'node:assert'
import { roundOffToJiao, applyOrderDiscount } from '../app/utils/discount.js'

let passed = 0, failed = 0
async function run(name, fn) {
  try { await fn(); passed++; console.log(`  ok - ${name}`) }
  catch (e) { failed++; console.error(`  FAIL - ${name}: ${e.message}`) }
}

// —— roundOffToJiao 去尾到角 ——
await run('roundOffToJiao：2347 → 2340', () => {
  assert.strictEqual(roundOffToJiao(2347), 2340)
})
await run('roundOffToJiao：整角/小于1角/0', () => {
  assert.strictEqual(roundOffToJiao(2300), 2300)
  assert.strictEqual(roundOffToJiao(7), 0)
  assert.strictEqual(roundOffToJiao(0), 0)
})

// —— applyOrderDiscount ——
await run('无优惠：原样返回，discountCents = 0', () => {
  assert.deepStrictEqual(
    applyOrderDiscount({ subtotalCents: 2347 }),
    { finalCents: 2347, discountCents: 0 }
  )
})
await run('9 折：四舍五入到分', () => {
  const r = applyOrderDiscount({ subtotalCents: 2347, discountRate: 90 })
  assert.strictEqual(r.finalCents, 2112)   // 2347*0.9=2112.3 → 2112
  assert.strictEqual(r.discountCents, 235)
})
await run('100 折 = 不变；折扣率优先于直减（互斥传参兜底）', () => {
  assert.strictEqual(applyOrderDiscount({ subtotalCents: 1000, discountRate: 100 }).finalCents, 1000)
  const r = applyOrderDiscount({ subtotalCents: 1000, discountRate: 80, directCut: 1 })
  assert.strictEqual(r.finalCents, 800, '都传时以折扣为准')
})
await run('直减 0.5 元', () => {
  const r = applyOrderDiscount({ subtotalCents: 2347, directCut: 0.5 })
  assert.strictEqual(r.finalCents, 2297)
  assert.strictEqual(r.discountCents, 50)
})
await run('折扣率非法：0/101 抛错', () => {
  assert.throws(() => applyOrderDiscount({ subtotalCents: 1000, discountRate: 0 }), /折扣率/)
  assert.throws(() => applyOrderDiscount({ subtotalCents: 1000, discountRate: 101 }), /折扣率/)
})
await run('优惠后 ≤ 0 抛错', () => {
  assert.throws(() => applyOrderDiscount({ subtotalCents: 1000, directCut: 10 }), /大于 0/)
})

console.log(`\n${passed} passed, ${failed} failed`)
process.exit(failed ? 1 : 0)
```

- [ ] **Step 2: 跑测试确认失败**

Run: `node tests/discount.test.js`
Expected: FAIL —— Cannot find module `../app/utils/discount.js`

- [ ] **Step 3: 实现** `app/utils/discount.js`：

```js
/**
 * 整单优惠纯函数：去尾到角抹零 / 折扣 / 直减
 * 全部分位整算（整数分），不依赖 uni API，可 Node 测试
 */
import { toCents } from './money.js'

/** 去尾到角：2347 分 → 2340 分 */
export function roundOffToJiao(cents) {
  return Math.floor(cents / 10) * 10
}

/**
 * 整单优惠（折扣与直减互斥，都传时以折扣为准，页面层保证只传一个）
 * @param {object} p
 * @param {number} p.subtotalCents 优惠前合计（分）
 * @param {number|null} [p.discountRate] 折扣率百分数，90 = 9 折；null/undefined 不打折
 * @param {number|null} [p.directCut] 直减金额（元）；null/undefined 不直减
 * @returns {{finalCents: number, discountCents: number}}
 * @throws 折扣率不在 (0,100] 或优惠后金额 <= 0
 */
export function applyOrderDiscount({ subtotalCents, discountRate = null, directCut = null }) {
  let finalCents = subtotalCents
  if (discountRate != null) {
    if (discountRate <= 0 || discountRate > 100) throw new Error('折扣率须在 (0, 100] 内')
    finalCents = Math.round(subtotalCents * discountRate / 100)
  } else if (directCut != null) {
    finalCents = subtotalCents - toCents(directCut)
  }
  if (finalCents <= 0) throw new Error('优惠后金额须大于 0')
  return { finalCents, discountCents: subtotalCents - finalCents }
}
```

- [ ] **Step 4: 跑测试确认通过**

Run: `node tests/discount.test.js`
Expected: `8 passed, 0 failed`

- [ ] **Step 5: 提交**

```bash
git add app/utils/discount.js tests/discount.test.js
git commit -m "feat(discount): 去尾到角/整单折扣/直减纯函数（TDD）"
```

---

### Task 2: checkout.js 扩展——称重行/price_orig/discount_total（TDD）

**Files:**
- Modify: `app/utils/checkout.js`
- Modify: `tests/checkout.test.js`

- [ ] **Step 1: 在 `tests/checkout.test.js` 末尾（`console.log` 之前）追加用例，并更新 import 行**

import 行改为：

```js
import { findShortage, buildSettleSqls, lineCents } from '../app/utils/checkout.js'
```

追加用例：

```js
// —— 批次 A：称重/改价快照/整单优惠 ——
await run('findShortage：称重商品跳过库存校验', () => {
  const s = findShortage([{ id: 9, name: '散糖', price: 13.6, stock: 0, qty: 1.5, unitType: 'weight' }])
  assert.deepStrictEqual(s, [])
})
await run('lineCents：件数行与称重行分位整算', () => {
  assert.strictEqual(lineCents({ price: 3.5, qty: 2 }), 700)
  assert.strictEqual(lineCents({ price: 13.6, qty: 1.5, unitType: 'weight' }), 2040)
})
await run('buildSettleSqls：称重行金额/成本取整、qty 小数、不扣库存', () => {
  const sqls = buildSettleSqls(
    [{ id: 9, name: '散糖', price: 13.6, cost: 10, qty: 1.5, unitType: 'weight', priceOrig: 13.6 }],
    'cash', 1700000000000
  )
  assert.strictEqual(sqls.length, 2, 'orders + order_items，无扣库存 UPDATE')
  assert.match(sqls[0], /20\.40/, '13.6 元/斤 × 1.5 斤 = 20.40')
  assert.match(sqls[0], /15\.00/, '成本 10 元/斤 × 1.5 = 15.00')
  assert.match(sqls[0], /, 1\.5,/, 'item_count 允许小数斤数')
  assert.match(sqls[1], /price_orig/)
})
await run('buildSettleSqls：discountCents 扣减 total 并写入 discount_total', () => {
  const sqls = buildSettleSqls([{ ...cart[0] }], 'cash', 1700000000000, { discountCents: 30 })
  assert.match(sqls[0], /6\.70/, '700 分 − 30 分 = 6.70')
  assert.match(sqls[0], /0\.30/, 'discount_total = 0.30')
})
await run('buildSettleSqls：优惠后 ≤ 0 抛错', () => {
  assert.throws(() => buildSettleSqls([{ ...cart[0] }], 'cash', 1, { discountCents: 700 }), /大于 0/)
})
await run('buildSettleSqls：priceOrig 快照写入 price_orig', () => {
  const sqls = buildSettleSqls(
    [{ ...cart[0], price: 3, priceOrig: 3.5 }], 'cash', 1700000000000
  )
  assert.match(sqls[1], /, 3, 2, 2, 3\.5\)/, 'price=3, cost=2, qty=2, price_orig=3.5')
})
```

- [ ] **Step 2: 跑测试确认失败**

Run: `node tests/checkout.test.js`
Expected: 新增用例 FAIL（lineCents 未导出；称重行仍扣库存 sqls.length=3；discount_total 列不存在）

- [ ] **Step 3: 实现——`app/utils/checkout.js` 整文件替换**

```js
/**
 * 结算纯函数：校验库存、生成 SQL 语句数组
 * 只做字符串/数字处理，不依赖 uni API，可 Node 测试
 * 购物车行契约见 docs/superpowers/plans/2026-11-06-batch-a-checkout-experience.md 文件结构总览
 */
import { toCents } from './money.js'

/** 购物车中库存不足的商品（称重商品不参与库存管理，spec 第 2 节决策） */
export function findShortage(cart) {
  return cart.filter(i => i.unitType !== 'weight' && i.qty > i.stock)
}

/** 单行金额（分）：件数行 = 单价分×件数；称重行 = 单价分×斤数 四舍五入 */
export function lineCents(item) {
  return item.unitType === 'weight'
    ? Math.round(toCents(item.price) * item.qty)
    : toCents(item.price) * item.qty
}

/** 单行成本（分），口径同 lineCents */
function lineCostCents(item) {
  return item.unitType === 'weight'
    ? Math.round(toCents(item.cost) * item.qty)
    : toCents(item.cost) * item.qty
}

/** SQL 字符串转义。契约：必须与 db.js 的 esc 保持一致，修改任一处须同步另一处 */
function esc(v) {
  if (typeof v === 'string') return `'${v.replace(/'/g, "''")}'`
  return v
}

/**
 * 生成结算 SQL 序列（调用方包进 transaction()）：
 * orders 1 条 + 每商品（order_items 1 条快照 → 扣库存 1 条，称重商品跳过）交替
 * order_id 用 (SELECT MAX(id) FROM orders)：单设备单事务内安全
 * @param {Array} cart 购物车行
 * @param {string} payType cash|wechat|alipay|credit
 * @param {number} now 时间戳
 * @param {{discountCents?: number}} [opts] 整单优惠合计（分），由 discount.js 计算后传入
 */
export function buildSettleSqls(cart, payType, now, { discountCents = 0 } = {}) {
  if (!cart.length) throw new Error('购物车为空，拒绝生成结算 SQL')
  const totalCents = cart.reduce((s, i) => s + lineCents(i), 0) - discountCents
  if (totalCents <= 0) throw new Error('优惠后金额须大于 0')
  const costCents = cart.reduce((s, i) => s + lineCostCents(i), 0)
  const itemCount = cart.reduce((s, i) => s + i.qty, 0)
  // 分转元并固定两位小数字面量（如 7.00），SQLite REAL 合法，订单金额快照可读
  const total = (totalCents / 100).toFixed(2)
  const costTotal = (costCents / 100).toFixed(2)
  const discountTotal = (discountCents / 100).toFixed(2)

  const sqls = [
    `INSERT INTO orders (total, cost_total, pay_type, item_count, discount_total, created_at)
     VALUES (${total}, ${costTotal}, ${esc(payType)}, ${itemCount}, ${discountTotal}, ${now})`
  ]
  for (const i of cart) {
    const priceOrig = i.priceOrig ?? i.price
    sqls.push(
      `INSERT INTO order_items (order_id, product_id, name, price, cost, qty, price_orig)
       VALUES ((SELECT MAX(id) FROM orders), ${i.id}, ${esc(i.name)}, ${i.price}, ${i.cost}, ${i.qty}, ${priceOrig})`
    )
    // 称重商品不扣库存（散装商品库存难精确管理，spec 第 2 节决策）
    if (i.unitType !== 'weight') {
      sqls.push(`UPDATE products SET stock = stock - ${i.qty}, updated_at = ${now} WHERE id = ${i.id}`)
    }
  }
  return sqls
}
```

- [ ] **Step 4: 跑测试确认通过（含既有用例回归）**

Run: `node tests/checkout.test.js`
Expected: `12 passed, 0 failed`（既有 6 + 新增 6）

- [ ] **Step 5: 提交**

```bash
git add app/utils/checkout.js tests/checkout.test.js
git commit -m "feat(checkout): 称重行/price_orig/discount_total 支持（TDD）"
```

---

### Task 3: db.js ensureColumns 老库无损迁移（TDD）

**Files:**
- Modify: `app/utils/db.js`
- Modify: `tests/db.test.js`

- [ ] **Step 1: 改造 `tests/db.test.js` 的打桩并追加用例**

（1）把原打桩块（`const executed = []` 到 `globalThis.plus = {...}`）替换为：

```js
const executed = []
let failOn = null      // 脚本化失败：执行到该 SQL 时 reject（null 表示全部成功）
let failError = null   // 注入的原始错误对象
let pragmaCols = { products: [], orders: [], order_items: [] }  // PRAGMA 返回的列

globalThis.plus = {
  sqlite: {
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
```

（2）import 行改为：

```js
const { transaction, ensureColumns } = await import('../app/utils/db.js')
```

（3）在 `console.log` 之前追加：

```js
// —— 批次 A：ensureColumns 老库无损迁移 ——
await run('ensureColumns：全缺列时按序执行 4 条 ALTER', async () => {
  executed.length = 0
  pragmaCols = { products: [], orders: [], order_items: [] }
  await ensureColumns()
  const alters = executed.filter(s => s.startsWith('ALTER TABLE'))
  assert.strictEqual(alters.length, 4)
  assert.ok(alters.some(s => s.includes("ADD COLUMN unit_type TEXT DEFAULT 'fixed'")))
  assert.ok(alters.some(s => s.includes('ADD COLUMN is_quick')))
  assert.ok(alters.some(s => s.includes('ADD COLUMN discount_total')))
  assert.ok(alters.some(s => s.includes('ADD COLUMN price_orig')))
})
await run('ensureColumns：列已存在时不执行 ALTER（幂等）', async () => {
  executed.length = 0
  pragmaCols = {
    products: [{ name: 'unit_type' }, { name: 'is_quick' }],
    orders: [{ name: 'discount_total' }],
    order_items: [{ name: 'price_orig' }]
  }
  await ensureColumns()
  assert.strictEqual(executed.filter(s => s.startsWith('ALTER')).length, 0)
})
await run('ensureColumns：部分缺列只补缺的', async () => {
  executed.length = 0
  pragmaCols = { products: [{ name: 'unit_type' }], orders: [], order_items: [{ name: 'price_orig' }] }
  await ensureColumns()
  const alters = executed.filter(s => s.startsWith('ALTER'))
  assert.strictEqual(alters.length, 2)
  assert.ok(alters.every(s => s.includes('is_quick') || s.includes('discount_total')))
})
```

- [ ] **Step 2: 跑测试确认失败**

Run: `node tests/db.test.js`
Expected: 新增用例 FAIL —— `ensureColumns is not exported`

- [ ] **Step 3: 实现——`app/utils/db.js` 两处修改**

（1）`initDB()` 末尾（三个 CREATE TABLE 之后）加一行：

```js
  await ensureColumns()
```

（2）`initDB` 与 `transaction` 之间插入：

```js
/**
 * 老库无损升级：检查缺列并补齐（批次 A 新增字段），initDB 末尾调用
 */
const MIGRATIONS = [
  { table: 'products', column: 'unit_type', ddl: "ALTER TABLE products ADD COLUMN unit_type TEXT DEFAULT 'fixed'" },
  { table: 'products', column: 'is_quick', ddl: 'ALTER TABLE products ADD COLUMN is_quick INTEGER DEFAULT 0' },
  { table: 'orders', column: 'discount_total', ddl: 'ALTER TABLE orders ADD COLUMN discount_total REAL DEFAULT 0' },
  { table: 'order_items', column: 'price_orig', ddl: 'ALTER TABLE order_items ADD COLUMN price_orig REAL DEFAULT 0' }
]

export async function ensureColumns() {
  for (const m of MIGRATIONS) {
    const cols = await select(`PRAGMA table_info(${m.table})`)
    if (!cols.some(c => c.name === m.column)) await exec(m.ddl)
  }
}
```

- [ ] **Step 4: 跑测试确认通过**

Run: `node tests/db.test.js`
Expected: `5 passed, 0 failed`（既有 2 + 新增 3）

- [ ] **Step 5: 提交**

```bash
git add app/utils/db.js tests/db.test.js
git commit -m "feat(db): ensureColumns 老库无损迁移（unit_type/is_quick/discount_total/price_orig）（TDD）"
```

---

### Task 4: receipt.js 小票纯数据构建（TDD）

**Files:**
- Create: `tests/receipt.test.js`
- Create: `app/utils/receipt.js`

- [ ] **Step 1: 写失败测试** `tests/receipt.test.js`：

```js
import assert from 'node:assert'
import { buildReceiptData, PAY_TYPE_NAMES, formatTs } from '../app/utils/receipt.js'

let passed = 0, failed = 0
async function run(name, fn) {
  try { await fn(); passed++; console.log(`  ok - ${name}`) }
  catch (e) { failed++; console.error(`  FAIL - ${name}: ${e.message}`) }
}

// 1700000000000 = 2023-11-14T22:13:20Z = 北京时间 2023-11-15 06:13
await run('formatTs：北京时间格式化 + 补零', () => {
  assert.strictEqual(formatTs(1700000000000), '2023-11-15 06:13')
})
await run('PAY_TYPE_NAMES：四种支付中文映射', () => {
  assert.strictEqual(PAY_TYPE_NAMES.cash, '现金')
  assert.strictEqual(PAY_TYPE_NAMES.wechat, '微信')
  assert.strictEqual(PAY_TYPE_NAMES.alipay, '支付宝')
  assert.strictEqual(PAY_TYPE_NAMES.credit, '赊账')
})
await run('buildReceiptData：折扣单含优惠行/称重行斤数/金额分位整算', () => {
  const d = buildReceiptData(
    { id: 7, total: 19.9, discount_total: 0.3, pay_type: 'wechat', created_at: 1700000000000 },
    [
      { name: '可乐', price: 3, qty: 2, unitType: 'fixed', priceOrig: 3 },
      { name: '散糖', price: 13.6, qty: 1.5, unitType: 'weight', priceOrig: 13.6 }
    ]
  )
  assert.strictEqual(d.title, 'TillSense 收银小票')
  assert.strictEqual(d.orderNo, '单号 7')
  assert.match(d.time, /2023-11-15 06:13/)
  assert.strictEqual(d.lines[0].qty, '×2')
  assert.strictEqual(d.lines[0].amount, '¥6.00')
  assert.strictEqual(d.lines[0].changed, false)
  assert.strictEqual(d.lines[1].qty, '×1.5 斤')
  assert.strictEqual(d.lines[1].amount, '¥20.40', '13.6 元/斤 × 1.5 斤分位整算')
  assert.strictEqual(d.discount, '已优惠 ¥0.30')
  assert.strictEqual(d.total, '¥19.90')
  assert.strictEqual(d.pay, '微信')
})
await run('buildReceiptData：无折扣不含优惠行；改价行带标记；未知支付回退原值', () => {
  const d = buildReceiptData(
    { id: 8, total: 2.5, discount_total: 0, pay_type: 'credit', created_at: 1700000000000 },
    [{ name: '可乐', price: 2.5, qty: 1, unitType: 'fixed', priceOrig: 3.5 }]
  )
  assert.strictEqual('discount' in d, false)
  assert.strictEqual(d.lines[0].changed, true, 'price 2.5 ≠ priceOrig 3.5')
  assert.strictEqual(d.pay, '赊账')
})

console.log(`\n${passed} passed, ${failed} failed`)
process.exit(failed ? 1 : 0)
```

- [ ] **Step 2: 跑测试确认失败**

Run: `node tests/receipt.test.js`
Expected: FAIL —— Cannot find module

- [ ] **Step 3: 实现** `app/utils/receipt.js`：

```js
/**
 * 小票纯数据构建：canvas 只负责画（Task 6），数据组装可 Node 测试
 */
import { lineCents } from './checkout.js'

export const PAY_TYPE_NAMES = { cash: '现金', wechat: '微信', alipay: '支付宝', credit: '赊账' }

const money = cents => `¥${(cents / 100).toFixed(2)}`

/** 时间戳 → 'YYYY-MM-DD HH:mm'（本地时区） */
export function formatTs(ts) {
  const d = new Date(Number(ts))
  const p = n => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`
}

/** 称重行"×1.5 斤"，件数行"×2" */
function qtyLabel(item) {
  return item.unitType === 'weight' ? `×${item.qty} 斤` : `×${item.qty}`
}

/**
 * @param {object} order 订单行 {id, total, discount_total, pay_type, created_at}
 * @param {Array} items 结算快照（购物车行契约：{name, price, qty, unitType, priceOrig}）
 */
export function buildReceiptData(order, items) {
  const data = {
    title: 'TillSense 收银小票',
    orderNo: `单号 ${order.id}`,
    time: formatTs(order.created_at),
    lines: items.map(i => ({
      name: i.name,
      qty: qtyLabel(i),
      amount: money(lineCents(i)),
      changed: i.priceOrig != null && Number(i.priceOrig) !== Number(i.price)
    })),
    total: money(Math.round(Number(order.total) * 100)),
    pay: PAY_TYPE_NAMES[order.pay_type] || order.pay_type
  }
  if (Number(order.discount_total) > 0) {
    data.discount = `已优惠 ${money(Math.round(Number(order.discount_total) * 100))}`
  }
  return data
}
```

- [ ] **Step 4: 跑测试确认通过**

Run: `node tests/receipt.test.js`
Expected: `4 passed, 0 failed`

- [ ] **Step 5: 提交**

```bash
git add app/utils/receipt.js tests/receipt.test.js
git commit -m "feat(receipt): 小票纯数据构建 buildReceiptData（TDD）"
```

---

### Task 5: 商品编辑页——计价方式 + 快捷键开关

**Files:**
- Modify: `app/pages/products/edit.vue`

- [ ] **Step 1: form 默认值加两个字段**

`data()` 中 form 改为：

```js
form: { id: null, barcode: '', name: '', price: '', cost: '', stock: '', low_stock_threshold: '', unit_type: 'fixed', is_quick: 0 }
```

`loadById` 改为（老行缺列时兜底默认值）：

```js
async loadById(id) {
  const rows = await select(`SELECT * FROM products WHERE id = ${id}`)
  if (rows.length) this.form = { unit_type: 'fixed', is_quick: 0, ...rows[0] }
}
```

- [ ] **Step 2: 模板——在"低库存阈值"字段后追加两个字段**

```html
      <view class="field">
        <text class="label">计价方式</text>
        <view class="seg">
          <view class="seg-item" :class="{ on: form.unit_type !== 'weight' }" @click="form.unit_type = 'fixed'">按件</view>
          <view class="seg-item" :class="{ on: form.unit_type === 'weight' }" @click="form.unit_type = 'weight'">按斤</view>
        </view>
      </view>
      <view class="field">
        <text class="label">快捷键</text>
        <switch :checked="form.is_quick == 1" style="transform: scale(0.8)" @change="onQuickChange" />
      </view>
```

- [ ] **Step 3: save() 两条 SQL 都加新列**

UPDATE 改为：

```js
          await exec(`UPDATE products SET barcode=${esc(f.barcode)}, name=${esc(f.name)},
            price=${Number(f.price)}, cost=${Number(f.cost) || 0}, stock=${Number(f.stock) || 0},
            low_stock_threshold=${threshold}, unit_type=${esc(f.unit_type || 'fixed')},
            is_quick=${f.is_quick ? 1 : 0}, updated_at=${now} WHERE id=${f.id}`)
```

INSERT 改为：

```js
          await exec(`INSERT INTO products (barcode, name, price, cost, stock, low_stock_threshold, unit_type, is_quick, created_at, updated_at)
            VALUES (${esc(f.barcode)}, ${esc(f.name)}, ${Number(f.price)}, ${Number(f.cost) || 0},
            ${Number(f.stock) || 0}, ${threshold}, ${esc(f.unit_type || 'fixed')}, ${f.is_quick ? 1 : 0}, ${now}, ${now})`)
```

- [ ] **Step 4: methods 加 onQuickChange**

```js
    onQuickChange(e) {
      this.form.is_quick = e.detail.value ? 1 : 0
    },
```

- [ ] **Step 5: style 追加分段选择样式**

```scss
.seg { display: flex; gap: 12rpx; }
.seg-item {
  padding: 12rpx 32rpx; border-radius: 999rpx; background: $color-bone;
  font-size: 26rpx; color: rgba(45, 45, 45, 0.6); transition: transform 120ms ease;
}
.seg-item:active { transform: scale(0.97); }
.seg-item.on { background: $color-coal; color: #fff; font-weight: 600; }
```

- [ ] **Step 6: 提交（UI 页面真机验收，统一在 Task 7）**

```bash
git add app/pages/products/edit.vue
git commit -m "feat(products): 编辑页计价方式与快捷键开关"
```

---

### Task 6: 收银页整文件替换（快捷区/称重面板/输码/改价/结算弹层/找零/小票）

**Files:**
- Modify: `app/pages/cashier/cashier.vue`（整文件替换）

**真机验收点（Task 7 清单）**：快捷键一键加购、称重双入口底部面板（扫码命中/快捷区点选）、手动输码（未知码跳建档）、长按改价、结算弹层（优惠/抹零/四支付/找零）、结算事务、小票生成/预览/保存相册。

- [ ] **Step 1: 整文件替换为以下内容**

```vue
<template>
  <view class="page">
    <view class="masthead">
      <text class="masthead-title">收 银</text>
      <text class="masthead-sub">{{ today }}</text>
    </view>

    <view class="scan-row">
      <button class="btn-ink scan-btn" @click="scan">扫 条 码</button>
      <button class="btn-bone manual-btn" @click="openInputCode">输 码</button>
    </view>

    <!-- 快捷商品区：横向滑动，称重商品点选弹重量面板 -->
    <scroll-view v-if="quickProducts.length" scroll-x class="quick-bar">
      <view
        v-for="p in quickProducts" :key="p.id"
        class="quick-chip btn-bone"
        @click="addProduct(p)"
      >
        <text class="quick-name">{{ p.name }}</text>
        <text class="quick-price num">¥{{ fmt(p.price) }}{{ p.unit_type === 'weight' ? '/斤' : '' }}</text>
      </view>
    </scroll-view>

    <view v-if="!cart.length" class="empty">扫码 / 输码 / 点快捷键加入商品</view>

    <view v-if="cart.length" class="cart-list">
      <view
        v-for="(item, idx) in cart" :key="item.barcode"
        class="cart-row fade-up" :class="{ over: isOver(item) }"
        :style="{ animationDelay: `${idx * 30}ms` }"
        @longpress="openPriceEdit(item)"
      >
        <view class="info">
          <text class="name">
            {{ item.name }}
            <text v-if="item.price !== item.priceOrig" class="mod-tag">改价</text>
          </text>
          <text class="sub num">
            <template v-if="item.unitType === 'weight'">¥{{ fmt(item.price) }}/斤 × {{ item.qty }}斤 = </template>
            <template v-else>¥{{ fmt(item.price) }} × {{ item.qty }} = </template>
            ¥{{ fmt(lineTotal(item)) }}
          </text>
          <text v-if="isOver(item)" class="warn">库存仅 {{ item.stock }}</text>
        </view>
        <view class="ops">
          <template v-if="item.unitType === 'weight'">
            <view class="op btn-bone" @click="openWeigh(item, true)">改重</view>
          </template>
          <template v-else>
            <view class="op btn-bone" @click="changeQty(item, -1)">−</view>
            <view class="op btn-bone" @click="changeQty(item, 1)">＋</view>
          </template>
          <view class="op del" @click="removeItem(item)">删</view>
        </view>
      </view>
    </view>

    <view class="ledger">
      <text class="ledger-label">合计</text>
      <text class="ledger-num num">¥{{ fmt(totalYuan) }}</text>
    </view>

    <view class="footer-btns">
      <view class="btn-bone clear" @click="clearCart">清空</view>
      <view class="btn-ink settle" @click="settle">去 结 算</view>
    </view>

    <!-- 称重面板：底部半屏，确认后立即回购物车 -->
    <view v-if="weighTarget" class="mask" @click="weighTarget = null">
      <view class="sheet" @click.stop>
        <text class="sheet-title">{{ weighTarget.name }} · 输入重量</text>
        <text class="sheet-sub num">¥{{ fmt(weighTarget.price) }}/斤</text>
        <input class="sheet-input num" type="digit" focus v-model="weighInput" placeholder="0.00" />
        <text class="sheet-amount num">金额 ¥{{ fmt(weighAmount) }}</text>
        <view class="sheet-btns">
          <view class="btn-bone" @click="weighTarget = null">取消</view>
          <view class="btn-ink" @click="confirmWeigh">确认加入</view>
        </view>
      </view>
    </view>

    <!-- 手动输码面板 -->
    <view v-if="showInputCode" class="mask" @click="showInputCode = false">
      <view class="sheet" @click.stop>
        <text class="sheet-title">手动输入条码</text>
        <input class="sheet-input" focus v-model="inputCode" placeholder="条形码" />
        <view class="sheet-btns">
          <view class="btn-bone" @click="showInputCode = false">取消</view>
          <view class="btn-ink" @click="confirmInputCode">查商品</view>
        </view>
      </view>
    </view>

    <!-- 改价面板（长按购物车行触发，仅影响本单） -->
    <view v-if="priceTarget" class="mask" @click="priceTarget = null">
      <view class="sheet" @click.stop>
        <text class="sheet-title">{{ priceTarget.name }} · 本单改价</text>
        <text class="sheet-sub num">原价 ¥{{ fmt(priceTarget.priceOrig) }}（仅影响本单）</text>
        <input class="sheet-input num" type="digit" focus v-model="priceInput" placeholder="0.00" />
        <view class="sheet-btns">
          <view class="btn-bone" @click="priceTarget = null">取消</view>
          <view class="btn-ink" @click="confirmPrice">确认</view>
        </view>
      </view>
    </view>

    <!-- 结算面板：优惠/抹零/四支付/找零 -->
    <view v-if="showSettle" class="mask" @click="showSettle = false">
      <view class="sheet" @click.stop>
        <text class="sheet-title">结 算</text>
        <view class="settle-row">
          <text>原价合计</text>
          <text class="num">¥{{ fmt(fromCents(subtotalCents)) }}</text>
        </view>
        <view class="settle-row">
          <text>整单优惠</text>
          <view class="seg">
            <view class="seg-item" :class="{ on: discountMode === 'none' }" @click="discountMode = 'none'">无</view>
            <view class="seg-item" :class="{ on: discountMode === 'rate' }" @click="discountMode = 'rate'">打折</view>
            <view class="seg-item" :class="{ on: discountMode === 'cut' }" @click="discountMode = 'cut'">直减</view>
          </view>
        </view>
        <view v-if="discountMode === 'rate'" class="settle-row">
          <text>折扣率%（90 = 9 折）</text>
          <input type="number" v-model="rateInput" />
        </view>
        <view v-if="discountMode === 'cut'" class="settle-row">
          <text>直减金额 ¥</text>
          <input type="digit" v-model="cutInput" placeholder="0.00" />
        </view>
        <view class="settle-row">
          <text>抹零（去尾到角）</text>
          <switch :checked="roundOffOn" style="transform: scale(0.8)" @change="e => roundOffOn = e.detail.value" />
        </view>
        <view class="pay-row">
          <view
            v-for="p in payOptions" :key="p.key"
            class="pay-chip" :class="{ on: payType === p.key }"
            @click="payType = p.key"
          >{{ p.name }}</view>
        </view>
        <view v-if="payType === 'cash'" class="cash-area">
          <view class="settle-row">
            <text>实收金额 ¥</text>
            <input type="digit" v-model="cashInput" placeholder="选填" />
          </view>
          <text v-if="cashShort" class="cash-warn num">实收不足，还差 ¥{{ fmt(changeOwe) }}</text>
          <text v-else-if="cashInput !== ''" class="cash-change num">找零 ¥{{ fmt(changeYuan) }}</text>
        </view>
        <view class="ledger-line">
          <text>应付</text>
          <text class="payable num">¥{{ fmt(fromCents(payableCents)) }}</text>
        </view>
        <view class="sheet-btns">
          <view class="btn-bone" @click="showSettle = false">取消</view>
          <view class="btn-ink" @click="confirmSettle">确认结算</view>
        </view>
      </view>
    </view>

    <!-- 结算成功面板 -->
    <view v-if="showSuccess" class="mask">
      <view class="sheet" @click.stop>
        <text class="sheet-title">已结算</text>
        <text class="success-amount num">{{ lastReceipt ? lastReceipt.total : '' }}</text>
        <text class="sheet-sub center">小票为图片，可长按保存或转发微信</text>
        <view class="sheet-btns col">
          <view class="btn-ink" @click="generateReceipt">生成小票</view>
          <view class="btn-bone" @click="saveReceipt">保存到相册</view>
          <view class="sheet-cancel-text" @click="closeSuccess">完成</view>
        </view>
      </view>
    </view>

    <!-- 隐藏小票画布：离屏绘制 -->
    <canvas canvas-id="receiptCanvas" class="receipt-canvas" :style="{ width: '300px', height: receiptH + 'px' }" />
  </view>
</template>

<script>
import { select, esc, transaction } from '@/utils/db.js'
import { fmt, toCents, fromCents } from '@/utils/money.js'
import { findShortage, buildSettleSqls, lineCents } from '@/utils/checkout.js'
import { roundOffToJiao, applyOrderDiscount } from '@/utils/discount.js'
import { buildReceiptData } from '@/utils/receipt.js'

const PAY_OPTIONS = [
  { key: 'cash', name: '现金' },
  { key: 'wechat', name: '微信' },
  { key: 'alipay', name: '支付宝' },
  { key: 'credit', name: '赊账' }
]

export default {
  data() {
    return {
      cart: [], quickProducts: [], settling: false, today: '',
      // 加购侧面板
      weighTarget: null, weighInput: '', weighReplace: false,
      showInputCode: false, inputCode: '',
      priceTarget: null, priceInput: '',
      // 结算面板
      showSettle: false, discountMode: 'none', rateInput: '90', cutInput: '',
      roundOffOn: true, payType: 'cash', cashInput: '', payOptions: PAY_OPTIONS,
      // 成功面板与小票
      showSuccess: false, lastReceipt: null, receiptTempPath: '', receiptH: 400
    }
  },
  onShow() {
    const d = new Date()
    this.today = `${d.getMonth() + 1}月${d.getDate()}日`
    this.loadQuick()
  },
  computed: {
    subtotalCents() {
      return this.cart.reduce((s, i) => s + lineCents(i), 0)
    },
    totalYuan() {
      return fromCents(this.subtotalCents)
    },
    /** 应付（分）：优惠 + 抹零；输入非法时为 0 并由 confirmSettle 拦截 */
    payableCents() {
      try {
        let final = applyOrderDiscount({
          subtotalCents: this.subtotalCents,
          discountRate: this.discountMode === 'rate' ? (Number(this.rateInput) || null) : null,
          directCut: this.discountMode === 'cut' && this.cutInput !== '' ? Number(this.cutInput) : null
        }).finalCents
        if (this.roundOffOn) final = roundOffToJiao(final)
        return final
      } catch {
        return 0
      }
    },
    discountCents() {
      return this.subtotalCents - this.payableCents
    },
    cashCents() {
      return this.cashInput === '' ? null : toCents(Number(this.cashInput))
    },
    cashShort() {
      return this.cashCents !== null && this.cashCents < this.payableCents
    },
    changeYuan() {
      return this.cashCents !== null && !this.cashShort ? fromCents(this.cashCents - this.payableCents) : 0
    },
    changeOwe() {
      return this.cashShort ? fromCents(this.payableCents - this.cashCents) : 0
    },
    weighAmount() {
      if (!this.weighTarget) return 0
      const jin = Number(this.weighInput) || 0
      return fromCents(Math.round(toCents(this.weighTarget.price) * jin))
    }
  },
  methods: {
    fmt,
    fromCents,
    lineTotal(item) {
      return fromCents(lineCents(item))
    },
    isOver(item) {
      return item.unitType !== 'weight' && item.qty > item.stock
    },
    async loadQuick() {
      try {
        this.quickProducts = await select('SELECT * FROM products WHERE is_quick = 1 AND is_active = 1 LIMIT 8')
      } catch (e) {
        console.error('快捷商品加载失败', e)
      }
    },
    scan() {
      uni.scanCode({
        success: res => this.handleBarcode(res.result),
        fail: () => {} // 用户取消/识别失败：静默返回
      })
    },
    async handleBarcode(barcode) {
      try {
        const rows = await select(
          `SELECT * FROM products WHERE barcode = ${esc(barcode)} AND is_active = 1`
        )
        if (rows.length) this.addProduct(rows[0])
        else uni.navigateTo({ url: `/pages/products/edit?barcode=${encodeURIComponent(barcode)}` })
      } catch (e) {
        console.error('查商品失败', e)
        uni.showToast({ title: '查询失败', icon: 'none' })
      }
    },
    openInputCode() {
      this.inputCode = ''
      this.showInputCode = true
    },
    confirmInputCode() {
      const code = (this.inputCode || '').trim()
      if (!code) {
        uni.showToast({ title: '请输入条码', icon: 'none' })
        return
      }
      this.showInputCode = false
      this.handleBarcode(code)
    },
    /** 统一加购入口：称重商品弹底部面板，普通商品直接加 */
    addProduct(p) {
      if ((p.unit_type || 'fixed') === 'weight') {
        this.openWeigh(p, false)
        return
      }
      const item = this.cart.find(i => i.barcode === p.barcode)
      if (item) item.qty++
      else this.cart.push({ id: p.id, barcode: p.barcode, name: p.name, price: p.price, cost: p.cost, stock: p.stock, unitType: 'fixed', priceOrig: p.price, qty: 1 })
    },
    /** 称重面板：replace=false 累加斤数，replace=true 覆盖斤数（购物车"改重"） */
    openWeigh(p, replace) {
      this.weighTarget = p
      this.weighReplace = replace
      this.weighInput = ''
    },
    confirmWeigh() {
      const jin = Number(this.weighInput)
      if (!jin || jin <= 0) {
        uni.showToast({ title: '请输入大于 0 的重量（斤）', icon: 'none' })
        return
      }
      const p = this.weighTarget
      const item = this.cart.find(i => i.barcode === p.barcode)
      if (item) item.qty = this.weighReplace ? jin : item.qty + jin
      else this.cart.push({ id: p.id, barcode: p.barcode, name: p.name, price: p.price, cost: p.cost, stock: p.stock, unitType: 'weight', priceOrig: p.price, qty: jin })
      this.weighTarget = null
    },
    openPriceEdit(item) {
      this.priceTarget = item
      this.priceInput = String(item.price)
    },
    confirmPrice() {
      const n = Number(this.priceInput)
      if (!n || n <= 0) {
        uni.showToast({ title: '请输入大于 0 的价格', icon: 'none' })
        return
      }
      this.priceTarget.price = n // priceOrig 保持不变，结算后留快照对比
      this.priceTarget = null
    },
    changeQty(item, d) {
      item.qty += d
      if (item.qty <= 0) this.removeItem(item)
    },
    removeItem(item) {
      this.cart = this.cart.filter(i => i.barcode !== item.barcode)
    },
    clearCart() {
      this.cart = []
    },
    async settle() {
      if (!this.cart.length) return
      // 结算时刻重查实时库存（称重商品不参与库存管理）
      const ids = this.cart.filter(i => i.unitType !== 'weight').map(i => i.id).join(',')
      if (ids) {
        try {
          const fresh = await select(`SELECT id, stock FROM products WHERE id IN (${ids})`)
          const stockOf = Object.fromEntries(fresh.map(r => [r.id, r.stock]))
          this.cart.forEach(i => { if (i.unitType !== 'weight') i.stock = stockOf[i.id] ?? 0 })
        } catch (e) {
          console.error('重查库存失败', e)
          uni.showToast({ title: '库存查询失败', icon: 'none' })
          return
        }
      }
      const shortage = findShortage(this.cart)
      if (shortage.length) {
        uni.showModal({
          title: '库存不足',
          content: shortage.map(i => `${i.name} 需${i.qty} 仅${i.stock}`).join('；'),
          showCancel: false
        })
        return
      }
      this.showSettle = true
    },
    async confirmSettle() {
      if (this.payableCents <= 0) {
        uni.showToast({ title: '应付金额为 0，请检查优惠设置', icon: 'none' })
        return
      }
      if (this.payType === 'cash' && this.cashShort) {
        uni.showToast({ title: '实收金额不足', icon: 'none' })
        return
      }
      if (this.settling) return
      this.settling = true
      uni.showLoading({ title: '结算中', mask: true })
      try {
        const now = Date.now()
        const snapshot = this.cart.map(i => ({ ...i }))
        const sqls = buildSettleSqls(this.cart, this.payType, now, { discountCents: this.discountCents })
        await transaction(sqls) // 失败整体回滚，购物车保留
        const rows = await select('SELECT * FROM orders ORDER BY id DESC LIMIT 1')
        this.lastReceipt = buildReceiptData(rows[0], snapshot)
        this.receiptTempPath = ''
        this.showSettle = false
        this.showSuccess = true
        this.cart = []
      } catch (e) {
        console.error('结算失败', e)
        uni.showToast({ title: '结算失败，已回滚', icon: 'none' })
      } finally {
        this.settling = false
        uni.hideLoading()
      }
    },
    closeSuccess() {
      this.showSuccess = false
      this.lastReceipt = null
      this.receiptTempPath = ''
      this.discountMode = 'none'
      this.rateInput = '90'
      this.cutInput = ''
      this.cashInput = ''
      this.payType = 'cash'
      this.roundOffOn = true
    },
    /** 离屏绘制小票后回调 done */
    drawReceipt(done) {
      const d = this.lastReceipt
      if (!d) return
      const W = 300, pad = 16, LH = 20
      const rows = 3 + d.lines.length + (d.discount ? 1 : 0) + 4
      this.receiptH = rows * LH + 30
      this.$nextTick(() => {
        const ctx = uni.createCanvasContext('receiptCanvas', this)
        ctx.setFillStyle('#ffffff')
        ctx.fillRect(0, 0, W, this.receiptH)
        ctx.setFillStyle('#111111')
        ctx.setFontSize(16)
        ctx.setTextAlign('center')
        ctx.fillText(d.title, W / 2, 30)
        ctx.setFontSize(11)
        ctx.setTextAlign('left')
        ctx.fillText(d.orderNo, pad, 54)
        ctx.fillText(d.time, pad, 54 + LH)
        let y = 54 + LH * 2
        ctx.fillText('------------------------------', pad, y)
        y += LH
        d.lines.forEach(l => {
          ctx.fillText(`${l.name}${l.changed ? '（改价）' : ''} ${l.qty}`, pad, y)
          ctx.setTextAlign('right')
          ctx.fillText(l.amount, W - pad, y)
          ctx.setTextAlign('left')
          y += LH
        })
        if (d.discount) {
          ctx.setTextAlign('right')
          ctx.fillText(d.discount, W - pad, y)
          ctx.setTextAlign('left')
          y += LH
        }
        ctx.fillText('------------------------------', pad, y)
        y += LH
        ctx.setFontSize(14)
        ctx.fillText('合计', pad, y)
        ctx.setTextAlign('right')
        ctx.fillText(d.total, W - pad, y)
        ctx.setTextAlign('left')
        ctx.setFontSize(11)
        y += LH
        ctx.fillText(`支付方式：${d.pay}`, pad, y)
        y += LH
        ctx.setTextAlign('center')
        ctx.fillText('谢谢惠顾', W / 2, y + 6)
        ctx.draw(false, () => done && done())
      })
    },
    toReceiptImage(success) {
      uni.canvasToTempFilePath({
        canvasId: 'receiptCanvas',
        success: res => success(res.tempFilePath),
        fail: e => {
          console.error('小票生成失败', e)
          uni.showToast({ title: '小票生成失败', icon: 'none' })
        }
      }, this)
    },
    /** 生成小票：绘制 → 出图 → 预览（预览中长按可保存/转发） */
    generateReceipt() {
      this.drawReceipt(() => this.toReceiptImage(path => {
        this.receiptTempPath = path
        uni.previewImage({ urls: [path] })
      }))
    },
    /** 保存到相册（已生成则直接存，否则先绘制） */
    saveReceipt() {
      const save = path => uni.saveImageToPhotosAlbum({
        filePath: path,
        success: () => uni.showToast({ title: '已保存到相册', icon: 'success' }),
        fail: e => {
          console.error('保存相册失败', e)
          uni.showToast({ title: '保存失败，请检查相册权限', icon: 'none' })
        }
      })
      if (this.receiptTempPath) {
        save(this.receiptTempPath)
        return
      }
      this.drawReceipt(() => this.toReceiptImage(path => {
        this.receiptTempPath = path
        save(path)
      }))
    }
  }
}
</script>

<style lang="scss" scoped>
.scan-row { display: flex; gap: 20rpx; margin-top: 24rpx; }
.scan-btn {
  flex: 2; height: 104rpx; line-height: 104rpx;
  font-size: 32rpx; border-radius: 24rpx; margin-top: 0;
}
.manual-btn {
  flex: 1; height: 104rpx; line-height: 104rpx;
  font-size: 30rpx; border-radius: 24rpx; margin-top: 0;
}
/* 快捷商品区 */
.quick-bar { white-space: nowrap; margin-top: 24rpx; }
.quick-chip {
  display: inline-flex; flex-direction: column; align-items: center;
  padding: 16rpx 28rpx; margin-right: 16rpx; border-radius: $radius;
  transition: transform 120ms ease;
}
.quick-chip:active { transform: scale(0.95); }
.quick-name { font-size: 28rpx; font-weight: 600; color: $color-ink; }
.quick-price { font-size: 22rpx; color: rgba(45, 45, 45, 0.55); margin-top: 4rpx; }
.cart-list {
  background: #fff; border-radius: $radius; box-shadow: $shadow;
  padding: 8rpx 24rpx; margin-top: 24rpx;
}
.cart-row {
  display: flex; justify-content: space-between; align-items: center;
  padding: 24rpx 0; border-bottom: $line;
}
.cart-row:last-child { border-bottom: none; }
.cart-row.over .name { text-decoration: underline; text-underline-offset: 6rpx; }
.info { display: flex; flex-direction: column; gap: 8rpx; }
.name { font-size: 30rpx; font-weight: 600; color: $color-ink; }
.mod-tag {
  font-size: 20rpx; color: rgba(45, 45, 45, 0.5);
  border: $line; border-radius: 6rpx; padding: 0 8rpx; margin-left: 8rpx;
}
.sub { font-size: 24rpx; color: rgba(45, 45, 45, 0.55); }
.warn { font-size: 24rpx; color: $color-ink; text-decoration: underline; }
.ops { display: flex; gap: 12rpx; }
.op {
  width: 64rpx; height: 64rpx; line-height: 64rpx; text-align: center;
  font-size: 32rpx; border-radius: $radius;
}
.op.del { background: transparent; border: $line; color: rgba(45, 45, 45, 0.5); }
.ledger {
  margin-top: 24rpx; background: #fff; border-radius: $radius; box-shadow: $shadow;
  padding: 28rpx 24rpx;
  display: flex; justify-content: space-between; align-items: center;
}
.ledger-label { font-size: 28rpx; color: rgba(45, 45, 45, 0.55); }
.ledger-num { font-size: 48rpx; font-weight: 700; color: $color-coal; }
.footer-btns { display: flex; gap: 20rpx; margin-top: 24rpx; }
.clear { flex: 1; height: 92rpx; line-height: 92rpx; text-align: center; font-size: 30rpx; }
.settle { flex: 2; height: 92rpx; line-height: 92rpx; text-align: center; font-size: 32rpx; }
/* 底部半屏面板 */
.mask {
  position: fixed; left: 0; right: 0; top: 0; bottom: 0;
  background: rgba(13, 13, 13, 0.45); z-index: 100;
  display: flex; flex-direction: column; justify-content: flex-end;
}
.sheet {
  background: #fff; border-radius: 32rpx 32rpx 0 0;
  padding: 40rpx 40rpx calc(40rpx + env(safe-area-inset-bottom));
  display: flex; flex-direction: column;
}
.sheet-title { font-size: 34rpx; font-weight: 700; color: $color-ink; }
.sheet-sub { font-size: 24rpx; color: rgba(45, 45, 45, 0.55); margin-top: 12rpx; }
.sheet-sub.center { text-align: center; }
.sheet-input {
  margin-top: 24rpx; height: 96rpx; background: $color-bone; border-radius: $radius;
  padding: 0 24rpx; font-size: 40rpx; color: $color-ink; text-align: center;
}
.sheet-amount { font-size: 40rpx; font-weight: 700; color: $color-coal; text-align: center; margin-top: 20rpx; }
.sheet-btns { display: flex; gap: 20rpx; margin-top: 32rpx; }
.sheet-btns .btn-ink, .sheet-btns .btn-bone { flex: 1; height: 92rpx; line-height: 92rpx; text-align: center; font-size: 30rpx; }
.sheet-btns.col { flex-direction: column; }
.sheet-cancel-text { text-align: center; padding-top: 24rpx; font-size: 28rpx; color: rgba(45, 45, 45, 0.5); }
/* 结算面板 */
.settle-row { display: flex; justify-content: space-between; align-items: center; padding: 20rpx 0; }
.settle-row > text { font-size: 28rpx; color: rgba(45, 45, 45, 0.6); }
.settle-row input {
  flex: 0 0 200rpx; height: 72rpx; background: $color-bone; border-radius: 8rpx;
  text-align: center; font-size: 30rpx; color: $color-ink;
}
.seg { display: flex; gap: 12rpx; }
.seg-item {
  padding: 12rpx 32rpx; border-radius: 999rpx; background: $color-bone;
  font-size: 26rpx; color: rgba(45, 45, 45, 0.6); transition: transform 120ms ease;
}
.seg-item:active { transform: scale(0.97); }
.seg-item.on { background: $color-coal; color: #fff; font-weight: 600; }
.pay-row { display: flex; flex-wrap: wrap; gap: 16rpx; padding: 20rpx 0; }
.pay-chip {
  flex: 1 1 calc(50% - 16rpx); box-sizing: border-box; text-align: center;
  height: 80rpx; line-height: 80rpx; background: $color-bone; border-radius: $radius;
  font-size: 28rpx; color: rgba(45, 45, 45, 0.65); transition: transform 120ms ease;
}
.pay-chip:active { transform: scale(0.97); }
.pay-chip.on { background: $color-coal; color: #fff; font-weight: 600; }
.cash-area { border-top: $line; padding-top: 8rpx; }
.cash-change { font-size: 44rpx; font-weight: 700; color: $color-coal; text-align: center; padding: 16rpx 0; }
.cash-warn { font-size: 30rpx; font-weight: 600; text-decoration: underline; color: $color-ink; text-align: center; padding: 16rpx 0; }
.ledger-line {
  display: flex; justify-content: space-between; align-items: baseline;
  border-top: $line; padding-top: 24rpx; margin-top: 8rpx;
}
.ledger-line > text:first-child { font-size: 28rpx; color: rgba(45, 45, 45, 0.6); }
.payable { font-size: 52rpx; font-weight: 700; color: $color-coal; }
.success-amount { font-size: 56rpx; font-weight: 700; color: $color-coal; text-align: center; margin-top: 24rpx; }
/* 隐藏小票画布：离屏 */
.receipt-canvas { position: fixed; left: 9999px; top: 0; }
.op, .clear, .settle { transition: transform 120ms ease; }
.op:active, .clear:active, .settle:active { transform: scale(0.97); }
</style>
```

- [ ] **Step 2: 提交**

```bash
git add app/pages/cashier/cashier.vue
git commit -m "feat(cashier): 快捷键/称重面板/输码/改价/结算弹层/找零/四支付/小票画布"
```

---

### Task 7: 全量测试 + 真机验收清单 + 收尾

**Files:**
- Modify: `docs/offline-packaging.md`

- [ ] **Step 1: 跑全部测试**

Run: `node tests/discount.test.js && node tests/checkout.test.js && node tests/db.test.js && node tests/receipt.test.js && node tests/stats.test.js && node tests/advice.test.js`
Expected: 六个文件全部 `N passed, 0 failed`，exit code 0。任何一个失败先修复再继续。

- [ ] **Step 2: `docs/offline-packaging.md` 末尾追加批次 A 验收清单**

```markdown
## 批次 A 真机验收清单（收银体验强化 + 称重 + 小票）

- [ ] 老库升级：旧版 APK 覆盖安装后，原商品/订单数据完好（ensureColumns 迁移）
- [ ] 商品编辑页可选"按斤"计价、可开关"快捷键"
- [ ] 设为快捷键的商品出现在收银页快捷区（上限 8 个），一键加购
- [ ] 快捷区点选按斤商品 → 底部半屏面板输重量 → 确认后立即回购物车，行显示"×1.5 斤"
- [ ] 扫按斤商品条码 → 同样弹重量面板（双入口）
- [ ] 称重行"改重"可覆盖斤数；删除按钮可用
- [ ] "输码"手动输入已知条码 → 加购；输入未知条码 → 跳建档页且条码预填
- [ ] 长按购物车行 → 改价面板 → 行出现"改价"标记
- [ ] 结算弹层：打折 90%（9 折）与直减分别试算，应付金额与手工计算一致
- [ ] 抹零开关：开时应付去尾到角，关时保留分位
- [ ] 优惠设置非法（折扣率 0/101、直减超合计）→ 应付显示 0 且确认被拦截
- [ ] 四种支付方式（现金/微信/支付宝/赊账）均可结算，统计页可见
- [ ] 现金实收不足 → 提示"还差 ¥x"并拦截；充足 → 大字找零正确
- [ ] 赊账订单正常扣（普通商品）库存并出现在统计页
- [ ] 结算成功 → 生成小票 → 预览图片内容正确（名称/斤数/改价标记/优惠/合计/支付方式）
- [ ] 小票保存到相册成功；预览中长按可保存/转发
- [ ] 手电筒：App 端扫码界面自带闪光灯按钮可用（若原生无此按钮，记录并后续批次补）
```

- [ ] **Step 3: 提交**

```bash
git add docs/offline-packaging.md
git commit -m "docs: 批次A真机验收清单"
```

---

## Self-Review 结论

- **Spec 覆盖**：spec §2 数据模型（Task 2/3）✓ §3 纯函数（Task 1 discount、Task 2 checkout、Task 4 receipt）✓ §4.1 编辑页（Task 5）✓ §4.2 收银页四项（Task 6）✓ §4.3 结算弹层（Task 6）✓ §4.4 成功面板+小票（Task 6）✓ §5 错误处理（payableCents≤0 拦截/称重非法输入拦截/结算前重查库存/canvas 失败 toast，Task 6）✓ §6 测试（Task 1-4 + Task 7）✓ §7 验收标准（Task 7 清单一一对应）✓
  - 偏差说明：spec 中 `buildReceiptData(order, items, productNames)` 第三参未实现——快照行自带 name，无需映射，已简化为两参；`buildSettleSqls(cart, payType, now, opts)` 的 opts 落定为 `{discountCents}`。
- **占位符扫描**：无 TBD/TODO/待补充。
- **类型一致性**：购物车行契约（priceOrig/unitType/qty）在 Task 2 checkout、Task 4 receipt、Task 6 cashier 三处一致；`lineCents(item)` 由 Task 2 导出、Task 4/6 引用一致；`applyOrderDiscount({subtotalCents, discountRate, directCut})` Task 1 定义与 Task 6 调用一致；`ensureColumns()` Task 3 定义与 db.test 打桩一致；`buildSettleSqls(cart, payType, now, {discountCents})` Task 2 定义与 Task 6 调用一致。
