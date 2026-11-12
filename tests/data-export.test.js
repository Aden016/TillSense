import assert from 'node:assert'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

// 数据导出依赖 App 端 plus API，页面逻辑无法在 Node 直接执行；
// 按仓库惯例对 data.vue 做静态源码断言，锁定“公共下载目录 + 原生文件分享”方案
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

await run('导出：写入完成后返回系统文件分享可用的绝对路径', () => {
  assert.ok(
    src.includes('const absolutePath = plus.io.convertLocalFileSystemURL(fileEntry.fullPath)'),
    '应把 DCloud 路径转换成真实绝对路径'
  )
  assert.ok(src.includes(".replace(/^file:\\/\\//, '')"), '绝对路径应去掉 file:// 前缀')
  assert.ok(!src.includes('toLocalURL()'), '不应传 file:// 协议路径')
})

await run('导出：Android 使用 FileProvider content URI 分享 CSV 文件', () => {
  assert.ok(src.includes("plus.android.importClass('androidx.core.content.FileProvider')"), '应使用 FileProvider')
  assert.ok(
    src.includes("String(main.getPackageName()) + '.dc.fileprovider'"),
    '应使用 DCloud 已声明的文件 Provider authority'
  )
  assert.ok(src.includes('FileProvider.getUriForFile(main, authority, file)'), '应生成 content:// URI')
  assert.ok(src.includes('new Intent(Intent.ACTION_SEND)'), '应创建系统发送 Intent')
  assert.ok(src.includes("intent.setType('text/csv')"), '应以 CSV MIME 类型分享')
  assert.ok(src.includes('intent.putExtra(Intent.EXTRA_STREAM, uri)'), '应把 content URI 作为附件')
  assert.ok(src.includes('Intent.FLAG_GRANT_READ_URI_PERMISSION'), '应授予接收方读取权限')
  assert.ok(src.includes('Intent.createChooser(intent'), '应调起系统分享面板')
  assert.ok(!src.includes('uni.shareWithSystem'), 'uni.shareWithSystem 不支持 filePath，不应再使用')
  assert.ok(!src.includes('plus.share.sendWithSystem'), '不应把 CSV 当成图片分享')
})

console.log(`\n${passed} passed, ${failed} failed`)
process.exit(failed ? 1 : 0)
