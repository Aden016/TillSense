# TillSense 收银台 App 实现计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 在现有最简框架上完成收银全链路（结算事务/统计/建议）并按简约视觉规范（clean minimal）重做全部 UI。

**Architecture:** uni-app（Vue 3）单项目仅面向 Android App 端；`plus.sqlite` 三表（products/orders/order_items）；统计与建议逻辑全部抽成纯函数模块（Node 可测），页面只做查询+渲染；结算走显式 BEGIN/COMMIT 事务封装。

**Tech Stack:** uni-app Vue3、plus.sqlite、Node 断言测试（node:assert，无框架依赖）。

**设计文档:** `docs/superpowers/specs/2026-11-05-tillsense-pos-design.md`（视觉规范见 4.0 节）

---

## 文件结构总览

```
app/
├── App.vue                      # 改：浅底色、简约全局样式
├── pages.json                   # 改：tabBar/导航栏配色改简约浅色
├── uni.scss                     # 改：设计令牌（4 色 + 圆角/分隔线/投影）
├── pages/
│   ├── cashier/cashier.vue      # 重写：简约 UI + 结算弹层
│   ├── products/products.vue    # 重写：简约列表
│   ├── products/edit.vue        # 重写：白色卡片表单
│   ├── stats/stats.vue          # 实现聚合 + 重写 UI
│   └── advice/advice.vue        # 实现建议文案 + 重写 UI
├── utils/
│   ├── db.js                    # 改：新增 transaction() 事务封装
│   ├── money.js                 # 已有，不动
│   ├── stats.js                 # 补全 slowMovers / summarize
│   ├── checkout.js              # 新建：结算纯函数（校验 + 生成 SQL）
│   └── advice.js                # 新建：建议文案纯函数
tests/                           # 与 app/ 平级，Node 直接跑
├── stats.test.js
├── checkout.test.js
└── advice.test.js
docs/offline-packaging.md        # 新建：离线打包指南 + 真机验收清单
```

**测试约定**：每个测试文件自带 `run(fn)` 微型运行器，`node tests/stats.test.js` 直接跑，无 npm 依赖。纯函数 TDD；UI 页面真机验收。

---

### Task 1: 视觉令牌与全局样式（简约风基础）

**Files:**
- Modify: `app/uni.scss`（整文件替换）
- Modify: `app/App.vue`（整文件替换）
- Modify: `app/pages.json`（tabBar/globalStyle 部分）

- [ ] **Step 1: 写入设计令牌**

`app/uni.scss` 整文件替换为：

```scss
/* TillSense 设计令牌 —— 简约风（见 spec 4.0） */
$color-paper: #F5F3EE;             // 底色：页面背景
$color-bone:  #E8E4DD;             // 浅块：次级按钮/输入框底
$color-ink:   #2D2D2D;             // 主文字
$color-coal:  #0D0D0D;             // 主按钮底、强调金额

$radius: 16rpx;                    // 统一圆角
$line: 1rpx solid rgba(45, 45, 45, 0.08);      // 极淡分隔线
$shadow: 0 2rpx 12rpx rgba(13, 13, 13, 0.05);  // 卡片轻投影
```

- [ ] **Step 2: 全局样式**

`app/App.vue` 整文件替换为：

```vue
<script>
import { initDB } from '@/utils/db.js'

export default {
  onLaunch() {
    // #ifdef APP-PLUS
    initDB()
      .then(() => console.log('[TillSense] 数据库就绪'))
      .catch(err => {
        console.error('[TillSense] 数据库初始化失败', err)
        uni.showToast({ title: '数据库初始化失败，请重启 App', icon: 'none' })
      })
    // #endif
  }
}
</script>

<style lang="scss">
page {
  background-color: $color-paper;
  color: $color-ink;
  font-family: -apple-system, 'Helvetica Neue', 'PingFang SC', 'Microsoft YaHei', sans-serif;
}
.page {
  padding: 32rpx;
  min-height: 100vh;
  box-sizing: border-box;
}
/* 页头：大标题 + 灰色小副题，无装饰 */
.masthead { padding: 16rpx 0 8rpx; }
.masthead-title { font-size: 44rpx; font-weight: 700; color: $color-ink; }
.masthead-sub { display: block; font-size: 24rpx; color: rgba(45, 45, 45, 0.45); margin-top: 8rpx; }
/* 数字：等宽数字对齐 */
.num { font-variant-numeric: tabular-nums; }
/* 简约卡片：白底 + 圆角 + 轻投影 */
.card {
  background: #fff; border-radius: $radius; box-shadow: $shadow;
  padding: 24rpx; margin-top: 20rpx;
}
.row-line { border-bottom: $line; }
/* 列表入场动画（staggered，配合 animation-delay） */
.fade-up { animation: fadeUp 0.24s ease-out both; }
@keyframes fadeUp {
  from { opacity: 0; transform: translateY(12rpx); }
  to { opacity: 1; transform: translateY(0); }
}
/* 主按钮：深色圆角块 */
.btn-ink {
  background-color: $color-coal; color: #fff;
  border-radius: $radius; font-weight: 600;
}
.btn-ink::after { border: none; }
/* 次级按钮：浅块 */
.btn-bone {
  background-color: $color-bone; color: $color-ink;
  border-radius: $radius;
}
.btn-bone::after { border: none; }
.empty { color: rgba(45, 45, 45, 0.4); text-align: center; padding: 80rpx 0; font-size: 26rpx; }
</style>
```

- [ ] **Step 3: 导航与 tabBar 配色**

`app/pages.json` 中 `tabBar` 与 `globalStyle` 替换为：

```json
  "tabBar": {
    "color": "#999999",
    "selectedColor": "#0D0D0D",
    "backgroundColor": "#FFFFFF",
    "borderStyle": "black",
    "list": [
      { "pagePath": "pages/cashier/cashier", "text": "收银" },
      { "pagePath": "pages/products/products", "text": "商品" },
      { "pagePath": "pages/stats/stats", "text": "统计" },
      { "pagePath": "pages/advice/advice", "text": "建议" }
    ]
  },
  "globalStyle": {
    "navigationBarTitleText": "TillSense",
    "navigationBarBackgroundColor": "#FFFFFF",
    "navigationBarTextStyle": "black",
    "backgroundColor": "#F5F3EE"
  }
```

- [ ] **Step 4: 提交**

```bash
git add app/uni.scss app/App.vue app/pages.json
git commit -m "feat(ui): 简约风设计令牌与全局样式基础"
```

---

### Task 2: stats.js 补全 summarize / slowMovers（TDD）

**Files:**
- Create: `tests/stats.test.js`
- Modify: `app/utils/stats.js`

- [ ] **Step 1: 写失败测试**

`tests/stats.test.js` 新建：

```js
const assert = require('node:assert')

let passed = 0, failed = 0
async function run(name, fn) {
  try { await fn(); passed++; console.log(`  ok - ${name}`) }
  catch (e) { failed++; console.error(`  FAIL - ${name}\n    ${e.message}`) }
}

const { summarize, slowMovers, topSellers, lowStockProducts } = require('../app/utils/stats.js')
// CJS 下无 export? stats.js 是 ESM —— 见 Step 2 说明：直接 import
```

**注意**：`app/utils/stats.js` 是 ESM（`export`），Node 直跑 `.js` 默认 CommonJS。**方案**：tests 目录放 `package.json`：

```json
{ "type": "module" }
```

因此测试文件统一用 ESM import。`tests/stats.test.js` 完整内容：

```js
import assert from 'node:assert'
import { summarize, slowMovers, topSellers, lowStockProducts } from '../app/utils/stats.js'

let passed = 0, failed = 0
async function run(name, fn) {
  try { await fn(); passed++; console.log(`  ok - ${name}`) }
  catch (e) { failed++; console.error(`  FAIL - ${name}: ${e.message}`) }
}

// —— summarize ——
await run('summarize：空订单全为 0', () => {
  const s = summarize([])
  assert.deepStrictEqual(s, { sales: 0, profit: 0, orderCount: 0, itemCount: 0 })
})
await run('summarize：销售额/毛利/件数/订单数正确，无浮点误差', () => {
  const orders = [
    { total: 10.1, cost_total: 6.05, item_count: 2 },
    { total: 20.2, cost_total: 13.96, item_count: 3 }
  ]
  const s = summarize(orders)
  assert.strictEqual(s.sales, 30.3)        // 10.1+20.2 浮点和应为 30.3（分位整算）
  assert.strictEqual(s.profit, 10.29)      // (10.1-6.05)+(20.2-13.96)
  assert.strictEqual(s.orderCount, 2)
  assert.strictEqual(s.itemCount, 5)
})

// —— slowMovers ——
const products = [
  { id: 1, name: 'A', is_active: 1 },
  { id: 2, name: 'B', is_active: 1 },
  { id: 3, name: 'C', is_active: 1 },
  { id: 4, name: 'D停售', is_active: 0 }
]
await run('slowMovers：窗口内无销量的在售商品', () => {
  const recentItems = [{ product_id: 1, qty: 3 }]
  const s = slowMovers(recentItems, products)
  assert.deepStrictEqual(s.map(p => p.id), [2, 3])   // B、C 近期无销量；D 停售不列
})
await run('slowMovers：全部有销量则空', () => {
  const recentItems = [{ product_id: 1, qty: 1 }, { product_id: 2, qty: 2 }, { product_id: 3, qty: 1 }]
  assert.deepStrictEqual(slowMovers(recentItems, products), [])
})

// —— 回归：已有函数行为不变 ——
await run('topSellers：按销量降序前2', () => {
  const items = [{ product_id: 1, qty: 1 }, { product_id: 2, qty: 5 }, { product_id: 3, qty: 3 }]
  assert.deepStrictEqual(topSellers(items, 2), [[2, 5], [3, 3]])
})
await run('lowStockProducts：stock<=阈值', () => {
  const ps = [
    { stock: 3, low_stock_threshold: 5, name: 'x' },
    { stock: 6, low_stock_threshold: 5, name: 'y' },
    { stock: 0, low_stock_threshold: undefined, name: 'z' }
  ]
  assert.deepStrictEqual(lowStockProducts(ps).map(p => p.name), ['x', 'z'])
})

console.log(`\n${passed} passed, ${failed} failed`)
process.exit(failed ? 1 : 0)
```

- [ ] **Step 2: 跑测试确认失败**

Run: `node tests/stats.test.js`
Expected: FAIL —— `slowMovers` 返回 `[]`、`summarize` 返回全 0 对不上断言。

- [ ] **Step 3: 实现**

`app/utils/stats.js` 中，把 `slowMovers` 与 `summarize` 两个 TODO 桩替换为：

```js
import { toCents, fromCents } from './money.js'

/** 滞销：窗口内（recentItems 已按时间过滤）无销量的在售商品 */
export function slowMovers(recentItems, products) {
  const soldIds = new Set(recentItems.map(it => it.product_id))
  return products.filter(p => p.is_active === 1 && !soldIds.has(p.id))
}

/** 时间范围内订单汇总：分位整算避免浮点误差 */
export function summarize(orders) {
  let totalCents = 0, costCents = 0, itemCount = 0
  for (const o of orders) {
    totalCents += toCents(o.total)
    costCents += toCents(o.cost_total)
    itemCount += o.item_count || 0
  }
  return {
    sales: fromCents(totalCents),
    profit: fromCents(totalCents - costCents),
    orderCount: orders.length,
    itemCount
  }
}
```

（文件顶部原有 `import` 区加入 money.js 导入。）

- [ ] **Step 4: 跑测试确认通过**

Run: `node tests/stats.test.js`
Expected: `8 passed, 0 failed`，exit code 0。

- [ ] **Step 5: 提交**

```bash
git add tests/ app/utils/stats.js
git commit -m "feat(stats): 补全 summarize/slowMovers 纯函数（TDD）"
```

---

### Task 3: checkout.js 结算纯函数（TDD）

**Files:**
- Create: `app/utils/checkout.js`
- Create: `tests/checkout.test.js`

- [ ] **Step 1: 写失败测试**

`tests/checkout.test.js`：

```js
import assert from 'node:assert'
import { findShortage, buildSettleSqls } from '../app/utils/checkout.js'

let passed = 0, failed = 0
async function run(name, fn) {
  try { await fn(); passed++; console.log(`  ok - ${name}`) }
  catch (e) { failed++; console.error(`  FAIL - ${name}: ${e.message}`) }
}

const cart = [
  { id: 1, barcode: '6901', name: '可乐', price: 3.5, cost: 2, stock: 10, qty: 2 },
  { id: 2, barcode: '6902', name: '薯片', price: 8.99, cost: 5.5, stock: 1, qty: 3 }  // 超库存
]

await run('findShortage：qty>stock 的商品', () => {
  const s = findShortage(cart)
  assert.deepStrictEqual(s.map(i => i.id), [2])
})
await run('findShortage：全部充足则空', () => {
  assert.deepStrictEqual(findShortage([{ ...cart[0] }]), [])
})

await run('buildSettleSqls：生成订单/明细/扣库存 SQL，金额快照正确', () => {
  const now = 1700000000000
  const sqls = buildSettleSqls([{ ...cart[0] }], 'cash', now)
  assert.strictEqual(sqls.length, 3)   // 1 orders + 1 order_items + 1 扣库存
  assert.match(sqls[0], /INSERT INTO orders .*7\.00/, 'total = 3.5*2 分位整算 = 7.00')
  assert.match(sqls[0], /4\.00/, 'cost_total = 2*2')
  assert.match(sqls[0], /'cash'/)
  assert.match(sqls[0], /2/, 'item_count = 2')
  assert.match(sqls[1], /order_items/, '明细含名称/价格/成本快照')
  assert.match(sqls[1], /可乐/)
  assert.match(sqls[1], /SELECT MAX\(id\) FROM orders/, 'order_id 取事务内刚插入的订单')
  assert.match(sqls[2], /UPDATE products SET stock = stock - 2 WHERE id = 1/, '批量扣库存')
})
await run('buildSettleSqls：多商品一条订单+多条明细', () => {
  const sqls = buildSettleSqls([{ ...cart[0] }, { ...cart[1], qty: 1, stock: 5 }], 'qrcode', 1700000000000)
  assert.strictEqual(sqls.length, 4)   // 1 + 2 + 1
})

console.log(`\n${passed} passed, ${failed} failed`)
process.exit(failed ? 1 : 0)
```

- [ ] **Step 2: 跑测试确认失败**

Run: `node tests/checkout.test.js`
Expected: FAIL —— 模块不存在（Cannot find module）。

- [ ] **Step 3: 实现**

`app/utils/checkout.js` 新建：

```js
/**
 * 结算纯函数：校验库存、生成 SQL 语句数组
 * 只做字符串/数字处理，不依赖 uni API，可 Node 测试
 */
import { toCents, fromCents } from './money.js'

/** 购物车中库存不足的商品 */
export function findShortage(cart) {
  return cart.filter(i => i.qty > i.stock)
}

/** SQL 字符串转义（与 db.js esc 一致） */
function esc(v) {
  if (typeof v === 'string') return `'${v.replace(/'/g, "''")}'`
  return v
}

/**
 * 生成结算 SQL 序列（调用方包进 transaction()）：
 * orders 1 条 → order_items n 条（快照）→ 扣库存 n 条
 * order_id 用 (SELECT MAX(id) FROM orders)：单设备单事务内安全
 */
export function buildSettleSqls(cart, payType, now) {
  const totalCents = cart.reduce((s, i) => s + toCents(i.price) * i.qty, 0)
  const costCents = cart.reduce((s, i) => s + toCents(i.cost) * i.qty, 0)
  const itemCount = cart.reduce((s, i) => s + i.qty, 0)
  const total = fromCents(totalCents)
  const costTotal = fromCents(costCents)

  const sqls = [
    `INSERT INTO orders (total, cost_total, pay_type, item_count, created_at)
     VALUES (${total}, ${costTotal}, ${esc(payType)}, ${itemCount}, ${now})`
  ]
  for (const i of cart) {
    sqls.push(
      `INSERT INTO order_items (order_id, product_id, name, price, cost, qty)
       VALUES ((SELECT MAX(id) FROM orders), ${i.id}, ${esc(i.name)}, ${i.price}, ${i.cost}, ${i.qty})`
    )
    sqls.push(`UPDATE products SET stock = stock - ${i.qty}, updated_at = ${now} WHERE id = ${i.id}`)
  }
  return sqls
}
```

- [ ] **Step 4: 跑测试确认通过**

Run: `node tests/checkout.test.js`
Expected: `4 passed, 0 failed`。

- [ ] **Step 5: 提交**

```bash
git add app/utils/checkout.js tests/checkout.test.js
git commit -m "feat(checkout): 结算纯函数 findShortage/buildSettleSqls（TDD）"
```

---

### Task 4: db.js 事务封装 transaction()

**Files:**
- Modify: `app/utils/db.js`（文件末尾追加）

- [ ] **Step 1: 实现事务封装**

在 `app/utils/db.js` 末尾追加（依赖 plus.sqlite，真机验收，不做 Node 测）：

```js
/**
 * 事务：逐条执行 sqls，任一失败整体回滚并抛错
 */
export async function transaction(sqls) {
  await exec('BEGIN')
  try {
    for (const sql of sqls) await exec(sql)
    await exec('COMMIT')
  } catch (e) {
    try { await exec('ROLLBACK') } catch (_) { /* 回滚失败仅记录 */ }
    throw e
  }
}
```

- [ ] **Step 2: 真机验收（后续 Task 6 一并验）**

验收方式：收银页结算 2 件商品 → 商品页确认库存 -2；统计页出现该订单。（此处只实现，运行验证在 Task 6。）

- [ ] **Step 3: 提交**

```bash
git add app/utils/db.js
git commit -m "feat(db): transaction 事务封装（失败整体回滚）"
```

---

### Task 5: advice.js 建议文案纯函数（TDD）

**Files:**
- Create: `app/utils/advice.js`
- Create: `tests/advice.test.js`

- [ ] **Step 1: 写失败测试**

`tests/advice.test.js`：

```js
import assert from 'node:assert'
import { buildAdvice } from '../app/utils/advice.js'

let passed = 0, failed = 0
async function run(name, fn) {
  try { await fn(); passed++; console.log(`  ok - ${name}`) }
  catch (e) { failed++; console.error(`  FAIL - ${name}: ${e.message}`) }
}

await run('无任何数据：给空数组（不凑文案）', () => {
  assert.deepStrictEqual(
    buildAdvice({ lowStock: [], top: [], slow: [] }), []
  )
})
await run('低库存 → 补货建议', () => {
  const a = buildAdvice({ lowStock: [{ name: 'A' }, { name: 'B' }], top: [], slow: [] })
  assert.ok(a.some(s => s.includes('2 件商品库存不足') && s.includes('补货')))
})
await run('滞销 → 促销建议', () => {
  const a = buildAdvice({ lowStock: [], top: [], slow: [{ name: 'C' }, { name: 'D' }, { name: 'E' }] })
  assert.ok(a.some(s => s.includes('3 个商品近 7 日无销量') && s.includes('促销')))
})
await run('畅销 → 报数建议', () => {
  const a = buildAdvice({ lowStock: [], top: [[1, 9]], slow: [] })
  assert.ok(a.some(s => s.includes('最畅销商品销量 9 件')))
})
await run('三者齐全 → 三条建议', () => {
  const a = buildAdvice({
    lowStock: [{ name: 'A' }],
    top: [[1, 9]],
    slow: [{ name: 'C' }, { name: 'D' }, { name: 'E' }]
  })
  assert.strictEqual(a.length, 3)
})

console.log(`\n${passed} passed, ${failed} failed`)
process.exit(failed ? 1 : 0)
```

- [ ] **Step 2: 跑测试确认失败**

Run: `node tests/advice.test.js`
Expected: FAIL —— Cannot find module。

- [ ] **Step 3: 实现**

`app/utils/advice.js` 新建：

```js
/** 规则拼接经营建议（spec 6.4）：无数据则返回空数组，不凑文案 */
export function buildAdvice({ lowStock = [], top = [], slow = [] }) {
  const tips = []
  if (lowStock.length) {
    tips.push(`${lowStock.length} 件商品库存不足，建议尽快补货`)
  }
  if (top.length) {
    const [, bestQty] = top[0]
    tips.push(`最畅销商品近 7 日售出 ${bestQty} 件，可保持备货`)
  }
  if (slow.length) {
    tips.push(`${slow.length} 个商品近 7 日无销量，可考虑促销或调整陈列`)
  }
  return tips
}
```

- [ ] **Step 4: 跑测试确认通过**

Run: `node tests/advice.test.js`
Expected: `5 passed, 0 failed`。

- [ ] **Step 5: 提交**

```bash
git add app/utils/advice.js tests/advice.test.js
git commit -m "feat(advice): 经营建议文案纯函数 buildAdvice（TDD）"
```

---

### Task 6: 收银页重写（简约 UI + 结算接入）

**Files:**
- Modify: `app/pages/cashier/cashier.vue`（整文件替换）

**真机验收点（Task 10 清单）**：扫码加车/未知码建档/改数量/库存标红/结算弹层（现金/收款码）/扣库存/清空购物车。

- [ ] **Step 1: 整文件替换**

```vue
<template>
  <view class="page">
    <view class="masthead">
      <text class="masthead-title">收 银</text>
      <text class="masthead-sub">{{ today }}</text>
    </view>

    <button class="btn-ink scan-btn" @click="scan">扫 条 码</button>

    <view v-if="!cart.length" class="empty">扫条码加入商品</view>

    <view v-if="cart.length" class="cart-list">
      <view
        v-for="(item, idx) in cart" :key="item.barcode"
        class="cart-row fade-up" :class="{ over: item.qty > item.stock }"
        :style="{ animationDelay: `${idx * 30}ms` }"
      >
        <view class="info">
          <text class="name">{{ item.name }}</text>
          <text class="sub num">¥{{ fmt(item.price) }} × {{ item.qty }} = ¥{{ fmt(lineTotal(item)) }}</text>
          <text v-if="item.qty > item.stock" class="warn">库存仅 {{ item.stock }}</text>
        </view>
        <view class="ops">
          <view class="op btn-bone" @click="changeQty(item, -1)">−</view>
          <view class="op btn-bone" @click="changeQty(item, 1)">＋</view>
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
  </view>
</template>

<script>
import { select, transaction } from '@/utils/db.js'
import { fmt, toCents, fromCents } from '@/utils/money.js'
import { findShortage, buildSettleSqls } from '@/utils/checkout.js'

export default {
  data() {
    return { cart: [], today: '' }
  },
  onLoad() {
    const d = new Date()
    this.today = `${d.getMonth() + 1}月${d.getDate()}日`
  },
  computed: {
    totalYuan() {
      return fromCents(this.cart.reduce((s, i) => s + toCents(i.price) * i.qty, 0))
    }
  },
  methods: {
    fmt,
    lineTotal(item) {
      return fromCents(toCents(item.price) * item.qty)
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
          `SELECT * FROM products WHERE barcode = ${this.esc(barcode)} AND is_active = 1`
        )
        if (rows.length) {
          const p = rows[0]
          const item = this.cart.find(i => i.barcode === p.barcode)
          if (item) item.qty++
          else this.cart.push({ id: p.id, barcode: p.barcode, name: p.name, price: p.price, cost: p.cost, stock: p.stock, qty: 1 })
        } else {
          uni.navigateTo({ url: `/pages/products/edit?barcode=${encodeURIComponent(barcode)}` })
        }
      } catch (e) {
        console.error('查商品失败', e)
        uni.showToast({ title: '查询失败', icon: 'none' })
      }
    },
    esc(v) {
      if (typeof v === 'string') return `'${v.replace(/'/g, "''")}'`
      return v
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
    settle() {
      if (!this.cart.length) return
      // 库存二次校验（spec 6.2 第 1 步）
      const shortage = findShortage(this.cart)
      if (shortage.length) {
        uni.showModal({
          title: '库存不足',
          content: shortage.map(i => `${i.name} 需${i.qty} 仅${i.stock}`).join('；'),
          showCancel: false
        })
        return
      }
      // 收款方式记账标记（spec：只记账不接支付）
      uni.showActionSheet({
        itemList: ['现金记账', '收款码记账'],
        success: res => this.doSettle(res.tapIndex === 0 ? 'cash' : 'qrcode')
      })
    },
    async doSettle(payType) {
      const sqls = buildSettleSqls(this.cart, payType, Date.now())
      try {
        await transaction(sqls) // 失败整体回滚，购物车保留
        this.cart = []
        uni.showToast({ title: '已结算', icon: 'success' })
      } catch (e) {
        console.error('结算失败', e)
        uni.showToast({ title: '结算失败，已回滚', icon: 'none' })
      }
    }
  }
}
</script>

<style lang="scss" scoped>
.scan-btn {
  width: 100%; height: 104rpx; line-height: 104rpx;
  font-size: 32rpx; margin-top: 24rpx; border-radius: 24rpx;
}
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
.sub { font-size: 24rpx; color: rgba(45, 45, 45, 0.55); }
.warn { font-size: 24rpx; color: $color-ink; text-decoration: underline; }
.ops { display: flex; gap: 12rpx; }
.op {
  width: 64rpx; height: 64rpx; line-height: 64rpx; text-align: center;
  font-size: 32rpx; border-radius: $radius;
}
.op.del { background: transparent; border: $line; color: rgba(45, 45, 45, 0.5); }
/* 合计条：白色卡片 */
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
</style>
```

- [ ] **Step 2: 提交（真机验收统一在 Task 10）**

```bash
git add app/pages/cashier/cashier.vue
git commit -m "feat(cashier): 收银页简约风重写 + 结算事务接入"
```

---

### Task 7: 商品管理页与编辑页重写

**Files:**
- Modify: `app/pages/products/products.vue`（整文件替换）
- Modify: `app/pages/products/edit.vue`（仅样式与按钮类名，逻辑不动）

- [ ] **Step 1: products.vue 整文件替换**

```vue
<template>
  <view class="page">
    <view class="masthead">
      <text class="masthead-title">商 品</text>
      <text class="masthead-sub">共 {{ products.length }} 件在售</text>
    </view>

    <input class="search" v-model="keyword" placeholder="搜索名称" placeholder-class="ph" />

    <view class="card add" @click="addNew">＋ 新建商品</view>

    <view v-if="!filtered.length" class="empty">还没有商品，点上面按钮或直接扫码建档</view>

    <view
      v-for="(p, idx) in filtered" :key="p.id"
      class="card p-card fade-up" :style="{ animationDelay: `${idx * 30}ms` }"
      @click="edit(p)"
    >
      <view class="p-head">
        <text class="name">{{ p.name }}</text>
        <text class="price num">¥{{ fmt(p.price) }}</text>
      </view>
      <view class="p-foot">
        <text class="sub num">{{ p.barcode }}</text>
        <text class="sub num" :class="{ low: p.stock <= p.low_stock_threshold }">库存 {{ p.stock }}</text>
      </view>
    </view>
  </view>
</template>

<script>
import { select } from '@/utils/db.js'
import { fmt } from '@/utils/money.js'

export default {
  data() {
    return { products: [], keyword: '' }
  },
  computed: {
    filtered() {
      const k = this.keyword.trim()
      if (!k) return this.products
      return this.products.filter(p => p.name.includes(k))
    }
  },
  onShow() {
    this.load()
  },
  methods: {
    fmt,
    async load() {
      try {
        this.products = await select('SELECT * FROM products WHERE is_active = 1 ORDER BY id DESC')
      } catch (e) {
        console.error('加载商品失败', e)
      }
    },
    addNew() {
      uni.navigateTo({ url: '/pages/products/edit' })
    },
    edit(p) {
      uni.navigateTo({ url: `/pages/products/edit?id=${p.id}` })
    }
  }
}
</script>

<style lang="scss" scoped>
.search {
  background: #fff; border-radius: $radius; box-shadow: $shadow;
  height: 80rpx; padding: 0 24rpx; font-size: 28rpx; color: $color-ink; margin-top: 20rpx;
}
.ph { color: rgba(45, 45, 45, 0.35); }
.add {
  text-align: center; height: 88rpx; line-height: 88rpx;
  font-size: 30rpx; font-weight: 600; color: $color-coal;
}
.p-card { padding: 24rpx; }
.p-head { display: flex; justify-content: space-between; align-items: baseline; }
.name { font-size: 30rpx; font-weight: 600; color: $color-ink; }
.price { font-size: 32rpx; font-weight: 700; color: $color-coal; }
.p-foot {
  display: flex; justify-content: space-between; margin-top: 16rpx;
  padding-top: 16rpx; border-top: $line;
}
.sub { font-size: 24rpx; color: rgba(45, 45, 45, 0.55); }
.sub.low { color: $color-coal; font-weight: 600; }
</style>
```

- [ ] **Step 2: edit.vue 样式改卡片式表单（script 逻辑不动）**

`app/pages/products/edit.vue` 的 `<style>` 块整体替换为：

```scss
<style lang="scss" scoped>
.form {
  background: #fff; border-radius: $radius; box-shadow: $shadow;
  padding: 8rpx 24rpx; display: flex; flex-direction: column;
}
.field {
  display: flex; align-items: center; gap: 20rpx;
  padding: 26rpx 0; border-bottom: $line;
}
.field:last-child { border-bottom: none; }
.label { width: 180rpx; font-size: 28rpx; color: rgba(45, 45, 45, 0.55); }
.field input { flex: 1; font-size: 30rpx; color: $color-ink; }
.save-btn {
  margin-top: 40rpx; height: 92rpx; line-height: 92rpx;
  text-align: center; font-size: 32rpx; background-color: $color-coal; color: #fff;
  border-radius: 24rpx; font-weight: 600;
}
.save-btn::after { border: none; }
.remove-btn {
  margin-top: 20rpx; height: 84rpx; line-height: 84rpx; text-align: center;
  background: transparent; color: rgba(45, 45, 45, 0.5);
  border: $line; border-radius: 24rpx; font-size: 28rpx;
}
.remove-btn::after { border: none; }
</style>
```

并把模板里两个 `<button>` 改为（保留原 @click 与 v-if）：

```html
<button class="save-btn" @click="save">保 存</button>
<button v-if="form.id" class="remove-btn" @click="remove">删除（停售）</button>
```

- [ ] **Step 3: 提交**

```bash
git add app/pages/products/products.vue app/pages/products/edit.vue
git commit -m "feat(products): 商品列表/编辑页简约风重写"
```

---

### Task 8: 统计页实现（聚合数据 + UI）

**Files:**
- Modify: `app/pages/stats/stats.vue`（整文件替换）

- [ ] **Step 1: 整文件替换**

```vue
<template>
  <view class="page">
    <view class="masthead">
      <text class="masthead-title">统 计</text>
      <text class="masthead-sub">{{ range }} · 数据截至 {{ today }}</text>
    </view>

    <view class="tabs">
      <text
        v-for="t in tabs" :key="t"
        class="tab" :class="{ active: range === t }"
        @click="range = t"
      >{{ t }}</text>
    </view>

    <!-- 指标卡片网格：2 列 -->
    <view class="metric-grid">
      <view class="card metric">
        <text class="m-label">销售额</text>
        <text class="m-num num">¥{{ fmt(summary.sales) }}</text>
      </view>
      <view class="card metric">
        <text class="m-label">毛利</text>
        <text class="m-num num">¥{{ fmt(summary.profit) }}</text>
      </view>
      <view class="card metric">
        <text class="m-label">订单数</text>
        <text class="m-sub num">{{ summary.orderCount }}</text>
      </view>
      <view class="card metric">
        <text class="m-label">销售件数</text>
        <text class="m-sub num">{{ summary.itemCount }}</text>
      </view>
    </view>

    <view class="section">
      <text class="sec-title">畅销榜 TOP5</text>
      <view v-if="top.length" class="card list-card">
        <view v-for="(t, i) in top" :key="t[0]" class="rank fade-up" :style="{ animationDelay: `${i * 30}ms` }">
          <text class="rank-no num">{{ i + 1 }}</text>
          <text class="rank-name">{{ nameOf(t[0]) }}</text>
          <text class="rank-qty num">{{ t[1] }} 件</text>
        </view>
      </view>
      <text v-if="!top.length" class="empty">暂无销售数据</text>
    </view>

    <view class="section">
      <text class="sec-title">滞销参考（{{ range }}无销量）</text>
      <view v-if="slow.length" class="card list-card">
        <text v-for="p in slow" :key="p.id" class="slow">{{ p.name }}</text>
      </view>
      <text v-if="!slow.length" class="empty">全部商品近期都有销量</text>
    </view>
  </view>
</template>

<script>
import { select } from '@/utils/db.js'
import { summarize, topSellers, slowMovers } from '@/utils/stats.js'
import { fmt } from '@/utils/money.js'

const DAY = 24 * 60 * 60 * 1000
const RANGES = { '今日': 1, '近7日': 7, '近30日': 30 }

export default {
  data() {
    return {
      range: '今日',
      tabs: ['今日', '近7日', '近30日'],
      orders: [], items: [], top: [], slow: [], productNames: {},
      today: ''
    }
  },
  computed: {
    summary() {
      return summarize(this.orders)
    }
  },
  watch: {
    range() { this.load() }
  },
  onLoad() {
    const d = new Date()
    this.today = `${d.getMonth() + 1}月${d.getDate()}日`
  },
  onShow() {
    this.load()
  },
  methods: {
    fmt,
    nameOf(id) {
      return this.productNames[id] || `#${id}`
    },
    sinceTs() {
      return Date.now() - RANGES[this.range] * DAY
    },
    async load() {
      try {
        const since = this.sinceTs()
        // 窗口内订单 + 明细
        this.orders = await select(`SELECT * FROM orders WHERE created_at >= ${since} ORDER BY id DESC`)
        this.items = await select(`SELECT * FROM order_items WHERE order_id IN (SELECT id FROM orders WHERE created_at >= ${since})`)
        // 明细行补 product_id→name 映射用全量商品
        const products = await select('SELECT id, name, is_active FROM products')
        this.productNames = Object.fromEntries(products.map(p => [p.id, p.name]))
        this.top = topSellers(this.items, 5)
        this.slow = slowMovers(this.items, products)
      } catch (e) {
        console.error('统计加载失败', e)
      }
    }
  }
}
</script>

<style lang="scss" scoped>
/* 时间范围切换：白卡胶囊按钮组（按压反馈见 spec 4.0 触控规则） */
.tabs {
  display: flex; gap: 16rpx; margin-top: 24rpx;
}
.tab {
  padding: 16rpx 32rpx; border-radius: 999rpx;
  background: #FFFFFF; box-shadow: $shadow;
  font-size: 28rpx; color: rgba(45, 45, 45, 0.6);
  transition: transform 120ms ease;

  &:active { transform: scale(0.97); }
}
.tab.active { background: $color-coal; color: #FFFFFF; font-weight: 600; }

/* 指标卡网格：2 列独立小卡 */
.metric-grid {
  display: flex; flex-wrap: wrap; gap: 20rpx; margin-top: 32rpx;
}
.metric { flex: 1 1 calc(50% - 20rpx); box-sizing: border-box; }
.m-label { display: block; font-size: 26rpx; color: rgba(45, 45, 45, 0.55); }
.m-num { display: block; margin-top: 12rpx; font-size: 40rpx; font-weight: 700; color: $color-coal; }
.m-sub { display: block; margin-top: 12rpx; font-size: 36rpx; font-weight: 600; color: $color-ink; }

.section { margin-top: 40rpx; }
.sec-title { display: block; margin-bottom: 16rpx; font-size: 28rpx; font-weight: 600; color: $color-ink; }

/* 榜单卡：卡内行间用极淡分隔线 */
.list-card { padding: 8rpx 24rpx; }
.rank { display: flex; align-items: center; gap: 20rpx; padding: 24rpx 0; font-size: 28rpx; }
.rank + .rank { border-top: 1rpx solid rgba(45, 45, 45, 0.08); }
.rank-no { width: 48rpx; font-weight: 700; color: $color-coal; }
.rank-name { flex: 1; color: $color-ink; }
.rank-qty { color: rgba(45, 45, 45, 0.6); }
.slow { display: block; padding: 24rpx 0; font-size: 28rpx; color: rgba(45, 45, 45, 0.7); }
.slow + .slow { border-top: 1rpx solid rgba(45, 45, 45, 0.08); }
</style>
```

注意：`$line` 是 uni.scss 里定义的 SCSS 变量，uni-app 会自动注入，无需 import。

- [ ] **Step 2: 提交**

```bash
git add app/pages/stats/stats.vue
git commit -m "feat(stats): 统计页聚合实现 + 简约 UI"
```

---

### Task 9: 建议页实现（补货 + 建议文案）

**Files:**
- Modify: `app/pages/advice/advice.vue`（整文件替换）

- [ ] **Step 1: 整文件替换**

```vue
<template>
  <view class="page">
    <view class="masthead">
      <text class="masthead-title">经营建议</text>
      <text class="masthead-sub">{{ today }}</text>
    </view>

    <view class="section">
      <text class="sec-title">低库存补货</text>
      <!-- 每条低库存商品一张独立补货卡（核心范式：卡片式） -->
      <view v-for="(p, i) in lowStock" :key="p.id" class="card restock-card fade-up" :style="{ animationDelay: `${i * 30}ms` }">
        <view class="info">
          <text class="name">{{ p.name }}</text>
          <text class="sub num warn">库存 {{ p.stock }} · 阈值 {{ p.low_stock_threshold }}</text>
        </view>
        <view class="restock">
          <input class="qty num" type="number" v-model="restockQty[p.id]" placeholder="0" placeholder-class="ph" />
          <view class="btn-ink go" @click="restock(p)">补货</view>
        </view>
      </view>
      <text v-if="!lowStock.length" class="empty">暂无低库存商品</text>
    </view>

    <view class="section">
      <text class="sec-title">经营建议</text>
      <view v-if="tips.length" class="card tip-card">
        <view v-for="(t, i) in tips" :key="t" class="tip fade-up" :style="{ animationDelay: `${i * 30}ms` }">
          <text class="tip-dot">·</text>
          <text class="tip-text">{{ t }}</text>
        </view>
      </view>
      <text v-if="!tips.length" class="empty">一切正常，暂无建议</text>
    </view>
  </view>
</template>

<script>
import { select, exec } from '@/utils/db.js'
import { lowStockProducts, topSellers, slowMovers } from '@/utils/stats.js'
import { buildAdvice } from '@/utils/advice.js'

const DAY = 24 * 60 * 60 * 1000

export default {
  data() {
    return { lowStock: [], tips: [], restockQty: {}, today: '' }
  },
  onLoad() {
    const d = new Date()
    this.today = `${d.getMonth() + 1}月${d.getDate()}日`
  },
  onShow() {
    this.load()
  },
  methods: {
    async load() {
      try {
        const products = await select('SELECT * FROM products WHERE is_active = 1')
        this.lowStock = lowStockProducts(products)
        const since = Date.now() - 7 * DAY
        const items = await select(
          `SELECT product_id, qty FROM order_items WHERE order_id IN (SELECT id FROM orders WHERE created_at >= ${since})`
        )
        this.tips = buildAdvice({
          lowStock: this.lowStock,
          top: topSellers(items, 5),
          slow: slowMovers(items, products)
        })
      } catch (e) {
        console.error('建议页加载失败', e)
      }
    },
    async restock(p) {
      const n = Number(this.restockQty[p.id]) || 0
      if (n <= 0) {
        uni.showToast({ title: '请输入补货数量', icon: 'none' })
        return
      }
      try {
        await exec(`UPDATE products SET stock = stock + ${n}, updated_at = ${Date.now()} WHERE id = ${p.id}`)
        uni.showToast({ title: `已补货 ${n} 件`, icon: 'success' })
        this.load()
      } catch (e) {
        console.error('补货失败', e)
        uni.showToast({ title: '补货失败', icon: 'none' })
      }
    }
  }
}
</script>

<style lang="scss" scoped>
.section { margin-top: 40rpx; }
.sec-title { display: block; margin-bottom: 16rpx; font-size: 28rpx; font-weight: 600; color: $color-ink; }

/* 补货卡：左信息右操作，垂直居中 */
.restock-card { display: flex; justify-content: space-between; align-items: center; }
.info { display: flex; flex-direction: column; gap: 8rpx; }
.name { font-size: 30rpx; font-weight: 600; color: $color-ink; }
.sub { font-size: 24rpx; color: rgba(45, 45, 45, 0.6); }
/* 低库存警示：加粗 + 下划线强调，不引入红色（spec 4.0 配色规则） */
.warn { font-weight: 600; text-decoration: underline; color: $color-ink; }
.restock { display: flex; align-items: center; gap: 16rpx; }
.qty {
  width: 120rpx; height: 64rpx; background: $color-bone; border-radius: 8rpx;
  text-align: center; font-size: 28rpx; color: $color-ink;
}
.ph { color: rgba(45, 45, 45, 0.4); }
.go { width: 120rpx; height: 64rpx; line-height: 64rpx; text-align: center; font-size: 26rpx; }

/* 建议卡：卡内条目用极淡分隔线 */
.tip-card { padding: 8rpx 24rpx; }
.tip { display: flex; gap: 16rpx; padding: 24rpx 0; align-items: baseline; font-size: 28rpx; }
.tip + .tip { border-top: 1rpx solid rgba(45, 45, 45, 0.08); }
.tip-dot { color: $color-coal; font-weight: 700; }
.tip-text { color: $color-ink; line-height: 1.6; }
</style>
```

- [ ] **Step 2: 提交**

```bash
git add app/pages/advice/advice.vue
git commit -m "feat(advice): 建议页补货/文案实现 + 简约 UI"
```

---

### Task 10: 全量测试 + 真机验收清单 + 离线打包指南

**Files:**
- Create: `docs/offline-packaging.md`

- [ ] **Step 1: 跑全部测试**

Run: `node tests/stats.test.js && node tests/checkout.test.js && node tests/advice.test.js`
Expected: 三个文件全部 `N passed, 0 failed`，exit code 0。任何一个失败先修复再继续。

- [ ] **Step 2: 写离线打包指南**

`docs/offline-packaging.md` 新建（内容要点，按 uni 官方文档 [Android 离线打包](https://nativesupport.dcloud.net.cn/AppDocs/usesdk/android.html) 展开）：

1. **安装 Android Studio**（需 3GB+ 磁盘）：装完在 SDK Manager 里确认 Android SDK Platform（API 30+）已装。
2. **下载离线 SDK**：uni 官网「SDK 下载 → App 离线 SDK」，选与 HBuilderX 版本一致的 Android 版；解压得到 `HBuilder-Integrate-AS` 工程。
3. **生成 App 资源**：HBuilderX → 发行 → 原生 App-本地打包 → 生成本地打包 App 资源；输出目录 `app/unpackage/resources/<appid>/`。
4. **配置离线工程**：
   - 拷资源到 `HBuilder-Integrate-AS/app/src/main/assets/apps/<appid>/www/`
   - `dcloud_control.xml` 的 `appid` 改为自己的 appid
   - `AndroidManifest.xml` 改包名（如 `com.tillsense.pos`）、应用名
   - `dcloud_properties.xml` 保持 SDK 默认
   - 替换 `app/src/main/res` 下图标
5. **出包**：Android Studio → Build → Build Bundle(s)/APK(s) → Build APK(s)；APK 在 `app/build/outputs/apk/`。
6. **安装**：`adb install -r xxx.apk` 或直接传手机点开安装。

- [ ] **Step 3: 附真机验收清单（写进同一文档末尾）**

```markdown
## 真机验收清单（每次出包前过一遍）

- [ ] 启动无报错（控制台看到「数据库就绪」）
- [ ] 新建商品：保存后出现在商品列表
- [ ] 扫已知条码 → 购物车出现商品且数量正确
- [ ] 重复扫同一商品 → 数量 +1
- [ ] 扫未知条码 → 跳建档页且条码预填
- [ ] 数量 − 到 0 → 行自动移除
- [ ] 购物车数量超库存 → 标红 + 结算拦截弹窗
- [ ] 结算（现金记账）→ 提示已结算、购物车清空
- [ ] 商品页库存 = 结算前库存 − 购买数量
- [ ] 统计页今日销售额/毛利/订单数/件数正确
- [ ] 建议页低库存商品出现且补货后立即刷新
- [ ] 商品删除（停售）→ 扫码扫不到、统计历史不受影响
```

- [ ] **Step 4: 最终提交**

```bash
git add docs/offline-packaging.md
git commit -m "docs: 离线打包指南与真机验收清单"
```

---

## Self-Review 结论

- **Spec 覆盖**：spec 4.0（Task 1）✓ 4.1（Task 6）✓ 4.2（Task 7）✓ 4.3（Task 8）✓ 4.4（Task 9）✓ 6.1/6.2（Task 3/4/6）✓ 6.3（Task 8 summarize 快照口径）✓ 6.4（Task 5/8/9）✓ 7 金额分位整算（money.js 已有 + 各 Task 引用）✓ 8 错误处理（各页面 catch + 事务回滚）✓ 9 离线打包（Task 10）✓ 10 测试（Task 2/3/5 + Task 10）✓
- **占位符扫描**：无 TBD/TODO。
- **类型一致性**：`buildSettleSqls(cart, payType, now)`、`transaction(sqls)`、`slowMovers(recentItems, products)`、`summarize(orders)`、`buildAdvice({lowStock, top, slow})` 各处调用签名一致；`$color-*`/`$radius`/`$line`/`$shadow` 令牌与 `.num`/`.card`/`.fade-up`/`.btn-ink`/`.btn-bone` 全局类在 Task 1 定义、后续 Task 引用一致；UI 全部按卡片式简约规范（spec 4.0）实现。
