import assert from 'node:assert'
import { readFileSync, existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

// 前端蓝白改版静态校验：
// 1) 设计令牌与全局面板样式收敛到 uni.scss / App.vue；
// 2) 页面不再重复定义 mask/sheet 骨架样式；
// 3) 收银页守护：保留「扫码 / 手动输码」双入口，且不恢复被否决的独立称重按钮/仿 Counter 布局
//    （2026-11-06 用户硬回退 ccff647/1197a41/b2d8da1）。
const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const appDir = join(root, 'app')
const read = rel => readFileSync(join(appDir, rel), 'utf8')
const templateOf = vue => vue.slice(0, vue.indexOf('<script>'))

let passed = 0, failed = 0
async function run(name, fn) {
  try { await fn(); passed++; console.log(`  ok - ${name}`) }
  catch (e) { failed++; console.error(`  FAIL - ${name}: ${e.message}`) }
}

await run('设计令牌：主色蓝、按压底色、动效曲线与两层阴影', () => {
  const scss = read('uni.scss')
  assert.match(scss, /\$c-primary-500:\s*#2563EB/i, '缺少品牌主色 #2563EB')
  assert.match(scss, /\$press-bg:\s*rgba\(37,\s*99,\s*235,\s*0\.06\)/, '缺少 $press-bg 按压反馈色')
  assert.match(scss, /\$ease-standard:\s*cubic-bezier\(0\.2,\s*0,\s*0,\s*1\)/, '缺少 $ease-standard 曲线')
  assert.match(scss, /\$shadow-card:[^;]*rgba\(/, '缺少 $shadow-card 定义')
  assert.match(scss, /\$shadow-float:[^;]*rgba\(/, '缺少浮层阴影 $shadow-float')
  // 旧页面别名保留，保证未改版页面随令牌自动切换配色
  assert.match(scss, /\$color-coal:\s*\$c-primary-500/, '旧别名 $color-coal 应指向主色')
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
  // 新设计稿 UI 基件必须全局可用，避免页面各写一套
  for (const cls of ['.ui-card', '.ui-btn', '.ui-chip', '.ui-tag', '.ui-step', '.ui-input', '.ui-amount']) {
    assert.ok(appVue.includes(`${cls} {`), `缺少全局基件 ${cls}`)
  }
})

await run('样式去重：页面不再重复定义 .mask / .sheet 骨架', () => {
  for (const rel of [
    'pages/cashier/cashier.vue',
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

await run('设计稿 1:1：pos 设计系统、图标与商品图资源齐备', () => {
  const appVue = read('App.vue')
  for (const cls of ['.pos-app', '.pos-topbar', '.pos-page-title', '.pos-card', '.pos-btn', '.pos-chip', '.pos-tag', '.pos-thumb', '.pos-step', '.pos-input', '.pos-nav']) {
    assert.ok(appVue.includes(`${cls} {`), `缺少设计稿共享类 ${cls}`)
  }
  assert.match(appVue, /--pos-primary-500:\s*#2563EB/, '缺少设计稿主色令牌')
  assert.match(appVue, /--pos-radius-large/, '缺少设计稿圆角令牌')
  // 图标本地化与底部导航自绘
  assert.ok(read('utils/icons.js').includes('ICON_PATHS'), '缺少本地 lucide 图标数据')
  assert.ok(read('components/pos-icon/pos-icon.vue').includes('mask-image'), '图标组件应使用 CSS mask 跟随文字颜色')
  assert.ok(read('components/pos-nav/pos-nav.vue').includes("key: 'products'"), '底部导航应含三个 tab')
  // 设计稿商品实拍图已纳入项目
  for (const name of ['water', 'tissue', 'noodles', 'sausage', 'cigarette', 'bag', 'lighter']) {
    assert.ok(existsSync(join(appDir, 'static/products', `product-${name}.jpg`)), `缺少商品图 product-${name}.jpg`)
  }
})

await run('收银页布局守护：扫码/手输双入口，无独立称重按钮', () => {
  const template = templateOf(read('pages/cashier/cashier.vue'))
  assert.match(template, /扫描商品条码/, '收银页缺少主扫码入口「扫描商品条码」')
  assert.match(template, /手动输入条码/, '收银页缺少「手动输入条码」入口')
  assert.ok(!template.includes('>称重<'), '不允许恢复被回退的独立「称重」按钮（ccff647 已否决）')
  assert.ok(!template.includes('Counter'), '不允许恢复被回退的仿 Counter 布局（1197a41 已否决）')
  assert.ok(!template.includes('收 银'), '标题手动空格应移除，改用 letter-spacing')
  // 设计稿元素：补光、快捷商品、固定结算条、底部导航
  for (const t of ['补光', '快捷商品', '去结算', 'pos-nav']) {
    assert.ok(template.includes(t), `收银页缺少设计稿元素「${t}」`)
  }
})

await run('结算页：折扣/抹零/找零/赊账/挂单/小票能力齐全', () => {
  const vue = read('pages/checkout/checkout.vue')
  for (const t of ['确认收款', '整单折扣', '抹零', '单品改价', '现金', '赊账', '找零', '挂单', '小票', '应收金额']) {
    assert.ok(vue.includes(t), `结算页缺少「${t}」`)
  }
  assert.ok(vue.includes('buildSettleSqls'), '结算页必须复用 buildSettleSqls 业务函数')
  assert.ok(vue.includes('buildCreditCreateSqls'), '赊账必须复用 buildCreditCreateSqls')
  assert.ok(vue.includes('INSERT INTO holds'), '挂单必须落库到 holds 表')
})

await run('经营页：营业额/毛利/排行/建议/对比能力齐全', () => {
  const vue = read('pages/analytics/analytics.vue')
  for (const t of ['经营分析', '毛利排行', '经营建议', '保本', '客单价', '连带率', '较昨日', '滞销', '均超 5 天未动销']) {
    assert.ok(vue.includes(t), `经营页缺少「${t}」`)
  }
  assert.ok(vue.includes('buildAdvice'), '经营页建议必须复用 buildAdvice 规则函数')
})

await run('商品页：新建/搜索/预警/规格单位入口齐全', () => {
  const list = read('pages/products/products.vue')
  assert.ok(list.includes("url: '/pages/products/edit'"), '商品页缺少新建入口')
  assert.ok(list.includes('goAdvice'), '商品页缺少补货预警入口')
  assert.ok(list.includes('specOf'), '商品页缺少规格展示')
  const edit = read('pages/products/edit.vue')
  for (const t of ['秤码编码', '保存并继续', '规格（选填）', '临期提醒', '拍摄商品照片', 'unit-picker']) {
    assert.ok(edit.includes(t), `编辑页缺少「${t}」`)
  }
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
