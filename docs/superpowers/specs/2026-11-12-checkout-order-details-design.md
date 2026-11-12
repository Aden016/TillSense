# 确认收款页订单明细卡片 — 设计文档

日期：2026-11-12
状态：待用户审阅

## 背景与问题

确认收款页（`app/pages/checkout/checkout.vue`）内容很少（应收金额卡 + 4 个支付方式 + 可选的现金找零/赊账卡），在长屏机型上内容撑不满一屏，支付卡片区与吸底「确认收款」条之间露出大片页面背景空白。

## 目标

1. 消除底部留白：用有业务价值的内容填充空白区。
2. 补齐核对能力：收银员在按「确认收款」前能扫一眼本单商品明细（结算出错需当场返工，确认前核对收益最大）。

## 方案选择（已定）

- **A（采用）**：支付方式区下方新增「订单明细」只读卡片。
- B（否决）：flex 撑满布局分散留白 — 治标不治本。
- C（否决）：仅弱化留白观感 — 留白仍在。

## 设计

### 位置

`checkout.vue` 内容区 `.co-body` 末尾（现金找零卡 `v-if="payType === 'cash'"`、赊账卡 `v-if="payType === 'credit'"` 之后），`</view>`（co-body 结束）之前。

### 结构

```
pos-card.detail
├── 头部：pos-sect-title「订单明细」 + 右侧 pos-sect-meta「共 N 件」（N = itemCount）
└── 明细行（scroll-view scroll-y，max-height 约 480rpx）
    └── 每行（对齐收银台 cashier.vue 的 .cart-item 模式）
        ├── 缩略图：image（item.image）或 pos-thumb--none + package 图标占位
        ├── 左侧：商品名 + 改价小标签（item.price !== item.priceOrig 时，
        │          复用收银台的 pos-tag pos-tag--neutral 样式）
        │          下行规格：称重商品「¥x/斤 × n斤」；普通商品「规格 单位装 · ¥x」
        └── 右侧：行小计「¥xx」（lineCents(item) + fromCents 计算）
```

### 风格约束（必须符合现有风格）

- 全部使用现有设计令牌与全局基件：`pos-card`、`pos-sect-title`、`pos-sect-meta`、`pos-num`、`pos-amount`、`pos-thumb`、`pos-tag`、`pos-divider`，色彩用 `--pos-ink-*` / `--pos-line-soft` / `--pos-card` 等 CSS 变量。
- 卡片内边距对齐账单卡 `bill`（约 `25rpx 27rpx`）；行内边距、字号、缩略图尺寸对齐收银台 `.cart-item` / `.cart-thumb`（`padding: 8rpx 23rpx`、thumb `73rpx`）。
- 行间分隔复用 `pos-divider`。
- 不引入新颜色、新圆角、新阴影。

### 明确不做（YAGNI）

- 不显示合计行（吸底条与账单卡已有应收金额）。
- 不做增删改操作（明细只读，购物车编辑在收银台）。
- 不新增数据请求（数据源为页内已有 `this.cart`）。

### 数据与边界

- `this.cart` 由 `onLoad` 从 storage 读入；为空时已有重定向逻辑，卡片必有内容。
- 行小计口径与收银台一致：`lineCents`（称重按斤数 × 单价，普通按件数 × 单价）。
- 商品名超长处理与收银台一致（行内自然换行/规格行 ellipsis，不新增截断规则）。

## 测试计划

更新 `tests/ui.test.js`：

1. 断言明细卡渲染：明细行数与购物车条目数一致。
2. 断言行金额：普通商品 `数量 × 单价`、称重商品 `斤数 × 单价` 计算正确。
3. 断言改价标签：`price !== priceOrig` 的行出现「改价」标签。

## 交付

- 改动文件：`app/pages/checkout/checkout.vue`、`tests/ui.test.js`。
- 全部测试通过后创建 git commit。
