import assert from 'node:assert'
import { readFileSync, readdirSync, statSync } from 'node:fs'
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
