import assert from 'node:assert'
import { readFileSync, existsSync, readdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

// 全站原生元素统一替换守护：
// 1) utils/feedback.js 命令式浮层中心与 uni 同形（success 回调 / confirm-cancel-content / tapIndex）
// 2) 页面不再调用 uni.showModal / showToast / showActionSheet / showLoading / hideLoading
//    也不再使用原生 <picker> / <switch>（系统样式无法与蓝白设计稿统一）
// 3) 每个使用反馈的页面挂载 <pos-feedback />，选择器走 pos-picker / pos-switch
const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const appDir = join(root, 'app')
const read = rel => readFileSync(join(appDir, rel), 'utf8')
const sleep = ms => new Promise(r => setTimeout(r, ms))

const fb = await import('../app/utils/feedback.js')
const {
  feedbackState, subscribeFeedback, isMine,
  showModal, closeDialog, showToast,
  showActionSheet, closeSheet, showLoading, hideLoading
} = fb

let passed = 0, failed = 0
async function run(name, fn) {
  try { await fn(); passed++; console.log(`  ok - ${name}`) }
  catch (e) { failed++; console.error(`  FAIL - ${name}: ${e.message}`) }
}

await run('showModal：confirm 回传 content，success 与 Promise 双通道', async () => {
  let cbResult = null
  const p = showModal({ title: '改价', editable: true, placeholderText: '9.9', success: r => { cbResult = r } })
  assert.ok(feedbackState.dialog, '弹窗状态未置位')
  assert.equal(feedbackState.dialog.editable, true)
  assert.equal(feedbackState.dialog.placeholderText, '9.9')
  closeDialog(true, '12.5')
  const r = await p
  assert.equal(r.confirm, true)
  assert.equal(r.cancel, false)
  assert.equal(r.content, '12.5')
  assert.deepEqual(cbResult, { confirm: true, cancel: false, content: '12.5' })
  assert.equal(feedbackState.dialog, null, '确认后弹窗应关闭')
})

await run('showModal：取消时 confirm=false；showCancel=false 时仅确定键', async () => {
  const p = showModal({ title: '提示', content: '完成', showCancel: false })
  assert.equal(feedbackState.dialog.showCancel, false)
  closeDialog(false, '')
  const r = await p
  assert.equal(r.confirm, false)
  assert.equal(r.cancel, true)
})

await run('showToast：深色胶囊状态与 duration 透传，超时自动清理', async () => {
  showToast({ title: '已保存', icon: 'success' })
  assert.equal(feedbackState.toast.icon, 'success')
  assert.equal(feedbackState.toast.duration, 1500, '默认时长应为 1500ms')
  showToast({ title: '秤码未关联商品', icon: 'none', duration: 2500 })
  assert.equal(feedbackState.toast.duration, 2500)
  await sleep(20)
  showToast({ title: '短提示', duration: 10 })
  await sleep(60)
  assert.equal(feedbackState.toast, null, '超时后 toast 应自动清理')
})

await run('showActionSheet：tapIndex 回传，取消不触发 success', async () => {
  let cb = null
  const p = showActionSheet({ itemList: ['改重', '改价', '删除'], success: r => { cb = r } })
  assert.deepEqual(feedbackState.sheet.itemList, ['改重', '改价', '删除'])
  closeSheet(1)
  const r = await p
  assert.equal(r.tapIndex, 1)
  assert.deepEqual(cb, { tapIndex: 1 })

  const p2 = showActionSheet({ itemList: ['A'] })
  closeSheet(null)
  const r2 = await p2
  assert.equal(feedbackState.sheet, null)
  assert.ok(!('tapIndex' in (r2 || {})), '取消不应回传 tapIndex')
})

await run('showLoading / hideLoading：mask 透传，可重复清理', () => {
  showLoading({ title: '结算中', mask: true })
  assert.equal(feedbackState.loading.title, '结算中')
  assert.equal(feedbackState.loading.mask, true)
  hideLoading()
  assert.equal(feedbackState.loading, null)
  hideLoading() // 幂等
})

await run('路由隔离：浮层只属于发起页面，isMine 过滤其他页', () => {
  // node 环境无 getCurrentPages，route 为空 → 所有组件可见（兜底）
  assert.equal(isMine({ route: '' }), true)
  assert.equal(isMine(null), false)
  assert.equal(isMine({ route: 'pages/cashier/cashier' }), false, 'node 环境下非空路由不属于任何页面')
})

await run('静态扫描：页面零原生弹窗 / 零原生 picker / 零原生 switch', () => {
  const pagesDir = join(appDir, 'pages')
  const offenders = []
  const walk = dir => {
    for (const f of readdirSync(dir, { withFileTypes: true })) {
      const full = join(dir, f.name)
      if (f.isDirectory()) { walk(full); continue }
      if (!f.name.endsWith('.vue')) continue
      const src = readFileSync(full, 'utf8')
      const rel = full.slice(appDir.length + 1)
      if (/uni\.(showModal|showToast|showActionSheet|showLoading|hideLoading)\(/.test(src)) {
        offenders.push(`${rel} 仍调用 uni 原生弹窗`)
      }
      if (/<picker[\s>]/.test(src)) offenders.push(`${rel} 仍使用原生 <picker>`)
      if (/<switch[\s>]/.test(src)) offenders.push(`${rel} 仍使用原生 <switch>`)
    }
  }
  walk(pagesDir)
  assert.deepEqual(offenders, [])
})

await run('浮层挂载：11 个使用反馈的页面均已挂 <pos-feedback />', () => {
  const pages = [
    'pages/cashier/cashier.vue', 'pages/checkout/checkout.vue', 'pages/products/edit.vue',
    'pages/analytics/analytics.vue', 'pages/orders/orders.vue', 'pages/ledger/ledger.vue',
    'pages/reservations/reservations.vue', 'pages/data/data.vue', 'pages/more/more.vue',
    'pages/holds/holds.vue', 'pages/advice/advice.vue'
  ]
  for (const rel of pages) {
    assert.ok(read(rel).includes('<pos-feedback />'), `${rel} 缺少 <pos-feedback /> 挂载`)
  }
})

await run('浮层组件：自绘组件齐备且统一引用 .ov-* 浮层基件', () => {
  for (const rel of [
    'components/pos-feedback/pos-feedback.vue',
    'components/pos-picker/pos-picker.vue',
    'components/pos-switch/pos-switch.vue'
  ]) {
    assert.ok(existsSync(join(appDir, rel)), `缺少组件 ${rel}`)
  }
  // 规格唯一来源：App.vue 全局基件（遮罩/面板/弹窗/选项行/按钮/取消键）
  const appVue = read('App.vue')
  for (const cls of ['.ov-mask', '.ov-mask--center', '.ov-sheet', '.ov-dialog', '.ov-title', '.ov-item', '.ov-item--left', '.ov-item.is-selected', '.ov-btn', '.ov-btn--primary', '.ov-btn--ghost', '.ov-cancel']) {
    assert.ok(appVue.includes(`${cls} {`) || appVue.includes(`${cls}{`), `App.vue 缺少浮层基件 ${cls}`)
  }
  assert.match(appVue, /@keyframes dialogIn/, '缺少 dialogIn 弹窗入场动画')
  // 组件不再私有一套遮罩/面板规格，统一引用全局基件
  const pf = read('components/pos-feedback/pos-feedback.vue')
  assert.ok(pf.includes('ov-mask') && pf.includes('ov-dialog') && pf.includes('ov-item') && pf.includes('ov-cancel'), 'pos-feedback 应引用 .ov-* 基件')
  assert.ok(!/\.pf-mask\s*\{|\.pf-dialog\s*\{|\.pf-sheet\s*\{/.test(pf), 'pos-feedback 不应重复定义遮罩/弹窗/面板规格')
  assert.ok(pf.includes('editable'), '弹窗应支持 editable 输入变体（改价/收现金依赖）')
  const pp = read('components/pos-picker/pos-picker.vue')
  assert.ok(pp.includes('ov-mask') && pp.includes('ov-sheet') && pp.includes('ov-item--left'), 'pos-picker 应引用 .ov-* 基件')
  assert.ok(pp.includes('picker-view'), 'date 模式应使用可定制的 picker-view 滚轮')
  assert.ok(pp.includes('update:modelValue'), 'v-model 显隐应走 update:modelValue（Vue3）')
  const ps = read('components/pos-switch/pos-switch.vue')
  assert.ok(ps.includes('is-on'), '自绘开关应含选中态样式')
})

await run('系统弹窗替代：拍照来源选择与小票预览不再弹原生白色 UI', () => {
  const edit = read('pages/products/edit.vue')
  assert.ok(!edit.includes("sourceType: ['camera', 'album']"), 'chooseImage 双来源会弹系统选择框，应先弹自绘菜单再单来源调起')
  assert.ok(edit.includes("'拍摄照片', '从相册选择'"), '拍照来源应走自绘 action sheet')
  const checkout = read('pages/checkout/checkout.vue')
  assert.ok(!checkout.includes('uni.previewImage'), '小票预览不应使用原生图片查看器')
  assert.ok(checkout.includes('receiptPreview'), '小票预览应使用自绘浮层')
  assert.ok(checkout.includes('ov-mask') && checkout.includes('ov-btn'), '小票预览应复用 .ov-* 基件')
})

console.log(`\n${passed} passed, ${failed} failed`)
if (failed > 0) process.exit(1)
