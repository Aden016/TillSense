import assert from 'node:assert'
import { readFileSync, existsSync, statSync, openSync, readSync, closeSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

// 正式字体静态校验：
// 1) 四个字体资产随离线包内嵌（思源黑体 Regular/Bold + Barlow Regular/Bold）；
// 2) uni.scss 字体令牌：$font-cn 以思源黑体优先，$font-number 以 Barlow（DIN 类）优先；
// 3) App.vue 全局 @font-face 声明齐全，正文 font-family 使用 $font-cn 令牌。
const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const appDir = join(root, 'app')
const read = rel => readFileSync(join(appDir, rel), 'utf8')

let passed = 0, failed = 0
async function run(name, fn) {
  try { await fn(); passed++; console.log(`  ok - ${name}`) }
  catch (e) { failed++; console.error(`  FAIL - ${name}: ${e.message}`) }
}

// 读取文件头魔数，校验真实字体格式（OTF=OTTO，TTF=00 01 00 00）
function magicOf(abs) {
  const fd = openSync(abs, 'r')
  const buf = Buffer.alloc(4)
  readSync(fd, buf, 0, 4, 0)
  closeSync(fd)
  return buf
}

await run('字体资产：四个文件齐备、体积合理、格式正确', () => {
  const fonts = join(appDir, 'static', 'fonts')
  const expect = [
    ['SourceHanSansSC-Regular.otf', 5 * 1024 * 1024, Buffer.from('OTTO')],
    ['SourceHanSansSC-Bold.otf', 5 * 1024 * 1024, Buffer.from('OTTO')],
    ['Barlow-Regular.ttf', 50 * 1024, Buffer.from([0x00, 0x01, 0x00, 0x00])],
    ['Barlow-Bold.ttf', 50 * 1024, Buffer.from([0x00, 0x01, 0x00, 0x00])]
  ]
  for (const [name, minSize, magic] of expect) {
    const abs = join(fonts, name)
    assert.ok(existsSync(abs), `缺少字体文件 ${name}`)
    const size = statSync(abs).size
    assert.ok(size >= minSize, `${name} 体积 ${size} 字节过小，疑似下载不完整`)
    assert.ok(magicOf(abs).equals(magic), `${name} 文件头魔数不符，不是有效字体`)
  }
})

await run('字体令牌：$font-cn 思源黑体优先，$font-number Barlow 优先', () => {
  const scss = read('uni.scss')
  const cn = scss.match(/\$font-cn:\s*([^;]+);/)
  assert.ok(cn, '缺少 $font-cn 令牌')
  assert.ok(cn[1].includes("'Source Han Sans SC'"), '$font-cn 应以思源黑体优先')
  assert.ok(cn[1].includes("sans-serif"), '$font-cn 应保留 sans-serif 回退')
  const num = scss.match(/\$font-number:\s*([^;]+);/)
  assert.ok(num, '缺少 $font-number 令牌')
  assert.match(num[1], /^'Barlow'/, '$font-number 应以 Barlow（DIN 类）优先')
  assert.ok(num[1].includes("'Source Han Sans SC'"), '$font-number 回退链应含思源黑体')
})

await run('全局声明：App.vue @font-face 齐全且 font-family 走令牌', () => {
  const appVue = read('App.vue')
  for (const family of ['Source Han Sans SC', 'Barlow']) {
    const count = appVue.split(`font-family: '${family}'`).length - 1
    assert.ok(count >= 2, `${family} 应声明 Regular/Bold 两个 @font-face，实际 ${count} 个`)
  }
  assert.ok(appVue.includes('/static/fonts/SourceHanSansSC-Regular.otf'), '缺少思源黑体 Regular 声明')
  assert.ok(appVue.includes('/static/fonts/SourceHanSansSC-Bold.otf'), '缺少思源黑体 Bold 声明')
  assert.ok(appVue.includes('/static/fonts/Barlow-Regular.ttf'), '缺少 Barlow Regular 声明')
  assert.ok(appVue.includes('/static/fonts/Barlow-Bold.ttf'), '缺少 Barlow Bold 声明')
  const base = appVue.match(/page,\s*\.pos-app\s*\{[\s\S]*?\n\}/)
  assert.ok(base, '缺少 page/.pos-app 基础样式块')
  assert.match(base[0], /font-family:\s*\$font-cn/, '全局 font-family 应使用 $font-cn 令牌')
  assert.doesNotMatch(base[0], /-apple-system/, '基础字体栈不应残留系统字体硬编码')
})

console.log(`\nfonts: ${passed} passed, ${failed} failed`)
if (failed > 0) process.exit(1)
