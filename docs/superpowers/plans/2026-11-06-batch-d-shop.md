# 批次 D：小店场景扩展 实现计划（功能 29 / 30 / 31 / 13 / 16 / 14）

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 赊账本（29）、供应商记录（30）、预约订货（31）、保质期临期提醒（13）、分类货架（16）、批次进价展示（14）。

**Architecture:** 沿用批次 A/B/C 模式——SQL 生成下沉 `app/utils/*.js` 纯函数 Node 直测，页面只查询/组装/调 `transaction()`。两张新表 + products 四个迁移列。赊账单在结算事务内记账（`last_insert_rowid()` 取订单号，实现时以 checkout.js 现状为准调整）。esc 契约同 db.js。

**Tech Stack:** uni-app (Vue2 选项式) + plus.sqlite + Node 原生测试（无框架）。

---

## 数据结构

新表：
- `credit_ledger (id, customer TEXT NOT NULL, amount REAL NOT NULL, note TEXT, order_id INTEGER, status TEXT DEFAULT 'open', created_at INTEGER, settled_at INTEGER)` — 一次结算一行（部分还款简化为整行 settled，小店够用）
- `reservations (id, customer TEXT, phone TEXT, product_name TEXT NOT NULL, qty REAL DEFAULT 1, note TEXT, status TEXT DEFAULT 'open', created_at INTEGER, done_at INTEGER)`

products 迁移列（MIGRATIONS 追加 4 条）：`supplier TEXT`、`category TEXT`、`shelf_no TEXT`、`expire_date TEXT`（YYYY-MM-DD，空=不跟踪）

## 文件结构总览

- Modify: `app/utils/db.js` — 4 迁移列 + 2 新表
- Create: `app/utils/credit.js` — buildCreditCreateSqls / buildCreditSettleSqls
- Create: `app/utils/reservation.js` — buildReservationCreateSqls / buildReservationDoneSqls
- Modify: `app/utils/shelflife.js`（新建）— shelfStatus(product, today) → 'expired' | 'soon' | null（7 天临期线）
- Create: `app/pages/ledger/ledger.vue` — 赊账本（欠款列表/登记/收款）
- Create: `app/pages/reservations/reservations.vue` — 预约订货
- Create: `app/pages/suppliers/suppliers.vue` — 供应商进货汇总
- Modify: `app/pages/cashier/cashier.vue` — 赊账支付记赊账；工具区加赊账本/预约入口
- Modify: `app/pages/products/edit.vue` — 分类/货架号/供应商/到期日字段 + 最近进价（功能 14）
- Modify: `app/pages/products/products.vue` — 分类分组显示 + 卡片显示货架号/临期标
- Modify: `app/pages/advice/advice.vue` — 临期/过期提醒（功能 13）
- Modify: `app/pages/data/data.vue` — 导出商品补分类/货架/到期日/供应商列
- Modify: `app/pages.json` — 注册 3 个新页面
- Test: `tests/db.test.js`（扩充）、`tests/credit.test.js`、`tests/reservation.test.js`、`tests/shelflife.test.js`（新建）

---

### Task 1: 库结构（迁移列 + 两张新表）

**Files:** `app/utils/db.js`、`tests/db.test.js`

- [ ] db.test.js 追加：initDB 建 credit_ledger/reservations；ensureColumns 补 products 四列
- [ ] 实现（MIGRATIONS 4 条 + initDB 两张表）
- [ ] 绿 → Commit `feat(db): 赊账/预约表与商品分类/货架/供应商/到期日列（TDD）`

### Task 2: 赊账本（功能 29）

**Files:** `app/utils/credit.js`、`app/pages/cashier/cashier.vue`、`app/pages/ledger/ledger.vue`、`app/pages.json`、`tests/credit.test.js`

- [ ] 写失败测试：
  1. `buildCreditCreateSqls('张三', 35.5, '微', 12, now)` → INSERT credit_ledger（customer/amount/note/order_id/status='open'）+ op_log('赊账')；amount<=0 抛错；customer 空抛错
  2. `buildCreditSettleSqls(id, amount, now)` → UPDATE status='open' 条件置 'settled' + settled_at + op_log('收款')；amount<=0 抛错
  3. 单引号转义
- [ ] 实现 credit.js
- [ ] cashier.vue：支付方式选赊账时，确认结算弹输入客户名（showModal editable，必填），结算事务里结算 SQL 后追加赊账 SQL（order_id 用 checkout.js 现行取号方式；若当前实现无行内取号，则事务后查 `SELECT last_insert_rowid() AS id` 再单独记账并注释说明）
- [ ] cashier.vue 工具区加「赊账本」入口；ledger.vue：未还列表（按客户聚合金额 + 明细展开）+ 底部收款 sheet + 「登记欠款」按钮（无单手工记）；pages.json 注册
- [ ] 绿 → Commit `feat(credit): 赊账本记账与收款（TDD）`

### Task 3: 预约订货（功能 31）

**Files:** `app/utils/reservation.js`、`app/pages/reservations/reservations.vue`、`app/pages/cashier/cashier.vue`（入口）、`app/pages.json`、`tests/reservation.test.js`

- [ ] 写失败测试：create SQL（status='open'，customer/phone 可空，product_name 必填否则抛错）；done SQL（status 条件置 'done' + done_at）；转义
- [ ] 实现 reservation.js
- [ ] reservations.vue：待到货列表（商品/客户/电话/备注）+ 登记表单（页内卡片）+ 「已到货」按钮置 done；收银页工具区加入口；pages.json 注册
- [ ] 绿 → Commit `feat(reservation): 预约订货登记与到货标记（TDD）`

### Task 4: 供应商（功能 30）

**Files:** `app/pages/suppliers/suppliers.vue`、`app/pages/products/products.vue`（入库 sheet 加供应商输入）、`app/pages/products/edit.vue`（supplier 字段）、`app/pages.json`

- [ ] 入库 sheet 加「供应商」可选输入，purchase.js 的 buildPurchaseSqls 追加可选参数 supplier（写 purchases.supplier——需给 purchases 加迁移列 supplier TEXT，归入 Task 1）
- [ ] suppliers.vue：`SELECT supplier, COUNT(*) AS times, SUM(qty*cost) AS total FROM purchases WHERE supplier != '' GROUP BY supplier ORDER BY total DESC`；点开看该供应商最近进货明细；商品页加入口卡
- [ ] edit.vue 加供应商字段（保存进 products.supplier）
- [ ] Commit `feat(supplier): 供应商记录与进货汇总`

### Task 5: 保质期/临期提醒（功能 13）

**Files:** `app/utils/shelflife.js`、`app/pages/products/edit.vue`（到期日选择）、`app/pages/products/products.vue`（卡片临期标）、`app/pages/advice/advice.vue`（提醒）、`tests/shelflife.test.js`

- [ ] 写失败测试 `shelfStatus(product, today)`：
  1. expire_date 空 → null；已过期 → 'expired'；7 天内 → 'soon'；否则 null
  2. 边界：今天=到期日 → 'expired'；today+7=到期日 → 'soon'
- [ ] 实现 shelflife.js（字符串日期比较，按天）
- [ ] edit.vue：到期日期输入（原生 `picker mode=date`）；products.vue 卡片右上角小标（临期/过期）；advice.vue load() 查全量商品过滤出临期/过期，buildAdvice 加 `expiring: { expired: n, soon: n }`（advice.js 扩充 + 测试）
- [ ] 绿 → Commit `feat(shelflife): 到期日跟踪与临期提醒（TDD）`

### Task 6: 分类/货架号（功能 16）

**Files:** `app/pages/products/edit.vue`、`app/pages/products/products.vue`、`app/pages/data/data.vue`

- [ ] edit.vue 加「分类」「货架号」字段
- [ ] products.vue：有分类时按分类分组渲染（分组标题 + 卡片），无分类商品归「未分类」；卡片显示货架号小字；搜索同时匹配名称/条码/分类
- [ ] data.vue 导出商品列补：分类/货架号/到期日/供应商；导入不动（新列不参与 upsert）
- [ ] Commit `feat(category): 商品分类分组与货架号`

### Task 7: 批次进价展示（功能 14）+ 收尾

- [ ] edit.vue 底部「最近进价」：`SELECT qty, cost, created_at FROM purchases WHERE product_id = ? ORDER BY id DESC LIMIT 5`
- [ ] 全测试回归全绿
- [ ] Feature.md：13/14/16/29/30/31 标 ✅；批次进度行加批次 D
- [ ] docs/offline-packaging.md 追加批次 D 验收清单
- [ ] Commit `feat(batchcost)+docs: 批次进价展示与批次D收尾`

## 自查（writing-plans Self-Review）

- 覆盖：29（Task2）、30（Task4）、31（Task3）、13（Task5）、16（Task6）、14（Task7）✔
- 涉及 purchases.supplier 列须归 Task 1 统一迁移 ✔
- 赊账与结算的事务边界是唯一风险点：实现 Task 2 时先读 checkout.js confirmSettle 现状再定注入位置 ✔
- advice.js 扩充保持向后兼容（不传新字段行为不变）✔
- 全部金额分位整算；字符串日期比较避免时区坑 ✔
