import assert from 'node:assert'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

// UI 设计规范静态校验（docs/design_rule.md）：
// 触控区 44pt=84rpx：可点击小按钮用 ::after 热区扩展或自身高度达标。
// 局限说明：静态校验只能确认样式声明存在且取值正确，
// 覆盖不了运行时行为（如容器 overflow:hidden 裁剪 ::after 命中区、
// 相邻元素热区重叠导致的误触），此类问题需设计评审与真机验证补充。
const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const read = rel => readFileSync(join(root, 'app', rel), 'utf8')

let passed = 0, failed = 0
const check = (name, fn) => {
  try { fn(); passed++; console.log(`  ok - ${name}`) }
  catch (e) { failed++; console.log(`  FAIL - ${name}: ${e.message}`) }
}

check('触控区：9 个小按钮均有 ::after 热区且 inset 为精确期望值', () => {
  // [文件, 热区规则正则（含精确 inset 或纵向扩展取值）, 热区直径说明]
  const cases = [
    ['App.vue', /pos-step__btn::after\s*\{[^}]*inset:\s*-12rpx/, '61+24=85rpx'],
    ['App.vue', /pos-rev__arrow::after\s*\{[^}]*inset:\s*-12rpx/, '61+24=85rpx'],
    ['App.vue', /ui-btn--sm::after\s*\{[^}]*inset:\s*-12rpx/, '64+24=88rpx'],
    ['App.vue', /ui-iconbtn::after\s*\{[^}]*inset:\s*-4rpx/, '80+8=88rpx'],
    ['App.vue', /pos-iconbtn::after\s*\{[^}]*inset:\s*-4rpx/, '77+8=85rpx'],
    ['pages/cashier/cashier.vue', /cart-step \.pos-step__btn::after\s*\{[^}]*inset:\s*-20rpx/, '46+40=86rpx'],
    ['pages/cashier/cashier.vue', /cart__weigh::after\s*\{[^}]*inset:\s*-20rpx/, '46+40=86rpx'],
    // 纵向扩展形式：仅上下外扩，横向不外扩（防相邻 chip 热区重叠误触）
    ['pages/checkout/checkout.vue', /cash__chip::after\s*\{[^}]*top:\s*-12rpx[^}]*bottom:\s*-12rpx[^}]*left:\s*0[^}]*right:\s*0/, '61+24=85rpx（纵向）'],
    ['pages/orders/orders.vue', /i-refund::after\s*\{[^}]*inset:\s*-20rpx/, '49+40=89rpx'],
  ]
  for (const [file, re, note] of cases) {
    assert.match(read(file), re, `${file} 缺少热区扩展或 inset 被改动（期望 ${note}）`)
  }
})

check('触控区：每个热区宿主的规则块内声明了 position，防止 ::after 锚定到错误祖先', () => {
  // [文件, 宿主规则块正则（要求块内含 position: relative|absolute）]
  const cases = [
    ['App.vue', /\.pos-step__btn\s*\{[^}]*position:\s*(relative|absolute)/],
    ['App.vue', /\.pos-rev__arrow\s*\{[^}]*position:\s*(relative|absolute)/],
    ['App.vue', /\.ui-btn--sm\s*\{[^}]*position:\s*(relative|absolute)/],
    ['App.vue', /\.ui-iconbtn\s*\{[^}]*position:\s*(relative|absolute)/],
    ['App.vue', /\.pos-iconbtn\s*\{[^}]*position:\s*(relative|absolute)/],
    ['pages/cashier/cashier.vue', /cart-step \.pos-step__btn\s*\{[^}]*position:\s*(relative|absolute)/],
    ['pages/cashier/cashier.vue', /\.cart__weigh\s*\{[^}]*position:\s*(relative|absolute)/],
    ['pages/checkout/checkout.vue', /\.cash__chip\s*\{[^}]*position:\s*(relative|absolute)/],
    ['pages/orders/orders.vue', /\.i-refund\s*\{[^}]*position:\s*(relative|absolute)/],
  ]
  for (const [file, re] of cases) {
    assert.match(read(file), re, `${file} 热区宿主规则块缺少 position 声明，::after 将锚定到错误祖先`)
  }
})

check('触控区护栏：.pos-step 容器不得含 overflow，防止裁剪 ::after 外溢热区', () => {
  const m = read('App.vue').match(/\.pos-step\s*\{([^}]*)\}/)
  assert.ok(m, 'App.vue 缺少 .pos-step 容器规则')
  assert.ok(!/overflow\s*:/.test(m[1]), '.pos-step 容器的 overflow 会裁剪 ::after 外溢热区，触控区不达标')
})

console.log(`\ndesign-rule: ${passed} passed, ${failed} failed`)
if (failed > 0) process.exit(1)
