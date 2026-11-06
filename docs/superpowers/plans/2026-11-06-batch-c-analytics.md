# 批次 C：经营分析深化 实现计划（功能 17 / 18 / 20 / 21 / 22 / 23 / 24）

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 深化经营分析：周结/月结与客单价（17）、商品毛利排行（18）、保本营业额（20）、日目标进度条（21）、建议规则扩充（22）、客单价/连带率（23）、利润模拟器（24）。

**Architecture:** 沿用批次 A/B 模式——统计/计算逻辑全部下沉 `app/utils/stats.js`（或 advice.js）纯函数 Node 直测，页面只查询/组装。新增 `settings` 键值表持久化「日目标」「每日固定开支」两个配置（key TEXT PRIMARY KEY, value TEXT）。统计口径与批次 B 一致：只计 `status='ok'` 订单 + refunds 冲减。

**Tech Stack:** uni-app (Vue2 选项式) + plus.sqlite + Node 原生测试（无框架）。

---

## 文件结构总览

- Modify: `app/utils/db.js` — 建 settings 表
- Modify: `app/utils/stats.js` — rangeSince 扩展本周/本月；新增 avgTicket / payBreakdown / profitRanking / breakEvenSales / dayProgress / profitSim
- Modify: `app/utils/advice.js` — buildAdvice 扩充保本/低毛利提醒
- Modify: `app/pages/stats/stats.vue` — tabs 加本周/本月；客单价/连带率卡；支付方式汇总卡；毛利排行 section；保本营业额卡（含设置）
- Modify: `app/pages/cashier/cashier.vue` — 顶部日目标进度条（含设置）
- Create: `app/pages/tools/simulator.vue` — 利润模拟器（入口在统计页）
- Modify: `app/pages.json` — 注册 simulator 页
- Test: `tests/stats.test.js`（扩充）、`tests/advice.test.js`（扩充）、`tests/db.test.js`（扩充）

**数据契约：** orders 行 `{ total, cost_total, item_count, pay_type, ... }`（status 已在 SQL 过滤）；order_items 行含 `product_id/name/price/cost/qty`；金额一律分位整算（money.js toCents/fromCents）。

---

### Task 1: settings 表（配置持久化基础）

**Files:** Modify `app/utils/db.js`、Test `tests/db.test.js`

- [ ] db.test.js 追加：initDB 生成 `CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT)`
- [ ] 实现：initDB 在 refunds 建表后追加 settings 建表（存 `daily_target`/`fixed_cost`，值为字符串化的数字）
- [ ] `node tests/db.test.js` 绿 → Commit `feat(db): settings 键值配置表（TDD）`

### Task 2: 周结/月结 + 客单价/连带率 + 支付方式汇总（功能 17/23）

**Files:** Modify `app/utils/stats.js`、Test `tests/stats.test.js`

- [ ] 写失败测试：
  1. `rangeSince('本周')` = 本周一 00:00（用固定 now 构造周三/周一两种日期断言；周一当天返回当天 00:00）
  2. `rangeSince('本月')` = 1 号 00:00
  3. `avgTicket(orders)` → `{ avgPrice, itemsPerOrder }`：orders `[{total:30, item_count:4},{total:10, item_count:2}]` → avgPrice 13.33（分位整算 1333.33→13.33）、itemsPerOrder 3
  4. `avgTicket([])` → `{ avgPrice: 0, itemsPerOrder: 0 }`
  5. `payBreakdown(orders)` → 按 pay_type 聚合 `[{ payType, count, total }]`，total 分位整算，降序按 total
- [ ] 实现：RANGES 加 `'本周': 'week', '本月': 'month'`（内部 type 分派：数字=近 N 日；week=周一；month=1 号）
- [ ] 测试绿 → Commit `feat(stats): 周结月结窗口与客单价/连带率/支付汇总（TDD）`

### Task 3: 统计页深化（17/23 UI）

**Files:** Modify `app/pages/stats/stats.vue`

- [ ] tabs 加 `'本周'`、`'本月'`（顺序：今日/本周/本月/近7日/近30日）
- [ ] 指标网格加两张卡：客单价（¥avgPrice）、连带率（件/单 itemsPerOrder，保留 1 位小数）
- [ ] 支付方式汇总卡（列表：现金 ¥x · n 单 …），空则隐藏
- [ ] load() 无需新查询（orders 已含 pay_type/item_count）
- [ ] Commit `feat(stats-ui): 周结月结/客单价/连带率/支付方式汇总`

### Task 4: 商品毛利排行（功能 18）

**Files:** Modify `app/utils/stats.js`、`app/pages/stats/stats.vue`、Test `tests/stats.test.js`

- [ ] 写失败测试 `profitRanking(items)`：items 行 `{product_id, name, price, cost, qty}`
  1. 按 product_id 聚合：`{ productId, name, qty, sales, cost, profit, margin }`（sales=Σprice*qty、profit=Σ(price-cost)*qty 分位整算、margin=profit/sales 保留 4 位小数；sales=0 时 margin=0）
  2. 返回按 profit 降序数组
  3. `pickLossMakers(rank, minQty=5)`：返回 `qty >= minQty && profit <= 0` 的行（"卖得多但不赚钱"）
- [ ] 实现 stats.js 两函数
- [ ] stats.vue 加「商品毛利排行」section：TOP5 毛利（名称/件数/毛利/毛利率）+ 「卖得多不赚钱」警示列表（有则显示，无则隐藏整个块）
- [ ] 测试绿 → Commit `feat(profit): 商品毛利排行与亏本畅销警示（TDD）`

### Task 5: 保本营业额参考（功能 20）

**Files:** Modify `app/utils/stats.js`、`app/pages/stats/stats.vue`、Test `tests/stats.test.js`

- [ ] 写失败测试 `breakEvenSales(fixedCost, sales, profit)`：
  1. fixedCost 200、sales 1000、profit 250 → 毛利率 0.25 → 返回 800
  2. sales<=0 或 margin<=0 → 返回 null（无法估算）
  3. fixedCost<=0 → 返回 null
- [ ] 实现 stats.js
- [ ] stats.vue「保本参考」卡：读 settings `fixed_cost`（无设置 → 显示"设置每日固定开支"按钮）；有设置 → 显示"今日需营业额 ¥x 才保本"，当前销售额 ≥ 保本额时显示"已达保本 ✓"
- [ ] 设置：uni.showModal({ editable: true }) 输数字，写 `INSERT OR REPLACE INTO settings (key, value) VALUES ('fixed_cost', ...)`（transaction 包裹）
- [ ] 测试绿 → Commit `feat(breakeven): 保本营业额参考与固定开支设置（TDD）`

### Task 6: 日目标进度条（功能 21）

**Files:** Modify `app/utils/stats.js`、`app/pages/cashier/cashier.vue`、Test `tests/stats.test.js`

- [ ] 写失败测试 `dayProgress(todaySales, target)`：
  1. sales 350、target 500 → `{ percent: 70, reached: false }`
  2. sales 600、target 500 → `{ percent: 100, reached: true }`（封顶 100）
  3. target<=0 → null（未设目标）
- [ ] 实现 stats.js
- [ ] cashier.vue masthead 下加进度条卡：onShow 读 settings `daily_target` 与今日销售额（`SELECT IFNULL(SUM(total),0) AS s FROM orders WHERE created_at >= 今日0点 AND status='ok'` + refunds 冲减可选，MVP 用 orders 即可——口径注释注明）；无目标不显示；长按卡设置目标（showModal editable）
- [ ] 进度条样式：纯色细条（$color-coal 填充 on $color-bone 底），达成分支文案"今日目标已达成 ✓"
- [ ] 测试绿 → Commit `feat(target): 收银页日目标进度条与目标设置（TDD）`

### Task 7: 建议规则扩充 + 利润模拟器（功能 22/24）

**Files:** Modify `app/utils/advice.js`、`app/pages/advice/advice.vue`（22）；Create `app/pages/tools/simulator.vue`、Modify `app/pages.json`、Modify `app/pages/stats/stats.vue`（入口）、Test `tests/advice.test.js`

- [ ] 写失败测试 buildAdvice 扩充（advice.test.js）：
  1. 传 `breakEven: { required: 800, sales: 350 }` → 产出一条"今日营业额 ¥350，距保本还差 ¥450"提醒
  2. sales >= required → 不产出该提醒（避免噪音）
  3. 传 `lossMakers: [{name, qty, profit}]` → 产出"卖得多不赚钱"提醒（最多列 2 个商品名）
- [ ] 实现 advice.js：buildAdvice 兼容新字段（不传不报错）
- [ ] advice.vue load()：查 settings fixed_cost，有则算 breakEven（复用 stats.js breakEvenSales + 当日 sales）；查 profitRanking(近7日 items) 的 lossMakers 传入
- [ ] 写失败测试 `profitSim(price, cost, monthlyFixed)`（stats.test.js）：
  1. price 3、cost 2、fixed 600 → `{ margin: 0.3333, marginPerUnit: 1, breakEvenQty: 600 }`
  2. price <= cost → 抛错"售价须大于进价"
  3. price<=0 / cost<0 / fixed<0 → 抛错
- [ ] 实现 stats.js profitSim（breakEvenQty = Math.ceil(fixed/marginPerUnit)）
- [ ] 新建 simulator.vue：三个输入（售价/进价/每月固定开支如房租摊到商品）→ 实时显示毛利率、每件毛利、保本销量；样式沿 cashier sheet-input 风格
- [ ] pages.json 注册 `pages/tools/simulator`（标题：利润计算器）；stats.vue 保本卡下加入口
- [ ] 测试绿 → Commit `feat(advice+sim): 建议规则扩充与利润模拟器（TDD）`

### Task 8: 收尾

- [ ] 全测试回归：`Get-ChildItem tests/*.test.js | ForEach-Object { node $_.FullName }` 全绿
- [ ] Feature.md：17/18/20/21/22/23/24 标 ✅（22 注明规则已扩充）；批次进度行加"批次 C 已完成"
- [ ] docs/offline-packaging.md 追加批次 C 验收清单
- [ ] Commit `docs: 批次C完成状态与验收清单`

## 自查（writing-plans Self-Review）

- 覆盖：17（Task2/3）、18（Task4）、20（Task5）、21（Task6）、22（Task7）、23（Task2/3）、24（Task7）✔
- 口径一致：统计页新增部分全部吃 `status='ok'` 的 orders/items（Task3/4 在 load() 已过滤，无需重复）；客单价基于冲减后 sales 更准——avgTicket 吃 orders 数组由页面传入已过滤行，Task2 纯函数不管 SQL ✔
- 无新权限/依赖；settings 值一律 String，页面 Number() 转换并校验 ✔
- 潜在坑：`本周` 周一为一周起点（getDay() 0=周日，需 (getDay()+6)%7 回退）；`rangeSince` 现有近 N 日测试不可回归 ✔
