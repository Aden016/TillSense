import assert from 'node:assert'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

// UI 细节打磨（保持纸质简约风）静态校验：
// 1) 设计令牌与全局面板样式收敛到 uni.scss / App.vue；
// 2) 页面不再重复定义 mask/sheet 骨架样式；
// 3) 收银页布局守护：维持「扫条码/输码」双入口，无独立称重按钮
//    （2026-11-06 用户硬回退 ccff647/1197a41/b2d8da1，此约束不可回潮）。
const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const appDir = join(root, 'app')
const read = rel => readFileSync(join(appDir, rel), 'utf8')

let passed = 0, failed = 0
async function run(name, fn) {
  try { await fn(); passed++; console.log(`  ok - ${name}`) }
  catch (e) { failed++; console.error(`  FAIL - ${name}: ${e.message}`) }
}

await run('设计令牌：uni.scss 含按压底色与动效曲线，阴影为双层', () => {
  const scss = read('uni.scss')
  assert.match(scss, /\$press-bg:\s*rgba\(45,\s*45,\s*45,\s*0\.05\)/, '缺少 $press-bg 按压反馈色')
  assert.match(scss, /\$ease-standard:\s*cubic-bezier\(0\.2,\s*0,\s*0,\s*1\)/, '缺少 $ease-standard 曲线')
  // 双层阴影：两组 offset 值（近贴 + 远散）
  const shadow = scss.match(/\$shadow:([^;]+);/)
  assert.ok(shadow, '缺少 $shadow 定义')
  assert.ok((shadow[1].match(/rgba\(/g) || []).length >= 2, '阴影应至少两层 rgba')
})

await run('全局样式：App.vue 收敛遮罩/面板骨架并带入场动画', () => {
  const appVue = read('App.vue')
  assert.match(appVue, /\.mask\s*\{[^}]*animation:\s*maskIn/, '.mask 缺少 maskIn 淡入动画')
  assert.match(appVue, /\.sheet\s*\{[^}]*animation:\s*sheetIn/, '.sheet 缺少 sheetIn 上滑动画')
  assert.match(appVue, /@keyframes maskIn/, '缺少 @keyframes maskIn')
  assert.match(appVue, /@keyframes sheetIn/, '缺少 @keyframes sheetIn')
  assert.match(appVue, /\.row-hover\s*\{/, '缺少全局行按压反馈类 row-hover')
  assert.match(appVue, /\.card-press\s*\{/, '缺少全局卡片按压反馈类 card-press')
  assert.match(appVue, /letter-spacing:\s*0\.08em/, 'masthead 标题应使用字间距替代手动空格')
})

await run('样式去重：四个页面不再重复定义 .mask / .sheet 骨架', () => {
  for (const rel of [
    'pages/cashier/cashier.vue',
    'pages/products/products.vue',
    'pages/orders/orders.vue',
    'pages/ledger/ledger.vue'
  ]) {
    const vue = read(rel)
    assert.doesNotMatch(vue, /\.mask\s*\{/, `${rel} 仍重复定义 .mask`)
    assert.doesNotMatch(vue, /\.sheet\s*\{/, `${rel} 仍重复定义 .sheet`)
    // 页面特有输入框/金额样式保留（高度与字号页面间存在差异）
    assert.match(vue, /\.sheet-input\s*\{/, `${rel} 缺少页面特有 .sheet-input`)
  }
})

await run('收银页布局守护：扫条码/输码双入口，无独立称重按钮', () => {
  const vue = read('pages/cashier/cashier.vue')
  const template = vue.slice(0, vue.indexOf('<script>'))
  assert.match(template, /扫条码/, '收银页缺少「扫条码」按钮')
  assert.match(template, /输码/, '收银页缺少「输码」按钮')
  assert.ok(!template.includes('>称重<'), '不允许恢复被回退的独立「称重」按钮（ccff647 已否决）')
  assert.ok(!template.includes('Counter'), '不允许恢复被回退的仿 Counter 布局（1197a41 已否决）')
  // 按压标题不使用手动空格（统一由 letter-spacing 控制）
  assert.ok(!template.includes('收 银'), '标题手动空格应移除，改用 letter-spacing')
})

await run('按压反馈：可点击行卡均挂 hover-class 反馈类', () => {
  const cases = [
    ['pages/products/products.vue', ['card-press', 'card-press']],
    ['pages/orders/orders.vue', ['row-hover']],
    ['pages/data/data.vue', ['card-press', 'card-press', 'card-press', 'card-press']],
    ['pages/suppliers/suppliers.vue', ['row-hover']],
    ['pages/more/more.vue', ['row-hover']]
  ]
  for (const [rel, classes] of cases) {
    const vue = read(rel)
    for (const c of classes) {
      assert.ok(vue.includes(`hover-class="${c}"`), `${rel} 缺少 hover-class="${c}"`)
    }
  }
})

console.log(`\n${passed} passed, ${failed} failed`)
if (failed > 0) process.exit(1)
