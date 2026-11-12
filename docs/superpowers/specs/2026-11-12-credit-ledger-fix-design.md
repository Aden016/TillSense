# 赊账本功能修复与优化设计

日期：2026-11-12
状态：已确认（用户批准）

## 背景与目标

赊账本模块存在三个问题：

1. **模块重复**：[ledger.vue](../../app/pages/ledger/ledger.vue) 中"谁欠多少"（按客户聚合）与"未还明细"（逐条列表）展示同一批数据，信息割裂且冗余。
2. **手动登记冗余**：赊账记录本应来源于收银结算的自动记账，页面上仍保留"＋ 手工登记"入口（表单 + `confirmAdd` 提交逻辑）。
3. **营业额口径问题**：赊账销售在下单时即写入 `orders`（`pay_type='credit'`）并计入营业额，还款时营业额不再变化。用户要求"每笔还款完成后营业额实时、准确累加"，且不得重复计数。

**已确认的关键决策**：
- 营业额采用**现金口径（收付实现制）**：赊账下单时营业额不计入该笔，收款/还款时按收款时间计入。不重复计数。
- 合并后展示形态：**按客户分组、可展开**。
- 还款记录展示：展开客户时显示其**全部**已还清记录；已还清客户不出现在列表。
- 实现方案：**方案 A**——SQL 源头过滤 credit 订单 + `summarize` 扩展第三参数，三个统计消费点统一口径。

## 一、合并"谁欠多少"与"未还明细"

### 数据层（app/utils/credit.js）

新增纯函数 `groupCreditByCustomer(rows)`（可 Node 直测）：

- 入参：赊账记录行数组（含 `id, customer, amount, note, order_id, status, created_at, settled_at`）
- 出参：`[{ customer, openRows, settledRows, openTimes, openTotal }]`
- O(n) 单遍分组，按 `openTotal` 降序排列
- 空输入返回 `[]`

### 取数（ledger.vue `load()`）

两条查询合并为一条 SQL，一次拿到未还明细 + 有欠款客户的全部还款历史，无 N+1：

```sql
SELECT * FROM credit_ledger
WHERE status = 'open'
   OR customer IN (SELECT DISTINCT customer FROM credit_ledger WHERE status = 'open')
ORDER BY id DESC
```

### UI（ledger.vue 模板）

两个区块合并为一个列表，标题"欠款总览"：

- 一级行：客户名 + 未还笔数 + 欠款总额（默认收起）
- 点击展开：
  - 未还明细逐条列出：欠款时间、备注、金额、收款按钮（沿用现有 `settle(r)` 流程）
  - "已还清"小节：该客户全部已还清记录（金额 + 还款日期）
- 无任何未还欠款时显示"没有未还欠款"（保留现有空态）
- 已还清客户不单独出现在列表中

### 性能约束

- 单条 SQL 查询（SQLite 子查询过滤），前端 O(n) 分组，不引入循环查询
- credit_ledger 为小店规模数据量，无需新增索引

## 二、移除手动登记

在 [ledger.vue](../../app/pages/ledger/ledger.vue) 中删除：

- 模板：`＋ 手工登记` 入口、底部 sheet 表单（登记欠款弹层）
- 脚本：`showAdd / addName / addAmount / addNote` 数据字段、`openAdd()`、`confirmAdd()` 方法
- 样式：`sheet-input`、`sheet-title` 等页面特有样式

**保留** `buildCreditCreateSqls`（app/utils/credit.js）：收银结算的自动赊账记账（checkout.vue 结算成功后调用）仍依赖它，该路径不是"手动登记"。

**连带文案修正**（checkout.vue）：赊账记账失败的提示"赊账记账失败，请到赊账本手工登记"改为"赊账记账失败，请重试"（手工登记入口已移除，原引导不可达），保留 `console.error` 便于排查。

## 三、营业额现金口径改造

### 纯函数层（app/utils/stats.js）

`summarize` 签名扩展：

```js
summarize(orders, refunds = [], creditSettled = [])
// creditSettled: 窗口内已还款行 [{ amount, cost }]
```

计算规则：

- `sales = Σ非赊账订单总额 - 退款 + Σ还款额`
- `profit` 相应累加 `Σ(还款额 - 还款成本)`
- `orderCount / itemCount` 只统计非赊账订单
- 不传第三参时行为与现状完全一致（向后兼容）

### 三个统计消费点统一改取数

| 位置 | 改动 |
|---|---|
| app/pages/analytics/analytics.vue `load()` | 订单查询加 `AND pay_type != 'credit'`；新增窗口内还款查询（按 `settled_at` 过滤，LEFT JOIN orders 取 `IFNULL(o.cost_total, 0) AS cost`），传入 `summarize` |
| app/pages/cashier/cashier.vue `loadTarget()` | 今日营业额 SQL 排除 credit 订单，另加今日还款 SUM（按 `settled_at` 过滤），两值相加；今日订单数同步排除 credit |
| app/pages/advice/advice.vue | 今日订单查询同样排除 credit，并取今日还款传入 `summarize` |

还款取数 SQL 模板（analytics / advice）：

```sql
SELECT cl.amount, IFNULL(o.cost_total, 0) AS cost
FROM credit_ledger cl
LEFT JOIN orders o ON cl.order_id = o.id
WHERE cl.status = 'settled' AND cl.settled_at >= ${since}
```

### 一致性收益

analytics 的支付方式汇总（`payBreakdown`）、客单价（`avgTicket`）、商品毛利排行等均以过滤后的 orders 为输入，自动不含赊账单，无需单独修改。

### 边界处理

- 历史手工登记欠款（`order_id` 为 NULL）：还款时成本取 0（IFNULL），营业额累加还款额、毛利全额计入
- 还款按 `settled_at`（收款时间）落入统计窗口，与"收款时计入"口径一致
- 退款冲减逻辑不受影响（refunds 来自实际收款销售）
- 赊账收款不重复计入：赊账单在下单时已被排除
- 性能：还款查询按 `status + settled_at` 过滤，统计仍为 O(n) 单遍累加

## 四、测试与验证

### 单元测试（Node 直跑）

- tests/credit.test.js：新增 `groupCreditByCustomer` 用例——分组聚合正确、按 openTotal 降序、空输入返回 `[]`、open/settled 行正确归类
- tests/stats.test.js：新增 `summarize` 三参数用例——还款计入营业额与毛利、不传第三参行为不变、还款 cost 缺省为 0
- 修改页面相关的既有断言随实现同步更新

### 回归验证

全量测试通过后，按以下清单功能验证：

1. 合并列表按客户分组，一级行汇总、展开后未还明细与还款记录展示清晰完整
2. 全局搜索确认无"手工登记"入口残留（模板、脚本、样式）
3. 还款操作后：收银台"今日营业额"与经营分析页营业额实时、准确累加（按收款时间落入窗口）
4. 赊账下单自动记账、收款（`settle`）、订单列表、小票等原有功能不受影响

## 影响范围

| 文件 | 变更类型 |
|---|---|
| app/utils/credit.js | 新增 `groupCreditByCustomer` |
| app/utils/stats.js | `summarize` 扩展第三参数 |
| app/pages/ledger/ledger.vue | 合并两区块、删除手动登记 |
| app/pages/checkout/checkout.vue | 失败提示文案修正 |
| app/pages/analytics/analytics.vue | 取数 SQL + 传参 |
| app/pages/cashier/cashier.vue | 今日营业额 SQL |
| app/pages/advice/advice.vue | 今日取数 + 传参 |
| tests/credit.test.js、tests/stats.test.js | 新增/更新用例 |
