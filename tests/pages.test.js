import assert from 'node:assert'
import { readFileSync, existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

// 功能中心改版（UI 重构）：pages.json 是全部页面的唯一注册源，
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

await run('tabBar：数量 2~5 且每项都已在 pages 注册', () => {
  const { tabBar } = pagesJson
  assert.ok(tabBar.list.length >= 2 && tabBar.list.length <= 5, `tab 数量超限: ${tabBar.list.length}`)
  const registered = new Set(pagesJson.pages.map(p => p.path))
  for (const t of tabBar.list) {
    assert.ok(registered.has(t.pagePath), `tab 页未注册: ${t.pagePath}`)
  }
})

await run('tabBar：收银为首页，功能中心在建议页之前', () => {
  const paths = pagesJson.tabBar.list.map(t => t.pagePath)
  assert.equal(paths[0], 'pages/cashier/cashier')
  const moreIdx = paths.indexOf('pages/more/more')
  const adviceIdx = paths.indexOf('pages/advice/advice')
  assert.ok(moreIdx > -1, '功能中心 tab 缺失')
  assert.ok(adviceIdx > -1, '建议 tab 缺失')
  assert.ok(moreIdx < adviceIdx, '功能中心应排在建议之前')
})

await run('功能中心：8 个次要功能页面均已注册', () => {
  const registered = new Set(pagesJson.pages.map(p => p.path))
  for (const p of [
    'pages/ledger/ledger', 'pages/reservations/reservations', 'pages/orders/orders',
    'pages/suppliers/suppliers', 'pages/data/data', 'pages/tools/simulator',
    'pages/stocktake/stocktake', 'pages/logs/logs'
  ]) {
    assert.ok(registered.has(p), `页面未注册: ${p}`)
  }
})

await run('横屏扫码：扫码页提供两个直达入口且收银页无方向按钮', () => {
  const manifest = JSON.parse(readFileSync(join(appDir, 'manifest.json'), 'utf8'))
  assert.ok(manifest['app-plus'].screenOrientation.includes('landscape-primary'))
  assert.ok(pagesJson.pages.some(p => p.path === 'pages/scan/scan'))
  const scan = readFileSync(join(appDir, 'pages/scan/scan.vue'), 'utf8')
  assert.match(scan, /lockOrientation/)
  assert.match(scan, /竖屏扫码/)
  assert.match(scan, /横屏扫码/)
  assert.match(scan, /startScan\('portrait'\)/)
  assert.match(scan, /startScan\('landscape'\)/)
  assert.match(scan, /scanResult/)
  const cashier = readFileSync(join(appDir, 'pages/cashier/cashier.vue'), 'utf8')
  assert.doesNotMatch(cashier, /toggleOrientation|plus\.screen\.lockOrientation/)
  assert.match(cashier, /pages\/scan\/scan/)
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
