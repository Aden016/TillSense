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

await run('设计令牌：主色蓝、按压底色、动效曲线与多层阴影', () => {
  const scss = read('uni.scss')
  assert.match(scss, /\$c-primary-500:\s*#2563EB/i, '缺少品牌主色 #2563EB')
  assert.match(scss, /\$press-bg:\s*rgba\(37,\s*99,\s*235,\s*0\.06\)/, '缺少 $press-bg 按压反馈色')
  assert.match(scss, /\$ease-standard:\s*cubic-bezier\(0\.2,\s*0,\s*0,\s*1\)/, '缺少 $ease-standard 曲线')
  // 圆角体系：内小外大，同一界面不超过 3 种（按钮 6px / 卡片 12px / 弹窗 16px）
  assert.match(scss, /\$r-sm:\s*12rpx/, '$r-sm 应为 12rpx（按钮 6px）')
  assert.match(scss, /\$r-md:\s*23rpx/, '$r-md 应为 23rpx（卡片 12px）')
  assert.match(scss, /\$r-lg:\s*31rpx/, '$r-lg 应为 31rpx（弹窗 16px）')
  // 阴影分级：宁淡勿重（≤12%），多层叠加（越往外偏移/模糊/浓度递增）
  for (const [name, max] of [['$shadow-card', 0.05], ['$shadow-float', 0.09], ['$shadow-overlay', 0.12]]) {
    const m = scss.match(new RegExp(`\\${name}:([^;]+);`))
    assert.ok(m, `缺少 ${name} 定义`)
    const layers = m[1].split(',').filter(s => s.trim())
    assert.ok(layers.length >= 3, `${name} 应为多层阴影叠加`)
    const opacities = m[1].match(/rgba\([^)]*,\s*([\d.]+)\)/g).map(s => parseFloat(s.match(/([\d.]+)\)$/)[1]))
    assert.ok(opacities.every(o => o <= 0.12), `${name} 阴影浓度不得超过 12%`)
    assert.ok(opacities.every(o => o <= max + 1e-9), `${name} 各层浓度应不超过 ${max}`)
    assert.ok(opacities.every((o, i) => i === 0 || o >= opacities[i - 1]), `${name} 浓度应外层递增`)
  }
  // 旧页面别名保留，保证未改版页面随令牌自动切换配色
  assert.match(scss, /\$color-coal:\s*\$c-primary-500/, '旧别名 $color-coal 应指向主色')
})

await run('层级体系：阴影走三级令牌，卡片微浮、固定条浮起、弹窗覆盖', () => {
  const appVue = read('App.vue')
  // CSS 侧三级阴影令牌与 SCSS 同源
  for (const v of ['--pos-shadow-card', '--pos-shadow-float', '--pos-shadow-overlay']) {
    assert.ok(appVue.includes(`${v}:`), `App.vue 缺少阴影令牌 ${v}`)
  }
  assert.match(appVue, /\.pos-card\s*\{[^}]*box-shadow:\s*var\(--pos-shadow-card\)/, '.pos-card 应使用微浮阴影令牌')
  assert.match(appVue, /\.pos-card\s*\{[^}]*border-radius:\s*var\(--pos-radius-medium\)/, '.pos-card 圆角应为卡片级 12px')
  assert.match(appVue, /\.pos-btn\s*\{[^}]*border-radius:\s*var\(--pos-radius-small\)/, '.pos-btn 圆角应为按钮级 6px')
  assert.match(appVue, /\.ov-dialog\s*\{[^}]*box-shadow:\s*\$shadow-overlay/, '弹窗应使用 Overlay 层阴影')
  // 页面不得再硬编码阴影，一律走令牌
  for (const rel of ['pages/cashier/cashier.vue', 'pages/checkout/checkout.vue', 'pages/analytics/analytics.vue', 'pages/products/edit.vue']) {
    const vue = read(rel)
    assert.doesNotMatch(vue, /box-shadow:\s*\d/, `${rel} 仍硬编码 box-shadow，应使用 var(--pos-shadow-*)`)
  }
  assert.match(read('pages/cashier/cashier.vue'), /\.settle\s*\{[^}]*var\(--pos-shadow-float\)/, '固定结算条应为 Floating 层')
  assert.match(read('pages/checkout/checkout.vue'), /\.co-foot\s*\{[^}]*var\(--pos-shadow-float\)/, '结算固定条应为 Floating 层')
  assert.match(read('pages/products/edit.vue'), /\.ed-foot\s*\{[^}]*var\(--pos-shadow-float\)/, '编辑页固定操作条应为 Floating 层')
})

await run('间距刻度：经营页间距一律取 4px 刻度（8/15/23/31/46rpx）', () => {
  const vue = read('pages/analytics/analytics.vue')
  const style = vue.slice(vue.indexOf('<style'))
  // 提取 padding/margin/gap 中的 rpx 数值，只允许刻度值与微间距 2/4rpx
  const GRID = new Set([2, 4, 8, 15, 23, 31, 46, 61, 92, 108, 999])
  const props = style.match(/(?:padding|margin|gap|top|bottom|left|right)[-a-z]*:\s*[^;]+/g) || []
  const offenders = []
  for (const decl of props) {
    if (decl.includes('calc(') || decl.includes('-6rpx') || decl.includes('-2rpx')) continue
    for (const num of decl.match(/-?\d+rpx/g) || []) {
      const v = Math.abs(parseInt(num))
      if (!GRID.has(v)) offenders.push(`${decl.trim()} 中的 ${num} 不在 4px 间距刻度上`)
    }
  }
  assert.strictEqual(offenders.length, 0, `经营页存在偏离间距刻度的值：\n${offenders.join('\n')}`)
  // 亲密性：区块间距 16px（31rpx），卡片内部贴紧
  assert.match(style, /\.an-body\s*\{[^}]*gap:\s*31rpx/, '经营页区块间距应为 31rpx（16px）')
})

await run('全局样式：App.vue 收敛遮罩/面板骨架并带入场动画', () => {
  const appVue = read('App.vue')
  assert.match(appVue, /\.mask\s*\{[^}]*animation:\s*maskIn/, '.mask 缺少 maskIn 淡入动画')
  assert.match(appVue, /\.sheet\s*\{[^}]*animation:\s*sheetIn/, '.sheet 缺少 sheetIn 上滑动画')
  assert.match(appVue, /@keyframes maskIn/, '缺少 @keyframes maskIn')
  assert.match(appVue, /@keyframes sheetIn/, '缺少 @keyframes sheetIn')
  assert.match(appVue, /\.row-hover\s*\{/, '缺少全局行按压反馈类 row-hover')
  assert.match(appVue, /\.card-press\s*\{/, '缺少全局卡片按压反馈类 card-press')
  assert.match(appVue, /masthead-title[^}]*letter-spacing:\s*0\.005em/, 'masthead 标题应使用字间距替代手动空格（Material Title 0.005em）')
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
    // 页面特有输入框样式保留（高度与字号页面间存在差异）；赊账本已移除手工登记 sheet，不再有输入框
    if (rel !== 'pages/ledger/ledger.vue') {
      assert.match(vue, /\.sheet-input\s*\{/, `${rel} 缺少页面特有 .sheet-input`)
    }
  }
})

await run('赊账本：欠款总览按客户分组合并展示，无手动登记入口', () => {
  const vue = read('pages/ledger/ledger.vue')
  // 模块合并：一级行=客户汇总，展开=未还明细+还款记录，复用 groupCreditByCustomer 纯函数
  assert.ok(vue.includes('groupCreditByCustomer'), '赊账本应复用 groupCreditByCustomer 分组')
  assert.ok(vue.includes('欠款总览'), '赊账本缺少「欠款总览」合并模块')
  assert.match(vue, /SELECT[\s\S]*status[\s\S]*settled_at[\s\S]*FROM credit_ledger/, '单条 SQL 应取出含还款历史的完整字段')
  // 手动登记已下线：赊账欠款一律由结算页自动记账产生
  assert.ok(!vue.includes('手工登记'), '赊账本不应再有手动登记入口')
  for (const t of ['openAdd', 'confirmAdd', 'showAdd', 'byCustomer', 'buildCreditCreateSqls', 'sheet-input']) {
    assert.ok(!vue.includes(t), `赊账本不应残留手动登记逻辑 ${t}`)
  }
  // 收款流程保留：确认弹窗 + buildCreditSettleSqls 事务
  assert.ok(vue.includes('buildCreditSettleSqls'), '赊账本应保留收款事务')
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
  // 设计稿元素：快捷商品、固定结算条、底部导航（补光按钮已按需求移除）
  for (const t of ['快捷商品', '去结算', 'pos-nav']) {
    assert.ok(template.includes(t), `收银页缺少设计稿元素「${t}」`)
  }
})

await run('结算页：找零/赊账/挂单/小票能力齐全', () => {
  const vue = read('pages/checkout/checkout.vue')
  for (const t of ['确认收款', '现金', '赊账', '找零', '挂单', '小票', '应收金额']) {
    assert.ok(vue.includes(t), `结算页缺少「${t}」`)
  }
  assert.ok(vue.includes('buildSettleSqls'), '结算页必须复用 buildSettleSqls 业务函数')
  assert.ok(vue.includes('buildCreditCreateSqls'), '赊账必须复用 buildCreditCreateSqls')
  assert.ok(vue.includes('INSERT INTO holds'), '挂单必须落库到 holds 表')
})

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
  assert.match(template, /unitType === 'weight'[\s\S]{0,80}\/斤 × \{\{ item\.qty \}\}斤/, '称重商品规格应为「¥x/斤 × n斤」')
  // 卡片位置：赊账卡之后（.co-body 内容区末尾），填充吸底条上方留白
  const afterCredit = vue.slice(vue.indexOf(`payType === 'credit'`))
  assert.ok(afterCredit.includes('订单明细'), '订单明细卡应位于赊账卡之后（内容区末尾）')
})

await run('经营页：营业额/毛利/排行/建议能力齐全，营业卡与收银台同构', () => {
  const vue = read('pages/analytics/analytics.vue')
  for (const t of ['经营分析', '毛利排行', '经营建议', '客单价', '连带率', '滞销']) {
    assert.ok(vue.includes(t), `经营页缺少「${t}」`)
  }
  assert.ok(vue.includes('buildAdvice'), '经营页建议必须复用 buildAdvice 规则函数')
  // 营业额卡内容结构与收银台完全对齐：不再有保本/较昨日等收银台没有的数据项
  assert.ok(!vue.includes('较昨日'), '营业额卡不应再有「较昨日」增幅（收银台卡无此项）')
  assert.ok(!vue.includes('保本'), '营业额卡不应再有保本数据（收银台卡无此项）')
  assert.ok(!vue.includes('hero__delta') && !vue.includes('goal__mark'), '营业额卡特有样式应随数据项一并移除')
})

await run('今日营业额卡：收银台/经营页共用墨色卡样式与纯箭头目标设置入口', () => {
  const appVue = read('App.vue')
  // 样式提取到 App.vue 全局，两页共用同一套类，保证像素级一致
  for (const cls of ['.pos-rev {', '.pos-rev__label', '.pos-rev__amount', '.pos-rev__foot', '.pos-rev__arrow']) {
    assert.ok(appVue.includes(cls), `App.vue 缺少共用营业额卡样式 ${cls}`)
  }
  for (const rel of ['pages/cashier/cashier.vue', 'pages/analytics/analytics.vue']) {
    const vue = read(rel)
    assert.ok(vue.includes('pos-card pos-card--ink pos-rev'), `${rel} 营业额卡应为墨色共用卡片`)
    assert.ok(vue.includes('pos-rev__arrow'), `${rel} 营业额卡缺少纯箭头目标设置入口`)
    // 纯箭头控件：唯一视觉元素为 chevron-right，无边框/背景/文字标签
    assert.match(vue, /pos-rev__arrow"[^>]*>\s*<pos-icon name="chevron-right"/, `${rel} 箭头控件应仅含 chevron-right 图标`)
    assert.ok(!vue.includes('制定日目标'), `${rel} 箭头控件不应带文字标签`)
    assert.ok(vue.includes('hover-class="card-press"'), `${rel} 箭头控件缺少按压反馈`)
  }
  // 交互：收银台箭头不跳页，直接弹出日目标设置弹窗（原生弹窗任意页面可调）
  const cashier = read('pages/cashier/cashier.vue')
  assert.match(cashier, /pos-rev__arrow" hover-class="card-press"[^>]*@click="goTargetSetting"/, '收银台箭头应绑定 goTargetSetting')
  assert.match(cashier, /goTargetSetting\(\)[\s\S]{0,120}promptTargetEdit\(\{[\s\S]{0,80}title: '每日营业额目标'[\s\S]{0,40}key: 'daily_target'/, '收银台箭头应直弹每日营业额目标弹窗并写 daily_target')
  assert.ok(!cashier.includes('switchTab'), '收银台设置日目标不应再跳转经营页')
  assert.ok(!cashier.includes('pos_open_target_setting'), '跳页意图标记方案已废弃，不应残留')
  const analytics = read('pages/analytics/analytics.vue')
  assert.ok(!analytics.includes('pos_open_target_setting'), '经营页不应残留跳页意图标记逻辑')
  assert.match(analytics, /pos-rev__arrow" hover-class="card-press"[^>]*@click="editRangeTarget"/, '经营页箭头应打开当前范围的周期目标设置弹窗')
  // 经营页不得再私有一份 .rev/.hero 营业额卡样式（避免两页漂移）
  const anStyle = analytics.slice(analytics.indexOf('<style'))
  assert.doesNotMatch(anStyle, /\.hero__amount|\.hero__label\s*\{/, '经营页不应保留旧 hero 标题/金额样式，应走全局 pos-rev')
})

await run('确认收款：现金默认整钞口径一致，0 元不可直接支付', () => {
  const vue = read('pages/checkout/checkout.vue')
  // 未输入现金时默认整钞（= 应收金额），显示与支付口径一致，不得「显示 0 元仍放行」
  assert.match(vue, /cashCents\(\)\s*\{\s*return this\.cashInput === '' \? this\.payableCents :/, '未输入现金应默认整钞（= 应收），不得视为已收 0 元仍放行')
  assert.match(vue, /cashInput === '' \? exactYuan : fmt\(Number\(cashInput\)\)/, '收现金展示默认应为整钞金额而非 0 元')
  assert.match(vue, /placeholderText: this\.cashInput \|\| this\.exactYuan/, '现金输入弹窗占位应显示整钞金额')
  // 用户手动输入不足额（如 0）时结算被拦截
  assert.match(vue, /if \(this\.payType === 'cash' && this\.cashShort\)/, '现金不足时结算应被拦截')
})

await run('目标设置弹窗：空输入不清空目标、非法输入与保存失败有提示（共用 target.js）', () => {
  const util = read('utils/target.js')
  // 两页共用同一弹窗实现，校验逻辑收敛在 utils/target.js
  // 空输入视为取消：先 trim 判空再 Number，防止 Number('') === 0 静默清空目标
  assert.match(util, /const raw = String\(r\.content \|\| ''\)\.trim\(\)\s*if \(!raw\) return/, '目标弹窗空输入应视为取消，不得落库为 0')
  // 非法输入（负数/非数字）应 toast 提示，而非静默返回
  assert.match(util, /Number\.isFinite\(v\)[\s\S]*?请输入有效金额/, '目标弹窗非法输入应有「请输入有效金额」提示')
  // 保存失败应有 toast（与 editFixedCost 行为对齐）
  assert.match(util, /保存失败/, '目标保存失败应有「保存失败」提示')
  // 经营页 editRangeTarget 应委托共用弹窗
  const vue = read('pages/analytics/analytics.vue')
  assert.match(vue, /editRangeTarget\(\)[\s\S]{0,160}promptTargetEdit\(/, '经营页应复用共用目标设置弹窗')
})

await run('周期目标：营业额目标随时间范围切换（今日/本周/本月/近7日/近30日各归各）', () => {
  const vue = read('pages/analytics/analytics.vue')
  // 五个范围各自独立的目标设置键，读写按当前范围路由
  for (const k of ['daily_target', 'weekly_target', 'monthly_target', 'rolling7_target', 'rolling30_target']) {
    assert.ok(vue.includes(`'${k}'`), `经营页缺少周期目标键 ${k}`)
  }
  assert.ok(vue.includes('RANGE_TARGET_KEY'), '缺少范围→目标键映射')
  assert.match(vue, /RANGE_TARGET_TITLE\[this\.range\]/, '目标弹窗标题应随范围变化')
  assert.match(vue, /RANGE_TARGET_KEY\[this\.range\]/, '目标读写应按当前范围路由')
  // 进度条跟随当前范围目标，不再只限「今日」
  assert.match(vue, /dayProgress\(this\.summary\.sales, this\.currentTarget\)/, '目标进度应基于当前范围的周期目标')
  // 右上目标达成模块与收银台一致：今日→日目标达成，其余→「本周目标达成」等
  assert.match(vue, /range === '今日' \? '日目标达成' : range \+ '目标达成'/, '目标达成标签文案应随范围变化且与收银台同构')
  // 与收银台一致的 foot 文案：目标金额 + 已完成单数 + 还差金额
  assert.match(vue, /目标 ¥\{\{ fmt\(currentTarget\) \}\} · 已完成 \{\{ summary\.orderCount \}\} 单/, 'foot 应与收银台同文案结构')
  assert.match(vue, /targetGap\(\)\s*\{\s*return Math\.max\(0, this\.currentTarget - this\.summary\.sales\)/, '还差金额应与收银台同口径')
  // 收银台今日卡仍只读日目标，不受周期目标影响
  const cashier = read('pages/cashier/cashier.vue')
  assert.ok(cashier.includes("'daily_target'"), '收银台今日卡应继续读取 daily_target')
  assert.ok(!cashier.includes('weekly_target'), '收银台不应读取周期目标键')
})

await run('商品页：新建/搜索/预警/规格单位入口齐全', () => {
  const list = read('pages/products/products.vue')
  assert.ok(list.includes("url: '/pages/products/edit'"), '商品页缺少新建入口')
  assert.ok(list.includes('goAdvice'), '商品页缺少补货预警入口')
  assert.ok(list.includes('specOf'), '商品页缺少规格展示')
  const edit = read('pages/products/edit.vue')
  for (const t of ['秤码编码', '商品分类', '临期提醒', 'unit-picker']) {
    assert.ok(edit.includes(t), `编辑页缺少「${t}」`)
  }
})

await run('新建商品：更多设置与供应商字段不再只对编辑态显示', () => {
  const edit = read('pages/products/edit.vue')
  assert.ok(!edit.includes('<view v-if="form.id" class="pos-card ed-card">'), '更多设置不应仅在编辑已有商品时显示')
  assert.match(edit, /更多设置：新建与编辑商品均可配置[\s\S]*?<text class="pos-label">供应商<\/text>/, '新建商品应可填写供应商')
})

await run('供应商页：新建商品填写的供应商也会进入列表', () => {
  const suppliers = read('pages/suppliers/suppliers.vue')
  assert.match(suppliers, /SELECT TRIM\((?:p\.)?supplier\) AS supplier[\s\S]*?FROM products[\s\S]*?UNION ALL[\s\S]*?FROM purchases/, '供应商应合并商品档案与进货记录')
  assert.match(suppliers, /product_count/, '供应商行应显示关联商品数')
  assert.match(suppliers, /NOT EXISTS \([\s\S]*?FROM purchases pu[\s\S]*?p\.stock, 0\) \* IFNULL\(p\.cost, 0\)/, '无进货流水的供应商应显示库存成本金额')
  assert.match(suppliers, /supplierMeta\(s\)[\s\S]*?库存估值/, '无进货流水时应明确标注库存估值')
  assert.match(suppliers, /linkedProducts[\s\S]*?FROM products[\s\S]*?TRIM\(supplier\)/, '展开供应商时应显示商品档案')
})

await run('挂单：退出结算不丢单，确认收款成功后才删除', () => {
  const holds = read('pages/holds/holds.vue')
  const checkout = read('pages/checkout/checkout.vue')
  const resume = holds.slice(holds.indexOf('async resume'), holds.indexOf('\n    remove(h) {'))
  assert.ok(!resume.includes('DELETE FROM holds'), '取单进入结算页时不得提前删除挂单')
  assert.match(resume, /holdId:\s*h\.id/, '取单应携带挂单 ID 供收款成功后清理')
  assert.match(resume, /uni\.navigateTo\(\{ url: '\/pages\/checkout\/checkout' \}\)/, '退出结算应返回挂单列表')
  assert.match(checkout, /this\.holdId = Number\(payload\.holdId\)/, '结算页应接收挂单 ID')
  assert.match(checkout, /if \(this\.holdId\) sqls\.push\(`DELETE FROM holds WHERE id = \$\{this\.holdId\}`\)/, '只有结算事务成功时才删除挂单')
})

await run('单品退货：按剩余数量展示，订单金额与营业额同步冲减', () => {
  const orders = read('pages/orders/orders.vue')
  const cashier = read('pages/cashier/cashier.vue')
  const analytics = read('pages/analytics/analytics.vue')
  assert.match(orders, /refunded_qty/, '订单明细应读取累计已退数量')
  assert.match(orders, /v-for="it in items"[\s\S]*?×\{\{ displayQty\(it, o\) \}\}/, '退款后应保留商品行并显示当前剩余数量')
  assert.match(orders, /displayQty\(it, order\)[\s\S]*?order\.status === 'refunded' \? 0 : this\.remainingQty\(it\)/, '数量应扣除已退数量')
  assert.match(orders, /Math\.round\(qty \* 1000\) \/ 1000/, '称重数量显示应避免浮点尾差')
  assert.match(orders, /isItemRefunded\(it, order\)[\s\S]*?remainingQty\(it\) <= 1e-9/, '只有全部退完的商品才显示「已退」')
  assert.match(orders, /class="i-refunded">已退<\/text>/, '全部退完的商品应在行右侧标记「已退」')
  assert.match(orders, /o\.status === 'ok' && remainingQty\(it\) > 0[\s\S]*?>退<\/text>/, '部分退款的商品应保留「退」按钮继续退剩余数量')
  assert.match(orders, /refund_total/, '订单列表应计算累计退款金额')
  assert.match(orders, /netTotal\(o\)/, '订单列表应展示冲减后的金额')
  assert.match(cashier, /FROM refunds r[\s\S]*?o\.status = 'ok'/, '收银台今日营业额应扣减有效订单退款')
  assert.match(analytics, /refunds r[\s\S]*?o\.status = 'ok'/, '经营分析应只冲减仍有效订单的退款')
})

await run('快捷商品：价格单位覆盖斤、瓶、袋等全部档案单位', () => {
  const cashier = read('pages/cashier/cashier.vue')
  assert.match(cashier, /\{\{ priceUnit\(p\) \}\}/, '快捷商品价格应展示档案单位')
  assert.match(cashier, /priceUnit\(p\)[\s\S]*?return '斤'[\s\S]*?return p\.unit \|\| '件'/, '称重与固定商品都应返回单位')
})

await run('按压反馈：可点击行卡均挂 hover-class 反馈类', () => {
  const cases = [
    ['pages/products/products.vue', ['card-press', 'card-press']],
    ['pages/orders/orders.vue', ['row-hover']],
    ['pages/data/data.vue', ['card-press', 'card-press', 'card-press']],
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
