import assert from 'node:assert'
import { readFileSync, existsSync, statSync, readdirSync, openSync, readSync, closeSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

// 正式字体静态校验：
// 1) 字体资产随离线包内嵌（霞鹜新晰黑 Regular + 思源黑体 Bold + Barlow Regular/Bold）；
//    霞鹜新晰黑为 IPA 许可（免费商用，可随包分发），分发须附带许可文本；
//    思源黑体 Bold 挂载为 'LXGW Neo XiHei' family 的 700 字重面，承担标题/加粗层级；
// 2) uni.scss 字体令牌：$font-cn 以霞鹜新晰黑优先，$font-number 以 Barlow（DIN 类）优先；
// 3) App.vue 全局 @font-face 声明齐全，正文 font-family 使用 $font-cn 令牌。
const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const appDir = join(root, 'app')
const read = rel => readFileSync(join(appDir, rel), 'utf8')

let passed = 0, failed = 0
async function run(name, fn) {
  try { await fn(); passed++; console.log(`  ok - ${name}`) }
  catch (e) { failed++; console.error(`  FAIL - ${name}: ${e.message}`) }
}

// 读取文件头魔数，校验真实字体格式（OTF=OTTO，TTF=00 01 00 00）在资产用例内联执行

await run('字体资产：文件齐备、体积合理、格式正确、许可文本随附', () => {
  const fonts = join(appDir, 'static', 'fonts')
  const expect = [
    ['LXGWNeoXiHei.ttf', 5 * 1024 * 1024, Buffer.from([0x00, 0x01, 0x00, 0x00])],
    ['SourceHanSansSC-Bold.otf', 5 * 1024 * 1024, Buffer.from('OTTO')],
    ['Barlow-Regular.ttf', 50 * 1024, Buffer.from([0x00, 0x01, 0x00, 0x00])],
    ['Barlow-Bold.ttf', 50 * 1024, Buffer.from([0x00, 0x01, 0x00, 0x00])],
    ['LICENSE-LXGWNeoXiHei.md', 1000, null]
  ]
  for (const [name, minSize, magic] of expect) {
    const abs = join(fonts, name)
    assert.ok(existsSync(abs), `缺少字体文件 ${name}`)
    const size = statSync(abs).size
    assert.ok(size >= minSize, `${name} 体积 ${size} 字节过小，疑似下载不完整`)
    if (magic) {
      const fd = openSync(abs, 'r')
      const buf = Buffer.alloc(4)
      readSync(fd, buf, 0, 4, 0)
      closeSync(fd)
      assert.ok(buf.equals(magic), `${name} 文件头魔数不符，不是有效字体`)
    }
  }
  assert.ok(!existsSync(join(fonts, 'SourceHanSansSC-Regular.otf')), '旧思源黑体 Regular 应已移除（正文字体已切换为霞鹜新晰黑）')
})

await run('字体令牌：$font-cn 霞鹜新晰黑优先，$font-number Barlow 优先', () => {
  const scss = read('uni.scss')
  const cn = scss.match(/\$font-cn:\s*([^;]+);/)
  assert.ok(cn, '缺少 $font-cn 令牌')
  assert.ok(cn[1].includes("'LXGW Neo XiHei'"), '$font-cn 应以霞鹜新晰黑优先')
  assert.ok(cn[1].includes("sans-serif"), '$font-cn 应保留 sans-serif 回退')
  const num = scss.match(/\$font-number:\s*([^;]+);/)
  assert.ok(num, '缺少 $font-number 令牌')
  assert.match(num[1], /^'Barlow'/, '$font-number 应以 Barlow（DIN 类）优先')
  assert.ok(num[1].includes("'LXGW Neo XiHei'"), '$font-number 回退链应含霞鹜新晰黑')
})

await run('全局声明：App.vue @font-face 齐全且 font-family 走令牌', () => {
  const appVue = read('App.vue')
  for (const family of ['LXGW Neo XiHei']) {
    const count = appVue.split(`font-family: '${family}'`).length - 1
    assert.ok(count >= 3, `${family} 应声明 400/500/700 三个字重面，实际 ${count} 个`)
  }
  assert.ok(appVue.includes('/static/fonts/LXGWNeoXiHei.ttf'), '缺少霞鹜新晰黑 Regular 声明')
  assert.ok(appVue.includes('/static/fonts/SourceHanSansSC-Bold.otf'), '缺少思源黑体 Bold（700 字重面）声明')
  assert.ok(appVue.includes('/static/fonts/Barlow-Regular.ttf'), '缺少 Barlow Regular 声明')
  assert.ok(appVue.includes('/static/fonts/Barlow-Bold.ttf'), '缺少 Barlow Bold 声明')
  const barlowCount = appVue.split(`font-family: 'Barlow'`).length - 1
  assert.ok(barlowCount >= 2, `Barlow 应声明 400/700 两个 @font-face，实际 ${barlowCount} 个`)
  assert.ok(!appVue.includes('SourceHanSansSC-Regular.otf'), '不应再引用已移除的思源黑体 Regular')
  const base = appVue.match(/page,\s*\.pos-app\s*\{[\s\S]*?\n\}/)
  assert.ok(base, '缺少 page/.pos-app 基础样式块')
  assert.match(base[0], /font-family:\s*\$font-cn/, '全局 font-family 应使用 $font-cn 令牌')
  assert.doesNotMatch(base[0], /-apple-system/, '基础字体栈不应残留系统字体硬编码')
  // 新晰黑字面率比思源黑体小 6-8%，基础字号须保持 30rpx 补偿视觉尺寸（14-16px 区间内）
  assert.match(appVue, /font-size:\s*30rpx/, '基础字号应为 30rpx（补偿新晰黑更小的字面率）')
  assert.doesNotMatch(appVue, /font-size:\s*28rpx/, '不应回退到 28rpx')
  // Material 规范：正文行距 23dp/15sp = 1.53
  assert.match(appVue, /line-height:\s*1\.53/, '正文行距应为 1.53（Material Body 1）')
  // Material 层级防回退：无 19-24rpx 破线小字（Caption 下限 25rpx）
  const files = ['app/App.vue']
  const walk = (dir) => {
    for (const f of readdirSync(dir)) {
      const p = join(dir, f)
      if (statSync(p).isDirectory()) { walk(p); continue }
      if (f.endsWith('.vue')) files.push(p)
    }
  }
  walk(join(root, 'app', 'pages'))
  for (const p of files) {
    const src = readFileSync(p, 'utf8')
    assert.doesNotMatch(src, /font-size:\s*(1[0-9]|2[0-4])rpx/, `${p} 存在低于 Caption 层（25rpx）的破线字号`)
  }
})

console.log(`\nfonts: ${passed} passed, ${failed} failed`)
if (failed > 0) process.exit(1)
