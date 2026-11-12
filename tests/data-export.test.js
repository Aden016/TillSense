import assert from 'node:assert'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

// 数据导出依赖 App 端 plus API，页面逻辑无法在 Node 直接执行；
// 按仓库惯例对 data.vue 做静态源码断言，锁定“公共下载目录 + 系统分享”方案
const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const src = readFileSync(join(root, 'app/pages/data/data.vue'), 'utf8')

let passed = 0, failed = 0
async function run(name, fn) {
  try { await fn(); passed++; console.log(`  ok - ${name}`) }
  catch (e) { failed++; console.error(`  FAIL - ${name}: ${e.message}`) }
}

await run('导出：CSV 写入公共下载目录 _downloads/export/', () => {
  assert.ok(src.includes("resolveLocalFileSystemURL('_downloads/'"), '应写入 _downloads/ 公共目录')
  assert.ok(!src.includes("resolveLocalFileSystemURL('_doc/'"), '不应再写私有 _doc/ 目录')
})

await run('导出：分享使用 convertLocalFileSystemURL 真实绝对路径', () => {
  assert.ok(src.includes('plus.io.convertLocalFileSystemURL(fileEntry.fullPath)'), '应返回真实绝对路径')
  assert.ok(!src.includes('fileEntry.toLocalURL()'), '不应再使用相对 URL')
})

await run('导出：分享改用 plus.share.sendWithSystem，失败提示兜底', () => {
  assert.ok(src.includes('plus.share.sendWithSystem'), '应使用 plus.share.sendWithSystem')
  assert.ok(src.includes('pictures: [absPath]'), '分享参数应为绝对路径数组')
  assert.ok(src.includes('分享面板调起失败'), '分享失败应有文件兜底提示')
  assert.ok(!src.includes('uni.shareWithSystem'), '不应再使用 uni.shareWithSystem')
})

console.log(`\n${passed} passed, ${failed} failed`)
process.exit(failed ? 1 : 0)
