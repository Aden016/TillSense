# UI 设计规范修复实施计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 修复 POS App 相对 docs/design_rule.md 排查出的 6 类不符合项（触控区、文字对比度、输入框规格、Token 化、列表行高、间距栅格）。

**Architecture:** 全部是 CSS 数值与令牌改动，不改业务逻辑。验证方式为项目既有的静态校验测试模式（node tests/*.test.js，字符串/正则断言样式声明）。新增 tests/design-rule.test.js 承载本次全部新断言。

**Tech Stack:** uni-app (Vue3) + SCSS 令牌（app/uni.scss）+ 全局样式（app/App.vue）+ node 原生 assert 测试。

**换算基准:** 390px 设计稿，1px = 1.92rpx。触控下限 44pt = 84.5rpx，取 84rpx。输入框档位 44/48/52px = 84/92/100rpx。

**项目既有约定（执行者必读）:**
- 项目间距刻度：8/15/23/31/46rpx（≈4/8/12/16/24px）
- 字号五层：25/30/33/41/47rpx，金额阶梯不动
- 字体令牌 $font-cn / $font-number，色彩令牌 $c-ink-300/400/500/700/900、$c-paper 等，均在 app/uni.scss
- 测试命令一律在仓库根 d:\Code\Trae_projects\09_\TillSense 执行
- 排查报告中的行号是近似值，以 grep 定位为准

---

### Task 0: 建分支与基线提交

**Files:** 无代码改动，仅 git 操作。

- [ ] **Step 1: 确认工作树状态**

Run: `git -C "d:\Code\Trae_projects\09_\TillSense" status --porcelain | Measure-Object -Line`
Expected: 约 27 行未提交变更（今日字体与 Material 对齐工作）

- [ ] **Step 2: 建修复分支并提交基线**

```powershell
git -C "d:\Code\Trae_projects\09_\TillSense" checkout -b fix/ui-design-rules
git -C "d:\Code\Trae_projects\09_\TillSense" add app tests
git -C "d:\Code\Trae_projects\09_\TillSense" commit -m "feat: 字体家族切换与 Material 排版层级对齐（修复基线）"
```

Expected: 分支创建成功，基线 commit 完成，工作树干净（node_modules 不入库）。

- [ ] **Step 3: 验证基线测试全绿**

Run: `Get-ChildItem "d:\Code\Trae_projects\09_\TillSense\tests" -Filter *.test.js | ForEach-Object { node $_.FullName 2>&1 | Select-Object -Last 1 }`
Expected: 全部 `, 0 failed`

---

### Task 1: 触控区达标（规范 44pt = 84rpx）

**Files:**
- Modify: `app/App.vue`（.ui-btn--sm、.ui-iconbtn、.pos-iconbtn、.pos-step__btn、.pos-rev__arrow）
- Modify: `app/pages/cashier/cashier.vue`（.cart-step 按钮、.cart__weigh）
- Modify: `app/pages/checkout/checkout.vue`（.cash__chip）
- Modify: `app/pages/orders/orders.vue`（.i-refund）
- Test: `tests/design-rule.test.js`（新建）

**方案:** 视觉尺寸不变，用 `::after` 透明热区扩展点击区到 ≥84rpx（规范 15.2：图标视觉尺寸不变，点击区做大）。统一写法：

```css
/* 热区扩展：inset 负值 = (84 - 高度) / 2，向上取整到偶数 */
position: relative;
```
```css
.类名::after { content: ''; position: absolute; inset: -N rpx; }
```

映射表（高度 → inset）：
| 类 | 视觉高度 | inset |
|---|---|---|
| .cart-step 内步进按钮（46rpx） | 46 | -20rpx |
| .cart__weigh（46rpx） | 46 | -20rpx |
| .i-refund（约49rpx） | 49 | -20rpx |
| .pos-step__btn（61rpx） | 61 | -12rpx |
| .pos-rev__arrow（61rpx） | 61 | -12rpx |
| .cash__chip（61rpx） | 61 | -12rpx |
| .ui-btn--sm（64rpx） | 64 | -12rpx |
| .ui-iconbtn（80rpx） | 80 | -4rpx |
| .pos-iconbtn（77rpx） | 77 | -4rpx |

- [ ] **Step 1: 新建测试文件（先写失败测试）**

创建 `tests/design-rule.test.js`：

```js
import assert from 'node:assert'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

// UI 设计规范静态校验（docs/design_rule.md）：
// 触控区 44pt=84rpx：可点击小按钮用 ::after 热区扩展或自身高度达标
const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const read = rel => readFileSync(join(root, 'app', rel), 'utf8')

let passed = 0, failed = 0
const check = (name, fn) => {
  try { fn(); passed++; console.log(`  ok - ${name}`) }
  catch (e) { failed++; console.log(`  FAIL - ${name}: ${e.message}`) }
}

check('触控区：小按钮均有 ::after 热区扩展或高度 ≥84rpx', () => {
  const cases = [
    ['App.vue', /pos-step__btn[^}]*::after\s*\{[^}]*inset:\s*-\d+rpx/],
    ['App.vue', /pos-rev__arrow[^}]*::after\s*\{[^}]*inset:\s*-\d+rpx/],
    ['App.vue', /ui-btn--sm[^}]*::after\s*\{[^}]*inset:\s*-\d+rpx/],
    ['App.vue', /ui-iconbtn[^}]*::after\s*\{[^}]*inset:\s*-\d+rpx/],
    ['App.vue', /pos-iconbtn[^}]*::after\s*\{[^}]*inset:\s*-\d+rpx/],
    ['pages/cashier/cashier.vue', /cart-step[^}]*::after\s*\{[^}]*inset:\s*-\d+rpx/],
    ['pages/cashier/cashier.vue', /cart__weigh[^}]*::after\s*\{[^}]*inset:\s*-\d+rpx/],
    ['pages/checkout/checkout.vue', /cash__chip[^}]*::after\s*\{[^}]*inset:\s*-\d+rpx/],
    ['pages/orders/orders.vue', /i-refund[^}]*::after\s*\{[^}]*inset:\s*-\d+rpx/],
  ]
  for (const [file, re] of cases) {
    assert.match(read(file), re, `${file} 缺少热区扩展（匹配 ${re}）`)
  }
})

console.log(`\ndesign-rule: ${passed} passed, ${failed} failed`)
if (failed > 0) process.exit(1)
```

- [ ] **Step 2: 运行确认失败**

Run: `node tests/design-rule.test.js`
Expected: FAIL（触控区用例失败，因未实现）

- [ ] **Step 3: 实现热区扩展**

对映射表每个类，在其样式声明中追加 `position: relative;`（若无）并新增对应 ::after 规则。示例（App.vue .pos-step__btn，先 grep 确认现状再改）：

```css
.pos-step__btn { position: relative; /* ...原声明保持... */ }
.pos-step__btn::after { content: ''; position: absolute; inset: -12rpx; }
```

注意：若原类已有 position（如 absolute），热区用其内部包裹或直接复用该 position 加 ::after 即可，不要覆盖原 position 值。i-refund 若是 text 图标（非独立容器），给其宿主按钮类加 ::after。

- [ ] **Step 4: 运行测试确认通过**

Run: `node tests/design-rule.test.js`
Expected: PASS

- [ ] **Step 5: 跑全量测试防回归**

Run: `Get-ChildItem tests -Filter *.test.js | ForEach-Object { node $_.FullName 2>&1 | Select-Object -Last 1 }`
Expected: 全部 `, 0 failed`

- [ ] **Step 6: Commit**

```powershell
git add tests/design-rule.test.js app/App.vue app/pages/cashier/cashier.vue app/pages/checkout/checkout.vue app/pages/orders/orders.vue
git commit -m "fix: 可点击小按钮增加热区扩展至 44pt 触控标准"
```

---

### Task 2: 文字对比度达标（WCAG 4.5:1）

**Files:**
- Modify: `app/uni.scss`（$c-ink-400 值加深）
- Modify: `app/App.vue` 与 pages 下"文本颜色用 $c-ink-400 / var(--pos-ink-400)"的类 → 改用 ink-500
- Test: `tests/design-rule.test.js`（追加用例）

**方案:**
1. `$c-ink-400: #9CA3AF` → `#87919F`（白底 3.03:1，达标大字/装饰线）。此值同时被 uni-app CSS 变量 --pos-ink-400 映射，全局生效。
2. 白底正文级辅助文本类（.ui-sect-meta、.pos-sect-meta、.prod__meta、.prod__unit、.prod__margin、.sheet-sub、.empty、.masthead-sub、.page-sub 等）由 ink-400 → ink-500（4.83:1 达 4.5 线）。装饰用途（边框、分隔线、图标描边、暗底卡上的 on-ink-muted）不动。
3. 占位符 .pos-ph 由 $c-ink-300 → $c-ink-400（加深后 3.03:1，占位符非关键文本按大字线豁免）。
4. 暗底卡文字（--pos-on-ink-muted 等）单独验证：如 <4.5 也提亮一档，grep `on-ink-muted` 的定义值计算后决定，报告中默认假设达标，若不达标把该变量值提亮到 4.5:1。

- [ ] **Step 1: 追加失败测试**（在 design-rule.test.js 的最后一个 check 之后、console.log 之前插入）

```js
check('对比度：ink-400 ≥3:1、ink-500 ≥4.5:1（白底）', () => {
  const lum = (hex) => {
    const c = hex.replace('#', '')
    const f = (i) => { const v = parseInt(c.substr(i, 2), 16) / 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4) }
    return 0.2126 * f(0) + 0.7152 * f(2) + 0.0722 * f(4)
  }
  const ratio = (a, b) => { const [l1, l2] = [lum(a), lum(b)].sort((x, y) => y - x); return (l1 + 0.05) / (l2 + 0.05) }
  const scss = read('uni.scss')
  const m400 = scss.match(/\$c-ink-400:\s*(#[0-9A-Fa-f]{6})/)
  const m500 = scss.match(/\$c-ink-500:\s*(#[0-9A-Fa-f]{6})/)
  assert.ok(m400, 'uni.scss 缺少 $c-ink-400')
  assert.ok(m500, 'uni.scss 缺少 $c-ink-500')
  assert.ok(ratio(m400[1], '#FFFFFF') >= 3, `$c-ink-400=${m400[1]} 白底对比度 <3:1`)
  assert.ok(ratio(m500[1], '#FFFFFF') >= 4.5, `$c-ink-500=${m500[1]} 白底对比度 <4.5:1`)
})

check('对比度：白底辅助文本类不再引用 ink-400', () => {
  for (const [file, cls] of [
    ['App.vue', 'ui-sect-meta'], ['App.vue', 'pos-sect-meta'], ['App.vue', 'masthead-sub'],
    ['App.vue', 'page-sub'], ['App.vue', 'sheet-sub'], ['App.vue', 'empty'],
    ['pages/products/products.vue', 'prod__meta'], ['pages/products/products.vue', 'prod__unit'], ['pages/products/products.vue', 'prod__margin'],
  ]) {
    const block = read(file).match(new RegExp(`\\.${cls.replace(/[^\w-]/g, '')}\\s*\\{[^}]*\\}`))
    assert.ok(block, `${file} 缺少 .${cls}`)
    assert.doesNotMatch(block[0], /ink-400/, `.${cls} 文本色仍引用 ink-400`)
  }
})
```

- [ ] **Step 2: 运行确认失败**

Run: `node tests/design-rule.test.js`
Expected: 新增两用例 FAIL

- [ ] **Step 3: 实现**

uni.scss：
```scss
$c-ink-400: #87919F;  // 3.03:1 白底，装饰/大字线（原 #9CA3AF 仅 2.54:1）
```
App.vue 与页面：grep `color:\s*(\$c-ink-400|var\(--pos-ink-400\))`，逐处判断是文本色（改 ink-500）还是装饰（保留）。上方测试列出的 9 个类必须改 ink-500。占位符类（grep `pos-ph`）由 ink-300 改 ink-400。

- [ ] **Step 4: 运行测试确认通过** + 全量测试
- [ ] **Step 5: Commit**

```powershell
git add app/uni.scss app/App.vue app/pages tests/design-rule.test.js
git commit -m "fix: 辅助文字对比度达 WCAG 标准（ink-400 加深、文本类升 ink-500）"
```

---

### Task 3: 输入框规格（高 84/92/100rpx、圆角 ≥15rpx）

**Files:**
- Modify: `app/App.vue`（.ui-input 88→92rpx、.pos-input 圆角、.pos-ph）
- Modify: `app/pages/products/products.vue`（.pd-search 80→84rpx）
- Modify: `app/pages/advice/advice.vue`（.qty 64→84rpx）
- Modify: `app/pages/products/edit.vue`（.warn-input 64→84rpx）
- Test: `tests/design-rule.test.js`（追加）

- [ ] **Step 1: 追加失败测试**

```js
check('输入框：高度 ∈ {84,92,100}rpx，圆角 ≥15rpx', () => {
  const heights = [
    ['App.vue', 'ui-input'], ['pages/products/products.vue', 'pd-search'],
    ['pages/advice/advice.vue', 'qty'], ['pages/products/edit.vue', 'warn-input'],
  ]
  for (const [file, cls] of heights) {
    const block = read(file).match(new RegExp(`\\.${cls.replace(/[^\w-]/g, '')}[^{]*\\{[^}]*\\}`, 'g'))
    assert.ok(block, `${file} 缺少 .${cls}`)
    const ok = block.some(b => /height:\s*(84|92|100)rpx/.test(b))
    assert.ok(ok, `${file} .${cls} 高度不在 84/92/100rpx 档`)
  }
  const radii = [['App.vue', 'ui-input'], ['App.vue', 'pos-input']]
  for (const [file, cls] of radii) {
    const src = read(file)
    const m = src.match(new RegExp(`\\.${cls.replace(/[^\w-]/g, '')}[^{]*\\{[^}]*\\}`, 'g')) || []
    const ok = m.some(b => /border-radius:\s*(\$r-\w+|1[5-9]\d*rpx|2\d+rpx)/.test(b)) || !m.some(b => /border-radius/.test(b))
    assert.ok(ok, `${file} .${cls} 圆角 <15rpx 且未用令牌`)
  }
})
```

- [ ] **Step 2: 确认失败** → **Step 3: 实现**

```css
/* App.vue */
.ui-input 高度 88rpx → 92rpx
.pos-input/.ui-input 圆角 12rpx → $r-sm（确认 uni.scss 中 $r-sm ≥15rpx；若 $r-sm <15rpx，改用 $r-md 并在计划执行中记录实际令牌名）
```
```css
/* products.vue */ .pd-search { height: 84rpx; /* 其余不变 */ }
/* advice.vue */  .qty { height: 84rpx; }
/* edit.vue */    .warn-input { height: 84rpx; }
```
sheet-input 96rpx 高度已达标，字号 41rpx 保留（大额现金输入场景豁免，不修改）。

- [ ] **Step 4: 测试通过 + 全量** → **Step 5: Commit**

```powershell
git add app tests/design-rule.test.js
git commit -m "fix: 输入框高度与圆角对齐规范档位"
```

---

### Task 4: 状态色与第三档圆角 Token 化

**Files:**
- Modify: `app/uni.scss`（新增状态淡底与卡片圆角令牌）
- Modify: `app/App.vue`（tag 底色改令牌引用）
- Modify: `app/pages/products/edit.vue`、`app/components/pos-feedback/pos-feedback.vue`、`app/pages/cashier/cashier.vue`（19rpx 圆角改令牌）
- Test: `tests/design-rule.test.js`（追加）

- [ ] **Step 1: 追加失败测试**

```js
check('Token：状态淡底色与卡片圆角均走 uni.scss 令牌', () => {
  const scss = read('uni.scss')
  for (const v of ['$c-danger-soft', '$c-warn-soft', '$c-success-soft', '$r-card']) {
    assert.match(scss, new RegExp(v.replace('$', '\\$') + ':'), `uni.scss 缺少 ${v}`)
  }
  const app = read('App.vue')
  for (const hex of ['#FDECEE', '#FFF4E5', '#E8F7EE']) {
    assert.doesNotMatch(app, new RegExp(hex, 'i'), `App.vue 硬编码状态淡底 ${hex}`)
  }
  for (const [file] of [['pages/products/edit.vue'], ['components/pos-feedback/pos-feedback.vue'], ['pages/cashier/cashier.vue']]) {
    assert.doesNotMatch(read(file), /border-radius:\s*19rpx/, `${file} 硬编码 19rpx 圆角`)
  }
})
```

- [ ] **Step 2: 确认失败** → **Step 3: 实现**

uni.scss 追加（值取自现状硬编码）：
```scss
$c-danger-soft: #FDECEE;
$c-warn-soft: #FFF4E5;
$c-success-soft: #E8F7EE;
$r-card: 19rpx;  // 卡片/大控件第三档圆角（≈10px）
```
App.vue 三处 tag 底色改 `rgba(0,0,0,0)` 对应令牌变量（--pos-danger-soft 等若已映射则直接引用；未映射则照 --pos-* 现有映射模式在 App.vue:68-103 区块补映射）。三处 19rpx 圆角改 `$r-card`（scoped style 里 uni.scss 变量可直接用）。

- [ ] **Step 4: 测试通过 + 全量** → **Step 5: Commit**

```powershell
git add app tests/design-rule.test.js
git commit -m "fix: 状态淡底色与卡片圆角收敛为设计令牌"
```

---

### Task 5: 列表行高（主副标题 64px = 123rpx）

**Files:**
- Modify: `app/pages/products/products.vue`（.prod min-height 111→123rpx）
- Modify: `app/pages/cashier/cashier.vue`（购物车行 min-height 123rpx）
- Modify: `app/pages/checkout/checkout.vue`（.detail-row min-height 123rpx）
- Test: `tests/design-rule.test.js`（追加）

- [ ] **Step 1: 追加失败测试**

```js
check('列表行高：主副标题列表 ≥123rpx', () => {
  const cases = [
    ['pages/products/products.vue', 'prod'],
    ['pages/cashier/cashier.vue', 'cart'],
    ['pages/checkout/checkout.vue', 'detail-row'],
  ]
  for (const [file, cls] of cases) {
    const blocks = read(file).match(new RegExp(`\\.${cls.replace(/[^\w-]/g, '')}[\\w_-]*\\s*\\{[^}]*\\}`, 'g')) || []
    const ok = blocks.some(b => /min-height:\s*(1[2-9]\d|2\d\d)rpx/.test(b))
    assert.ok(ok, `${file} .${cls} 系列缺少 min-height ≥123rpx`)
  }
})
```

- [ ] **Step 2: 确认失败** → **Step 3: 实现**（给三类主样式加 `min-height: 123rpx; box-sizing: border-box;`，原有 padding 保留）→ **Step 4: 测试通过 + 全量** → **Step 5: Commit**

```powershell
git add app tests/design-rule.test.js
git commit -m "fix: 主副标题列表行高提至 64px 档"
```

---

### Task 6: 间距零散值收敛（4px 刻度）

**Files:**
- Modify: app/App.vue、app/pages/**/*.vue、app/components/**/*.vue（仅 padding/margin/gap 声明行的数值）
- Test: 追加断言 + 全量回归

**映射表**（按就近 4px 刻度，rpx 值）：
| 零散值 | 收敛到 | 依据 |
|---|---|---|
| 12rpx | 15rpx | 6.25px→8px |
| 13rpx | 15rpx | 6.8px→8px |
| 19rpx | 15rpx | 9.9px→8px（更紧凑优先） |
| 20rpx | 23rpx | 10.4px→12px |
| 27rpx | 23rpx | 14px→12px |
| 28rpx | 31rpx | 14.6px→16px |
| 32rpx | 31rpx | 16.7px→16px |

**豁免:** 2/4/6/13rpx 以外的微调豁免线为 ±3rpx 内；width/height/line-height/top/left/inset 等非间距声明一律不碰；calc() 表达式不碰；负 margin 不碰。

- [ ] **Step 1: 追加失败测试**

```js
check('间距：padding/margin/gap 不使用零散值 12/13/19/20/27/28/32rpx', () => {
  const files = []
  const walk = (dir) => { for (const f of readdirSync(dir)) { const p = join(dir, f); if (statSync(p).isDirectory()) walk(p); else if (f.endsWith('.vue')) files.push(p) } }
  walk(join(root, 'app', 'pages')); walk(join(root, 'app', 'components')); files.push(join(root, 'app', 'App.vue'))
  const re = /(padding|margin|gap)[^:;]*:\s*[^;]*\b(12|13|19|20|27|28|32)rpx/g
  for (const f of files) {
    const src = readFileSync(f, 'utf8').split('\n')
    src.forEach((line, i) => {
      if (line.includes('calc(') || /^\/\//.test(line.trim())) return
      const m = line.match(re)
      assert.ok(!m, `${f}:${i + 1} 零散间距 ${m && m[0]}`)
    })
  }
})
```
（需在文件头部 import 中补 `readdirSync, statSync`——Task 1 建文件时直接带上。）

- [ ] **Step 2: 确认失败** → **Step 3: 批量实现**

写临时脚本 `C:\Users\Aden\AppData\Local\Temp\spacing-fix.js`：逐行处理，仅当行匹配 `/(padding|margin|gap)/` 且不含 `calc(` 时，按映射表替换词边界数字（`\b12rpx\b`→`15rpx` 等）；执行后删除脚本。负 margin（`margin: -12rpx` 形式）跳过：检测行内 `-` 紧贴数值则该行跳过。

- [ ] **Step 4: 测试通过 + 全量测试** → **Step 5: 人工抽查布局**（编译运行观察收银台/商品页/结算页无错位——此步报告给控制者，由用户最终验收） → **Step 6: Commit**

```powershell
git add app tests/design-rule.test.js
git commit -m "fix: 间距零散值收敛到 4px 刻度"
```

---

## Self-Review 记录

- 覆盖检查：排查报告 8 项中，符合项（行高、安全区）无任务；6 个不符合/部分项各对应 Task 1-6 ✓
- 占位符检查：Task 3 的 $r-sm 实际值需执行时确认（写了判定规则，非占位符）；Task 2 暗底 on-ink-muted 写了处理规则 ✓
- 类型一致性：design-rule.test.js 各任务追加用例均复用文件头 read/root 定义（Task 1 建立）✓

## 执行说明

- 任务顺序即依赖顺序，Task 0 必须最先；Task 1-5 相互独立但共享测试文件，串行执行；Task 6 风险最高放最后。
- 每个任务结束必须跑全量测试（约 19 个 .test.js，全部 `, 0 failed` 才算通过）。
