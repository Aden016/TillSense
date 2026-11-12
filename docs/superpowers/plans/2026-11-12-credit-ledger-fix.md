# 赊账本修复与优化实施计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 合并赊账本重复模块为"欠款总览"分组列表、移除手动登记入口、营业额改为现金口径（赊账单下单不计入、还款按收款时间计入）。

**Architecture:** 纯函数层（credit.js 分组函数、stats.js summarize 第三参数）+ SQL 源头过滤（三处统计消费点排除 credit 订单并累加窗口内还款）。页面层只做展示与传参。

**Tech Stack:** uni-app (Vue 2) + SQLite、Node 原生 assert 直测（`node tests/xxx.test.js`，无测试框架）。

**设计文档:** `docs/superpowers/specs/2026-11-12-credit-ledger-fix-design.md`

**测试运行方式:** 仓库根目录执行 `node tests/credit.test.js`（tests/package.json 为 `type: module`，app/utils 为 ESM）。

---

### Task 1: `groupCreditByCustomer` 纯函数（credit.js）

**Files:**
- Modify: `app/utils/credit.js`（新增导出函数）
- Test: `tests/credit.test.js`

- [ ] **Step 1: 写失败测试**

在 `tests/credit.test.js` 的 import 行追加导入，并在 `console.log(\`\n${passed} passed...\`)` 之前追加用例：

```js
import { buildCreditCreateSqls, buildCreditSettleSqls, groupCreditByCustomer } from '../app/utils/credit.js'
```

```js
// —— groupCreditByCustomer（赊账本页合并展示）——
await run('group：按客户分组，open/settled 正确归类', () => {
  const rows = [
    { id: 1, customer: '张三', amount: 10, status: 'open', created_at: 1, settled_at: null },
    { id: 2, customer: '张三', amount: 5, status: 'settled', created_at: 2, settled_at: 3 },
    { id: 3, customer: '李四', amount: 8, status: 'open', created_at: 4, settled_at: null }
  ]
  const g = groupCreditByCustomer(rows)
  assert.strictEqual(g.length, 2)
  const zs = g.find(x => x.customer === '张三')
  assert.strictEqual(zs.openTimes, 1)
  assert.strictEqual(zs.openTotal, 10)
  assert.strictEqual(zs.openRows.length, 1)
  assert.strictEqual(zs.settledRows.length, 1)
  assert.strictEqual(zs.settledRows[0].amount, 5)
})
await run('group：按未还总额降序', () => {
  const rows = [
    { id: 1, customer: '小欠', amount: 3, status: 'open', created_at: 1, settled_at: null },
    { id: 2, customer: '大欠', amount: 30, status: 'open', created_at: 2, settled_at: null }
  ]
  assert.deepStrictEqual(groupCreditByCustomer(rows).map(g => g.customer), ['大欠', '小欠'])
})
await run('group：金额分位整算无浮点误差', () => {
  const rows = [
    { id: 1, customer: '张三', amount: 10.1, status: 'open' },
    { id: 2, customer: '张三', amount: 20.2, status: 'open' }
  ]
  assert.strictEqual(groupCreditByCustomer(rows)[0].openTotal, 30.3)
})
await run('group：空输入返回空数组', () => {
  assert.deepStrictEqual(groupCreditByCustomer([]), [])
  assert.deepStrictEqual(groupCreditByCustomer(null), [])
})
```

- [ ] **Step 2: 运行测试确认失败**

Run: `node tests/credit.test.js`
Expected: FAIL，报错含 `groupCreditByCustomer is not a function`（或 undefined 导入）

- [ ] **Step 3: 最小实现**

在 `app/utils/credit.js` 顶部追加 money 导入，文件末尾追加函数：

```js
import { toCents, fromCents } from './money.js'
```

```js
/**
 * 按客户分组赊账记录（赊账本页"欠款总览"合并展示）
 * 入参为页面单条 SQL 取出的记录行；O(n) 单遍分组，按未还总额降序
 * @param {Array<{customer:string, amount:number, status:string}>} rows
 * @returns {Array<{customer:string, openRows:Array, settledRows:Array, openTimes:number, openTotal:number}>}
 */
export function groupCreditByCustomer(rows) {
  const map = new Map()
  for (const r of rows || []) {
    let g = map.get(r.customer)
    if (!g) {
      g = { customer: r.customer, openRows: [], settledRows: [], openTimes: 0, openTotalCents: 0 }
      map.set(r.customer, g)
    }
    if (r.status === 'open') {
      g.openRows.push(r)
      g.openTimes++
      g.openTotalCents += toCents(r.amount)
    } else {
      g.settledRows.push(r)
    }
  }
  return [...map.values()]
    .map(g => ({ ...g, openTotal: fromCents(g.openTotalCents), openTotalCents: undefined }))
    .sort((a, b) => toCents(b.openTotal) - toCents(a.openTotal))
}
```

注意：`{ ...g, openTotalCents: undefined }` 会把内部字段置为 undefined 但仍留在对象上；如需彻底去掉，用解构：

```js
return [...map.values()]
  .map(({ openTotalCents, ...rest }) => ({ ...rest, openTotal: fromCents(openTotalCents) }))
  .sort((a, b) => toCents(b.openTotal) - toCents(a.openTotal))
```

采用解构版本。

- [ ] **Step 4: 运行测试确认通过**

Run: `node tests/credit.test.js`
Expected: 全部 `ok -`，输出 `10 passed, 0 failed`（原 6 例 + 新 4 例）

- [ ] **Step 5: 提交**

```bash
git add app/utils/credit.js tests/credit.test.js
git commit -m "feat: 新增 groupCreditByCustomer 按客户分组赊账记录纯函数"
```

---

### Task 2: `summarize` 扩展第三参数（stats.js）

**Files:**
- Modify: `app/utils/stats.js:30-47`
- Test: `tests/stats.test.js`

- [ ] **Step 1: 写失败测试**

在 `tests/stats.test.js` 的 summarize 区块（负毛利用例之后）追加：

```js
await run('summarize：还款计入营业额与毛利（现金口径）', () => {
  const orders = [{ total: 100, cost_total: 60, item_count: 1 }]
  const creditSettled = [{ amount: 35.5, cost: 20 }]
  const s = summarize(orders, [], creditSettled)
  assert.strictEqual(s.sales, 135.5)   // 100 + 35.5
  assert.strictEqual(s.profit, 55.5)   // (100-60) + (35.5-20)
  assert.strictEqual(s.orderCount, 1)  // 还款不计订单数
  assert.strictEqual(s.itemCount, 1)
})
await run('summarize：还款 cost 缺省按 0（手工登记欠款无成本）', () => {
  const s = summarize([], [], [{ amount: 10, cost: null }])
  assert.strictEqual(s.sales, 10)
  assert.strictEqual(s.profit, 10)
})
await run('summarize：多笔还款累加', () => {
  const s = summarize([], [], [{ amount: 10, cost: 6 }, { amount: 5, cost: 3 }])
  assert.strictEqual(s.sales, 15)
  assert.strictEqual(s.profit, 6)
})
```

- [ ] **Step 2: 运行测试确认失败**

Run: `node tests/stats.test.js`
Expected: 新增 3 例 FAIL（第三参数被忽略，sales 为 0）

- [ ] **Step 3: 最小实现**

替换 `app/utils/stats.js` 的 `summarize` 函数：

```js
/** 时间范围内订单汇总：分位整算避免浮点误差；refunds 为窗口内单商品退货行（功能 7 报表冲减）；
 *  creditSettled 为窗口内已还款行 {amount, cost}（现金口径：赊账单下单不计入，还款按收款时间累入） */
export function summarize(orders, refunds = [], creditSettled = []) {
  let totalCents = 0, costCents = 0, itemCount = 0, refundCents = 0, refundCostCents = 0
  let creditSalesCents = 0, creditCostCents = 0
  for (const o of orders) {
    totalCents += toCents(o.total)
    costCents += toCents(o.cost_total)
    itemCount += o.item_count || 0
  }
  for (const r of refunds) {
    refundCents += toCents(r.amount)
    refundCostCents += toCents(r.cost)
  }
  for (const c of creditSettled || []) {
    creditSalesCents += toCents(c.amount)
    creditCostCents += toCents(c.cost)
  }
  return {
    sales: fromCents(totalCents - refundCents + creditSalesCents),
    profit: fromCents(totalCents - costCents - (refundCents - refundCostCents) + (creditSalesCents - creditCostCents)),
    orderCount: orders.length,
    itemCount
  }
}
```

- [ ] **Step 4: 运行测试确认通过**

Run: `node tests/stats.test.js`
Expected: 全部通过（含既有用例，向后兼容：不传第三参行为不变）

- [ ] **Step 5: 提交**

```bash
git add app/utils/stats.js tests/stats.test.js
git commit -m "feat: summarize 支持还款行第三参数（营业额现金口径）"
```

---

### Task 3: ledger.vue 合并模块 + 移除手动登记

**Files:**
- Modify: `app/pages/ledger/ledger.vue`（整文件重写，完整内容如下）

- [ ] **Step 1: 重写 ledger.vue 为以下完整内容**

```vue
<template>
  <view class="page">
    <view class="masthead">
      <text class="masthead-title">赊账本</text>
    </view>

    <!-- 欠款总览：按客户分组，一级行=汇总，展开=未还明细+还款记录 -->
    <view class="section">
      <view class="sec-head">
        <text class="sec-title">欠款总览</text>
      </view>
      <view v-if="groups.length" class="card list-card">
        <view v-for="g in groups" :key="g.customer" class="g-block">
          <view class="c-row" @click="toggle(g.customer)">
            <text class="c-arrow">{{ expanded[g.customer] ? '▾' : '▸' }}</text>
            <text class="c-name">{{ g.customer }}</text>
            <text class="c-sub num">{{ g.openTimes }} 笔</text>
            <text class="c-total num">¥{{ fmt(g.openTotal) }}</text>
          </view>
          <view v-if="expanded[g.customer]" class="g-detail">
            <view v-for="r in g.openRows" :key="r.id" class="r-row">
              <view class="r-left">
                <text class="r-name">未还<text v-if="r.note" class="r-note">（{{ r.note }}）</text></text>
                <text class="r-time">{{ fmtTime(r.created_at) }}</text>
              </view>
              <text class="r-amount num">¥{{ fmt(r.amount) }}</text>
              <text class="r-settle" @click.stop="settle(r)">收款</text>
            </view>
            <view v-if="g.settledRows.length" class="settled-block">
              <text class="settled-title">已还清</text>
              <view v-for="r in g.settledRows" :key="'s' + r.id" class="r-row">
                <view class="r-left">
                  <text class="r-name">还款</text>
                  <text class="r-time">{{ fmtTime(r.settled_at) }}</text>
                </view>
                <text class="r-amount num">¥{{ fmt(r.amount) }}</text>
              </view>
            </view>
          </view>
        </view>
      </view>
      <text v-else class="empty">没有未还欠款</text>
    </view>
    <pos-feedback />
  </view>
</template>

<script>
import { showModal, showToast } from '@/utils/feedback.js'
import { select, transaction } from '@/utils/db.js'
import { buildCreditSettleSqls, groupCreditByCustomer } from '@/utils/credit.js'
import { fmt } from '@/utils/money.js'

export default {
  data() {
    return {
      groups: [],
      expanded: {}
    }
  },
  onShow() {
    this.load()
  },
  methods: {
    fmt,
    fmtTime(ts) {
      if (!ts) return ''
      const d = new Date(ts)
      const p = n => String(n).padStart(2, '0')
      return `${d.getMonth() + 1}-${p(d.getDate())}`
    },
    async load() {
      try {
        // 单条 SQL：未还明细 + 有欠款客户的全部还款历史，前端 O(n) 分组
        const rows = await select(
          `SELECT id, customer, amount, note, order_id, status, created_at, settled_at FROM credit_ledger
           WHERE status = 'open'
              OR customer IN (SELECT DISTINCT customer FROM credit_ledger WHERE status = 'open')
           ORDER BY id DESC`
        )
        this.groups = groupCreditByCustomer(rows)
      } catch (e) {
        console.error('加载赊账失败', e)
      }
    },
    toggle(name) {
      this.expanded = { ...this.expanded, [name]: !this.expanded[name] }
    },
    settle(r) {
      showModal({
        title: '确认收款',
        content: `${r.customer} 还款 ¥${fmt(r.amount)}`,
        success: async m => {
          if (!m.confirm) return
          try {
            await transaction(buildCreditSettleSqls(r.id, r.amount, Date.now()))
            showToast({ title: '已收款', icon: 'success' })
            this.load()
          } catch (e) {
            console.error('收款失败', e)
            showToast({ title: e.message || '收款失败', icon: 'none' })
          }
        }
      })
    }
  }
}
</script>

<style lang="scss" scoped>
.section { margin-top: 32rpx; }
.sec-title { font-size: 28rpx; font-weight: 600; color: $color-ink; }
.sec-head { margin-bottom: 16rpx; }
.list-card { padding: 8rpx 24rpx; }

.g-block + .g-block { border-top: 1rpx solid rgba(45, 45, 45, 0.08); }
.c-row { display: flex; align-items: center; gap: 20rpx; padding: 24rpx 0; font-size: 28rpx; }
.c-arrow { color: rgba(45, 45, 45, 0.4); font-size: 24rpx; }
.c-name { flex: 1; color: $color-ink; font-weight: 600; }
.c-sub { color: rgba(45, 45, 45, 0.5); font-size: 24rpx; }
.c-total { font-weight: 700; color: $color-coal; }

.g-detail { padding-bottom: 12rpx; }
.r-row { display: flex; align-items: center; gap: 16rpx; padding: 20rpx 0; }
.r-row + .r-row { border-top: 1rpx solid rgba(45, 45, 45, 0.06); }
.r-left { flex: 1; display: flex; flex-direction: column; }
.r-name { font-size: 28rpx; color: $color-ink; }
.r-note { font-size: 24rpx; color: rgba(45, 45, 45, 0.5); font-weight: 400; }
.r-time { font-size: 22rpx; color: rgba(45, 45, 45, 0.4); margin-top: 4rpx; }
.r-amount { font-weight: 700; color: $color-coal; }
.r-settle {
  padding: 8rpx 24rpx; border-radius: 999rpx;
  background: $color-bone; font-size: 24rpx; color: $color-coal; font-weight: 600;
  transition: transform 120ms $ease-standard, background-color 120ms ease;
}
.r-settle:active { transform: scale(0.94); background: $press-bg; }

.settled-block { margin-top: 8rpx; padding-top: 4rpx; }
.settled-title { font-size: 22rpx; color: rgba(45, 45, 45, 0.4); font-weight: 600; }
.settled-block .r-name { color: rgba(45, 45, 45, 0.6); }
</style>
```

变更要点：删除"谁欠多少"独立区块与 `byCustomer`；删除 `＋ 手工登记` 链接、sheet 表单、`showAdd/addName/addAmount/addNote`、`openAdd()`、`confirmAdd()`、`buildCreditCreateSqls` 导入及 `.add-link/.sheet-input/.sheet-title` 样式；`load()` 改单条 SQL + `groupCreditByCustomer`。

- [ ] **Step 2: 全局检查无手动登记残留**

Run: 在 `app/` 目录 Grep `手工登记|手工登记欠款|openAdd|confirmAdd|showAdd`
Expected: 仅 `app/pages/checkout/checkout.vue:335` 的失败提示文案命中"手工登记"（Task 4 处理）；无 `openAdd/confirmAdd/showAdd` 残留

- [ ] **Step 3: 跑页面结构测试回归**

Run: `node tests/pages.test.js` 与 `node tests/ui.test.js`
Expected: PASS（页面注册与样式引用不受影响；如有断言失败按报错更新断言）

- [ ] **Step 4: 提交**

```bash
git add app/pages/ledger/ledger.vue
git commit -m "feat: 赊账本合并为欠款总览分组列表并移除手动登记入口"
```

---

### Task 4: checkout.vue 失败提示文案修正

**Files:**
- Modify: `app/pages/checkout/checkout.vue:335`

- [ ] **Step 1: 修改文案**

将（赊账记账失败分支）：

```js
showToast({ title: '赊账记账失败，请到赊账本手工登记', icon: 'none' })
```

改为：

```js
showToast({ title: '赊账记账失败，请重试', icon: 'none' })
```

（手工登记入口已移除，原引导不可达；`console.error` 保留便于排查。自动赊账记账路径 `buildCreditCreateSqls` 调用保持不变。）

- [ ] **Step 2: 确认全局无"手工登记"字样**

Run: 在 `app/` 目录 Grep `手工登记`
Expected: 0 命中

- [ ] **Step 3: 提交**

```bash
git add app/pages/checkout/checkout.vue
git commit -m "fix: 移除赊账记账失败提示中的手工登记引导文案"
```

---

### Task 5: analytics.vue 现金口径取数

**Files:**
- Modify: `app/pages/analytics/analytics.vue`（data 字段、computed、load 查询）

- [ ] **Step 1: data 增加字段**

`data()` 返回对象中（L176）：

```js
orders: [], items: [], refunds: [], products: [], top: [], slow: [],
```

改为：

```js
orders: [], items: [], refunds: [], creditSettled: [], products: [], top: [], slow: [],
```

- [ ] **Step 2: computed 传入第三参**

L191-193：

```js
summary() {
  return summarize(this.orders, this.refunds)
},
```

改为：

```js
summary() {
  return summarize(this.orders, this.refunds, this.creditSettled)
},
```

- [ ] **Step 3: load() 取数 SQL 改现金口径**

L359 订单查询加 `AND pay_type != 'credit'`：

```js
const orders = await select(`SELECT * FROM orders WHERE created_at >= ${since} AND status = 'ok' AND pay_type != 'credit' ORDER BY id DESC`)
```

在 `refunds` 查询之后（L372 后）新增窗口内还款查询：

```js
const creditSettled = await select(`SELECT cl.amount, IFNULL(o.cost_total, 0) AS cost
  FROM credit_ledger cl
  LEFT JOIN orders o ON cl.order_id = o.id
  WHERE cl.status = 'settled' AND cl.settled_at >= ${since}`)
```

对比口径同步（保持报表一致性）：
- L375 昨日订单数（仅计数，还款不构成订单，排除 credit 即可）：

```js
const yRows = await select(`SELECT COUNT(*) AS c FROM orders WHERE status = 'ok' AND pay_type != 'credit' AND created_at >= ${yStart} AND created_at < ${todayStart}`)
```

- L376 上周平均客单价（排除 credit，与 avgTicket 输入口径一致）：

```js
const lwRows = await select(`SELECT IFNULL(AVG(total), 0) AS a, COUNT(*) AS c FROM orders WHERE status = 'ok' AND pay_type != 'credit' AND created_at >= ${lwStart} AND created_at < ${lwEnd}`)
```

- L400 赋值区追加：

```js
this.creditSettled = creditSettled
```

（`items`/`refunds` 查询 JOIN orders 时也已天然受限——`items` 明细查询与 `refunds` 查询需同步加 `AND o.pay_type != 'credit'`：退货只可能来自实际收款订单，赊账单不产生退款流水；为口径严谨在两处 JOIN 条件追加过滤。）

具体修改：
- L360-367 items 查询 WHERE 子句改为 `WHERE o.created_at >= ${since} AND o.status = 'ok' AND o.pay_type != 'credit'`
- L370-372 refunds 查询 WHERE 子句改为 `WHERE r.created_at >= ${since} AND o.status = 'ok' AND o.pay_type != 'credit'`
- L377-384 lastSales 查询（商品最近销售时间，用于滞销判断）与 L386-396 catRows（品类销量）同样追加 `AND o.pay_type != 'credit'`

- [ ] **Step 4: 回归测试**

Run: `node tests/stats.test.js` 与 `node tests/advice.test.js`
Expected: PASS（纯函数行为已在 Task 2 覆盖；本任务为页面取数，无新增单测）

- [ ] **Step 5: 提交**

```bash
git add app/pages/analytics/analytics.vue
git commit -m "feat: 经营分析页营业额改现金口径（排除赊账单+累加还款）"
```

---

### Task 6: cashier.vue 今日营业额现金口径

**Files:**
- Modify: `app/pages/cashier/cashier.vue:250-264`（`loadTarget`）

- [ ] **Step 1: 修改 loadTarget**

原：

```js
const [rows, setting] = await Promise.all([
  select(`SELECT COUNT(*) AS c, IFNULL(SUM(total), 0) AS s FROM orders WHERE created_at >= ${since} AND status = 'ok'`),
  select(`SELECT value FROM settings WHERE key = 'daily_target'`)
])
this.todaySales = Number(rows[0] && rows[0].s) || 0
this.todayOrders = Number(rows[0] && rows[0].c) || 0
```

改为：

```js
const [rows, creditRows, setting] = await Promise.all([
  select(`SELECT COUNT(*) AS c, IFNULL(SUM(total), 0) AS s FROM orders WHERE created_at >= ${since} AND status = 'ok' AND pay_type != 'credit'`),
  select(`SELECT IFNULL(SUM(amount), 0) AS s FROM credit_ledger WHERE status = 'settled' AND settled_at >= ${since}`),
  select(`SELECT value FROM settings WHERE key = 'daily_target'`)
])
// 现金口径：非赊账订单销售额 + 今日收款（赊账还款按收款时间计入）
this.todaySales = (Number(rows[0] && rows[0].s) || 0) + (Number(creditRows[0] && creditRows[0].s) || 0)
this.todayOrders = Number(rows[0] && rows[0].c) || 0
```

- [ ] **Step 2: 回归测试**

Run: `node tests/stats.test.js`
Expected: PASS

- [ ] **Step 3: 提交**

```bash
git add app/pages/cashier/cashier.vue
git commit -m "feat: 收银台今日营业额改现金口径（排除赊账单+累加今日还款）"
```

---

### Task 7: advice.vue 现金口径取数

**Files:**
- Modify: `app/pages/advice/advice.vue:70-75`（Promise.all 与 summarize 调用）

- [ ] **Step 1: 修改查询与传参**

原（L70-75）：

```js
const [fixedRows, todayOrders, todayRefunds, detailItems] = await Promise.all([
  select(`SELECT value FROM settings WHERE key = 'fixed_cost'`),
  select(`SELECT total, cost_total, item_count FROM orders WHERE created_at >= ${rangeSince('今日')} AND status = 'ok'`),
  select(`SELECT r.amount, r.cost FROM refunds r
          JOIN orders o ON o.id = r.order_id
          WHERE r.created_at >= ${rangeSince('今日')} AND o.status = 'ok'`),
```

改为（订单排除 credit，新增今日还款查询）：

```js
const [fixedRows, todayOrders, todayRefunds, todayCredits, detailItems] = await Promise.all([
  select(`SELECT value FROM settings WHERE key = 'fixed_cost'`),
  select(`SELECT total, cost_total, item_count FROM orders WHERE created_at >= ${rangeSince('今日')} AND status = 'ok' AND pay_type != 'credit'`),
  select(`SELECT r.amount, r.cost FROM refunds r
          JOIN orders o ON o.id = r.order_id
          WHERE r.created_at >= ${rangeSince('今日')} AND o.status = 'ok' AND o.pay_type != 'credit'`),
  select(`SELECT cl.amount, IFNULL(o.cost_total, 0) AS cost
          FROM credit_ledger cl
          LEFT JOIN orders o ON cl.order_id = o.id
          WHERE cl.status = 'settled' AND cl.settled_at >= ${rangeSince('今日')}`),
```

（Promise.all 数组后续的 `detailItems` 查询保持不变，注意解构变量顺序与数组元素一一对应。）

L71 `summarize` 调用：

```js
const todaySummary = summarize(todayOrders, todayRefunds, todayCredits)
```

- [ ] **Step 2: 回归测试**

Run: `node tests/advice.test.js`
Expected: PASS（advice.test.js 直测 buildAdvice 纯函数，输入结构未变）

- [ ] **Step 3: 提交**

```bash
git add app/pages/advice/advice.vue
git commit -m "feat: 经营建议页保本口径同步现金口径（排除赊账单+累加今日还款）"
```

---

### Task 8: 全量回归 + 功能验证

**Files:** 无新增修改，验证任务

- [ ] **Step 1: 全量测试**

Run（仓库根目录，逐个执行）：

```bash
node tests/credit.test.js
node tests/stats.test.js
node tests/checkout.test.js
node tests/advice.test.js
node tests/seed.test.js
node tests/db.test.js
node tests/pages.test.js
node tests/ui.test.js
node tests/checkout.test.js
node tests/discount.test.js
node tests/refund.test.js
node tests/oplog.test.js
node tests/receipt.test.js
node tests/csv.test.js
node tests/purchase.test.js
node tests/reservation.test.js
node tests/shelflife.test.js
node tests/scalecode.test.js
node tests/feedback.test.js
node tests/fonts.test.js
```

Expected: 全部输出 `0 failed`，exit code 0

- [ ] **Step 2: 残留检查**

Run: 在 `app/` 目录 Grep `手工登记|openAdd|confirmAdd|showAdd|byCustomer`
Expected: 0 命中

- [ ] **Step 3: 功能验证清单（H5 运行 dev 环境人工核对）**

1. 赊账本页：按客户分组展示，一级行=客户名+笔数+总额；点击展开显示未还明细（时间/备注/金额/收款按钮）与"已还清"还款记录；收起/展开正常
2. 全局无"手工登记"入口；赊账本页除"欠款总览"外无重复区块
3. 收银结算选"赊账"支付 → 订单成立 → 到赊账本收款 → 收银台"今日营业额"立即增加该笔金额；经营分析页对应窗口营业额同步累加且不重复计数（赊账单本身未计入）
4. 现金/微信/支付宝订单营业额与改造前口径一致（回归）
5. 赊账下单、收款、订单列表、小票等原有功能正常

- [ ] **Step 4: 验证通过后最终提交（如有断言/文案微调）**

```bash
git add -A
git commit -m "test: 赊账本修复与优化全量回归通过"
```

---

## 自审记录

- **Spec 覆盖**：设计文档一/二/三/四节分别对应 Task 1+3、Task 3+4、Task 2+5+6+7、Task 8；无缺口。
- **占位符**：无 TBD/TODO；所有代码步骤含完整代码。
- **类型一致性**：`groupCreditByCustomer` 返回 `{customer, openRows, settledRows, openTimes, openTotal}` 与 Task 3 模板字段一致；`summarize(orders, refunds, creditSettled)` 第三参 `{amount, cost}` 与 Task 5/7 SQL 别名一致（`IFNULL(o.cost_total, 0) AS cost`）。
- **注意事项**：Task 5 中 lastSales/catRows 加 `pay_type != 'credit'` 过滤是 spec"一致性收益"的落实（滞销/品类判断不应把未收款赊账单算作已动销）；如评审认为超出范围可回退，不影响主口径。
