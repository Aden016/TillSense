import assert from 'node:assert'
import { readFileSync, existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

// 前端整体替换为 shop-pos-blue 设计稿后：pages.json 仍是全部页面的唯一注册源，
// 结构错误会导致 HBuilderX 编译失败或 tab 丢失，这里做静态完整性校验
const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const appDir = join(root, 'app')
const pagesJson = JSON.parse(readFileSync(join(appDir, 'pages.json'), 'utf8'))

let passed = 0, failed = 0
async function run(name, fn) {
  try { await fn(); passed++; console.log(`  ok - ${name}`) }
  catch (e) { failed++; console.error(`  FAIL - ${name}: ${e.message}`) }
}

await run('pages：路径合法且对应 .vue 文件存在', () => {
  assert.ok(pagesJson.pages.length > 0)
  for (const p of pagesJson.pages) {
    assert.match(p.path, /^pages\/[\w-]+\/[\w-]+$/, `非法页面路径: ${p.path}`)
    assert.ok(existsSync(join(appDir, `${p.path}.vue`)), `页面文件缺失: ${p.path}.vue`)
  }
})

await run('tabBar：三 tab（收银台 / 商品 / 经营），每项都已在 pages 注册', () => {
  const { tabBar } = pagesJson
  assert.equal(tabBar.list.length, 3, `tab 数量应为 3，实际 ${tabBar.list.length}`)
  const registered = new Set(pagesJson.pages.map(p => p.path))
  for (const t of tabBar.list) {
    assert.ok(registered.has(t.pagePath), `tab 页未注册: ${t.pagePath}`)
  }
  const paths = tabBar.list.map(t => t.pagePath)
  assert.deepEqual(paths, [
    'pages/cashier/cashier',
    'pages/products/products',
    'pages/analytics/analytics'
  ], 'tab 顺序应为 收银台 → 商品 → 经营')
})

await run('页面：结算页与经营分析页已注册，旧统计页已下线', () => {
  const registered = new Set(pagesJson.pages.map(p => p.path))
  assert.ok(registered.has('pages/checkout/checkout'), '结算收款页未注册')
  assert.ok(registered.has('pages/analytics/analytics'), '经营分析页未注册')
  assert.ok(!registered.has('pages/stats/stats'), '旧统计页应已下线')
})

await run('功能中心：次要功能页面均已注册，入口不在 tabBar', () => {
  const registered = new Set(pagesJson.pages.map(p => p.path))
  for (const p of [
    'pages/ledger/ledger', 'pages/reservations/reservations', 'pages/orders/orders',
    'pages/suppliers/suppliers', 'pages/data/data', 'pages/tools/simulator',
    'pages/more/more', 'pages/advice/advice', 'pages/holds/holds',
    'pages/stocktake/stocktake', 'pages/logs/logs'
  ]) {
    assert.ok(registered.has(p), `页面未注册: ${p}`)
  }
  const tabPaths = pagesJson.tabBar.list.map(t => t.pagePath)
  assert.ok(!tabPaths.includes('pages/more/more'), '功能中心不应占用 tab')
  assert.ok(!tabPaths.includes('pages/advice/advice'), '经营建议不应占用 tab')
})

await run('扫码直扫：进页即扫默认竖屏，横屏入口在功能中心，收银页无方向按钮', () => {
  const manifest = JSON.parse(readFileSync(join(appDir, 'manifest.json'), 'utf8'))
  assert.ok(manifest['app-plus'].screenOrientation.includes('landscape-primary'))
  assert.ok(pagesJson.pages.some(p => p.path === 'pages/scan/scan'))
  const scan = readFileSync(join(appDir, 'pages/scan/scan.vue'), 'utf8')
  assert.match(scan, /lockOrientation/)
  // 进页直扫：onLoad 解析 auto 参数，默认竖屏；无方向选择卡片
  assert.match(scan, /startScan\(this\._mode\)/)
  assert.match(scan, /query\.auto === 'landscape' \? 'landscape' : 'portrait'/)
  assert.doesNotMatch(scan, /scan-option|option-title/)
  assert.match(scan, /scanResult/)
  // 功能中心横屏扫码入口
  const more = readFileSync(join(appDir, 'pages/more/more.vue'), 'utf8')
  assert.match(more, /pages\/scan\/scan\?auto=landscape/)
  const cashier = readFileSync(join(appDir, 'pages/cashier/cashier.vue'), 'utf8')
  assert.doesNotMatch(cashier, /toggleOrientation|plus\.screen\.lockOrientation/)
  assert.match(cashier, /pages\/scan\/scan\?auto=portrait/)
})

await run('easycom：uni-icons 映射目标文件存在', () => {
  const rule = pagesJson.easycom.custom['^uni-(.*)']
  assert.ok(rule, 'easycom uni-ui 映射缺失')
  const target = rule.replace(/^@dcloudio\/uni-ui\//, '').replaceAll('$1', 'icons')
  assert.ok(existsSync(join(appDir, 'node_modules', '@dcloudio', 'uni-ui', target)), `映射目标缺失: ${target}`)
  assert.ok(existsSync(join(appDir, 'node_modules', '@dcloudio', 'uni-ui', 'package.json')), 'uni-ui 未安装')
})

console.log(`\n${passed} passed, ${failed} failed`)
if (failed > 0) process.exit(1)
