# 确认收款页订单明细卡片 实施计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 在确认收款页（`app/pages/checkout/checkout.vue`）支付方式区下方新增只读「订单明细」卡片，填充长屏机型底部留白，并让收银员结算前可核对商品。

**Architecture:** 纯前端单页改动。明细卡复用页内已有 `this.cart` 数据与 `lineCents`/`fromCents` 金额工具，样式全部走现有 `--pos-*` 设计令牌与全局基件（`pos-card`、`pos-sect-*`、`pos-thumb`、`pos-tag`、`pos-divider`），行布局对齐收银台 `.cart-item` 模式。不新增数据请求、不改业务函数。

**Tech Stack:** uni-app (Vue2 风格 options API) + SCSS 设计令牌；测试为 Node 原生 assert 静态断言脚本（`tests/ui.test.js`）。

**Spec:** `docs/superpowers/specs/2026-11-12-checkout-order-details-design.md`

---

### Task 1: 新增明细卡守护测试（先失败）

**Files:**
- Modify: `tests/ui.test.js`（在「结算页：找零/赊账/挂单/小票能力齐全」测试之后追加）

- [ ] **Step 1: 在 `tests/ui.test.js` 中追加失败测试**

在 `await run('结算页：找零/赊账/挂单/小票能力齐全', ...)` 这个测试块之后、`await run('经营页：...', ...)` 之前插入：

```js
await run('结算页：订单明细卡填充底部留白，行金额与购物车口径一致', () => {
  const vue = read('pages/checkout/checkout.vue')
  const template = templateOf(vue)
  // 卡片存在且头部显示件数（itemCount 为已有 computed）
  assert.ok(template.includes('订单明细'), '结算页缺少「订单明细」卡')
  assert.match(template, /订单明细[\s\S]{0,200}共 \{\{ itemCount \}\} 件/, '明细卡头部应显示「共 N 件」')
  // 明细行遍历购物车，行结构对齐收银台 cart-item 模式
  assert.match(template, /v-for="\(item, idx\) in cart"/, '明细行应遍历购物车')
  assert.match(template, /pos-thumb--none detail-thumb/, '无图商品应显示占位缩略图')
  // 行小计走 lineCents 口径（与收银台/结算落库一致）
  assert.match(template, /detail-amount[^>]*>¥\{\{ fmt\(fromCents\(lineCents\(item\)\)\) \}\}/, '行小计应使用 lineCents 口径')
  // 改价留痕标签（与收银台一致）
  assert.match(template, /item\.price !== item\.priceOrig[\s\S]{0,120}>改价</, '改价商品应显示「改价」标签')
  // 称重商品规格行：¥x/斤 × n斤
  assert.match(template, /unitType === 'weight'[\s\S]{0,80}/斤 × \{\{ item\.qty \}\}斤/, '称重商品规格应为「¥x/斤 × n斤」')
  // 卡片位置：赊账卡之后（.co-body 内容区末尾），填充吸底条上方留白
  const afterCredit = vue.slice(vue.indexOf(`payType === 'credit'`))
  assert.ok(afterCredit.includes('订单明细'), '订单明细卡应位于赊账卡之后（内容区末尾）')
})
```

- [ ] **Step 2: 运行测试确认失败**

Run: `node tests/ui.test.js`
Expected: 输出 `FAIL - 结算页：订单明细卡填充底部留白，行金额与购物车口径一致: 结算页缺少「订单明细」卡`，且其余测试保持 `ok`

---

### Task 2: 明细卡模板与方法（最小实现使测试通过）

**Files:**
- Modify: `app/pages/checkout/checkout.vue`（模板：赊账卡之后；脚本：methods 增补）

- [ ] **Step 1: 在模板中赊账卡之后插入明细卡**

定位锚点——赊账卡块结束（`</view>` 对应 `v-if="payType === 'credit'"` 的卡片）与内容区结束标签之间，即当前第 80–82 行：

```html
    </view>

    <!-- 吸底：应收 + 确认收款 -->
```

在赊账卡的 `</view>`（约第 80 行）之后、`.co-body` 的收尾 `</view>`（约第 82 行）之前插入：

```html
      <!-- 订单明细：确认前核对，填充吸底条上方留白 -->
      <view class="pos-card detail">
        <view class="pos-sect-head detail__head">
          <text class="pos-sect-title">订单明细</text>
          <text class="pos-sect-meta pos-num">共 {{ itemCount }} 件</text>
        </view>
        <scroll-view scroll-y class="detail__list">
          <template v-for="(item, idx) in cart" :key="item.barcode">
            <view class="pos-divider" v-if="idx > 0"></view>
            <view class="detail-row">
              <image v-if="item.image" class="pos-thumb detail-thumb" :src="item.image" mode="aspectFill" />
              <view v-else class="pos-thumb pos-thumb--none detail-thumb">
                <pos-icon name="package" :size="20" />
              </view>
              <view class="pos-grow">
                <view class="detail-name">
                  {{ item.name }}
                  <text v-if="item.price !== item.priceOrig" class="pos-tag pos-tag--neutral detail-mod">改价</text>
                </view>
                <view class="detail-spec pos-num">
                  <template v-if="item.unitType === 'weight'">¥{{ fmt(item.price) }}/斤 × {{ item.qty }}斤</template>
                  <template v-else>{{ specLine(item) }}</template>
                </view>
              </view>
              <view class="detail-amount pos-amount">¥{{ fmt(fromCents(lineCents(item))) }}</view>
            </view>
          </template>
        </scroll-view>
      </view>
```

- [ ] **Step 2: methods 增补 `lineCents` 暴露与 `specLine`**

`checkout.vue` 已 `import { buildSettleSqls, lineCents } from '@/utils/checkout.js'`，但 `lineCents` 目前只在 computed 中使用，模板不可见。在 methods 开头（现有 `fmt,` / `fromCents,` 处）改为：

```js
  methods: {
    fmt,
    fromCents,
    lineCents,
    /** 规格行文案，与收银台 specLine 同构：普通商品「规格 单位装 · ¥单价」 */
    specLine(item) {
      const spec = item.spec ? `${item.spec} ` : ''
      const unit = item.unit || '件'
      return `${spec}${unit}装 · ¥${fmt(item.price)}`
    },
```

- [ ] **Step 3: 运行测试确认通过**

Run: `node tests/ui.test.js`
Expected: 新增测试 `ok - 结算页：订单明细卡填充底部留白，行金额与购物车口径一致`，其余测试保持 `ok`（此时样式未写，仅静态断言，无样式依赖）

---

### Task 3: 明细卡样式（全部走现有设计令牌）

**Files:**
- Modify: `app/pages/checkout/checkout.vue` 的 `<style>` 段（`.credit` 样式块之后、`.co-foot` 之前插入）

- [ ] **Step 1: 插入明细卡样式**

在 `.credit { padding: 23rpx; }` / `.credit__input { margin-top: 12rpx; }` 之后、`.co-foot {` 之前插入：

```scss
.detail { padding: 25rpx 27rpx; }
.detail__head { margin-bottom: 8rpx; }
.detail__list { max-height: 480rpx; }
.detail-row { display: flex; align-items: center; gap: 17rpx; padding: 8rpx 0; min-height: 88rpx; }
.detail-thumb { width: 73rpx; height: 73rpx; border-radius: 12rpx; flex-shrink: 0; }
.detail-name {
  font-size: 27rpx; font-weight: 600; color: var(--pos-ink-900); line-height: 1.3;
  display: flex; align-items: center; gap: 8rpx;
}
.detail-mod { height: 30rpx; font-size: 17rpx; padding: 0 8rpx; }
.detail-spec { font-size: 19rpx; color: var(--pos-ink-400); line-height: 1.3; margin-top: 2rpx; }
.detail-amount { font-size: 27rpx; font-weight: 600; color: var(--pos-ink-900); flex-shrink: 0; }
```

风格对齐说明（实现者自查）：
- 行结构/尺寸与收银台 [cashier.vue](d:/Code/TillSense/app/pages/cashier/cashier.vue) `.cart-item`（`padding: 8rpx 23rpx; min-height: 88rpx; gap: 17rpx`）、`.cart-thumb`（`73rpx`）、`.cart-name`（`27rpx/600`）完全同构；明细卡内行去掉横向内边距，由卡片 `padding: 25rpx 27rpx` 统一承担。
- 色彩只用 `--pos-ink-900` / `--pos-ink-400` 令牌；改价标签复用全局 `pos-tag pos-tag--neutral`；分隔线复用全局 `pos-divider`。
- 不新增颜色/圆角/阴影，`box-shadow` 禁止硬编码（ui.test.js 已有全页守护断言）。

- [ ] **Step 2: 运行测试确认全绿**

Run: `node tests/ui.test.js`
Expected: 全部 `ok`，输出 `13 passed, 0 failed`（12 项原有 + 1 项新增）

---

### Task 4: 全量回归 + 提交

**Files:** 无新改动，验证与提交。

- [ ] **Step 1: 运行全部测试**

Run（PowerShell，逐个执行 tests 下所有测试脚本）:

```powershell
Get-ChildItem tests/*.test.js | ForEach-Object { node $_.FullName; if ($LASTEXITCODE -ne 0) { throw "FAIL: $($_.Name)" } }
```

Expected: 每个脚本最后输出 `... passed, 0 failed`（或无 FAIL 行），无脚本抛错退出

- [ ] **Step 2: 提交（工作区规则：每次改动一个 commit）**

```powershell
git add app/pages/checkout/checkout.vue tests/ui.test.js
git commit -m "feat: 确认收款页新增订单明细卡，填充底部留白并支持结算前核对"
```

---

## Self-Review 记录

1. **Spec 覆盖**：位置（赊账卡后）→ Task 2 Step 1；结构（头部/行/缩略图/改价标签/称重规格/行小计）→ Task 2 Step 1 + 测试断言一一对应；限高滚动 → Task 3 `.detail__list { max-height: 480rpx; }`；风格约束 → Task 3 及其自查清单；测试计划 3 条断言 → Task 1 全部落实；交付文件与 commit → Task 4。
2. **占位符扫描**：无 TBD/TODO，所有代码步骤给出完整代码。
3. **类型/命名一致性**：`lineCents`/`fromCents`/`fmt`/`itemCount`/`specLine` 均为 checkout.vue 或已导入工具中的现有名称；测试断言的正则与 Task 2 模板字符串逐字匹配（注意 `detail-amount[^>]*>¥\{\{ fmt\(fromCents\(lineCents\(item\)\)\) \}\}` 与模板中 `>¥{{ fmt(fromCents(lineCents(item))) }}</view>` 的空格一致）。
