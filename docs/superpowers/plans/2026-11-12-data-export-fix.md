# 数据导出分享失败修复实施计划

> **已废弃（2026-11-12 第三轮真机反馈）**：本计划中的 `uni.shareWithSystem({ filePath })` 与 `plus.share.sendWithSystem({ pictures })` 均不能正确分享 CSV 文件。最终实现以 `docs/superpowers/specs/2026-11-12-data-export-fix-design.md` 的 Android FileProvider + `Intent.ACTION_SEND` 方案为准。

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 修复 Android 真机导出 CSV 后分享报"获取资源失败"的问题——文件改写公共下载目录 `_downloads/export/`，分享改用 `plus.share.sendWithSystem`。

**Architecture:** 仅改动 `app/pages/data/data.vue` 两个函数：`writeCSV` 落盘目录从私有 `_doc/` 换成公共 `_downloads/`（系统分享面板与微信/QQ 可直接读取），返回值改为 `plus.io.convertLocalFileSystemURL` 真实绝对路径；`doExport` 分享调用从 `uni.shareWithSystem` 换成 `plus.share.sendWithSystem`，失败时提示文件已落盘兜底。数据流、列定义、SQL 均不变。

**Tech Stack:** uni-app (Vue 3) + HTML5+ API（plus.io / plus.share）、Node 原生 assert 直测（`node tests/xxx.test.js`，无测试框架）。

**测试运行方式:** 仓库根目录执行 `node tests/data-export.test.js`（tests/package.json 为 `type: module`，app/utils 为 ESM）。`.vue` 页面逻辑无法在 Node 直接执行，按仓库惯例用静态源码断言（参照 `tests/ui.test.js` 的 `readFileSync` + `assert` 模式）。

**设计文档:** `docs/superpowers/specs/2026-11-12-data-export-fix-design.md`

---

### Task 1: 新建静态源码断言测试（TDD 红灯）

**Files:**
- Create: `tests/data-export.test.js`
- Modify: 无（本任务只加测试）

- [ ] **Step 1: 编写测试文件**

创建 `tests/data-export.test.js`，内容如下：

```js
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
```

- [ ] **Step 2: 运行测试确认失败（红灯）**

Run: `node tests/data-export.test.js`
Expected: `0 passed, 3 failed`（当前 data.vue 仍是 `_doc/` + `uni.shareWithSystem` 实现，3 条用例全部 FAIL，退出码 1）

---

### Task 2: 修改 writeCSV——落盘目录改为 `_downloads/export/`

**Files:**
- Modify: `app/pages/data/data.vue:86-101`（`writeCSV` 函数及其注释）

- [ ] **Step 1: 修改 writeCSV 函数**

将 [data.vue](file:///d:/Code/TillSense/app/pages/data/data.vue) 中的：

```js
/** 写文本到 _doc/export/<fileName>，返回可分享的绝对路径 */
function writeCSV(fileName, text) {
  return new Promise((resolve, reject) => {
    plus.io.resolveLocalFileSystemURL('_doc/', dir => {
      dir.getDirectory('export', { create: true }, expDir => {
        expDir.getFile(fileName, { create: true }, fileEntry => {
          fileEntry.createWriter(writer => {
            writer.onwrite = () => resolve(fileEntry.toLocalURL())
            writer.onerror = reject
            writer.write(text)
          }, reject)
        }, reject)
      }, reject)
    }, reject)
  })
}
```

替换为：

```js
/** 写文本到 _downloads/export/<fileName>（公共下载目录，系统分享可读），返回真实绝对路径 */
function writeCSV(fileName, text) {
  return new Promise((resolve, reject) => {
    plus.io.resolveLocalFileSystemURL('_downloads/', dir => {
      dir.getDirectory('export', { create: true }, expDir => {
        expDir.getFile(fileName, { create: true }, fileEntry => {
          fileEntry.createWriter(writer => {
            writer.onwrite = () => resolve(plus.io.convertLocalFileSystemURL(fileEntry.fullPath))
            writer.onerror = reject
            writer.write(text)
          }, reject)
        }, reject)
      }, reject)
    }, reject)
  })
}
```

要点：目录 `_doc/` → `_downloads/`；返回值 `fileEntry.toLocalURL()`（相对语义 URL）→ `plus.io.convertLocalFileSystemURL(fileEntry.fullPath)`（如 `/storage/emulated/0/Download/export/商品-20261112-1532.csv`）。

- [ ] **Step 2: 运行测试确认前两条通过**

Run: `node tests/data-export.test.js`
Expected: `2 passed, 1 failed`（"写入公共目录"与"绝对路径"两条通过；分享断言仍 FAIL，因为 `doExport` 未改）

---

### Task 3: 修改 doExport——分享改用 plus.share.sendWithSystem

**Files:**
- Modify: `app/pages/data/data.vue:106-122`（`doExport` 方法的 try 块）

- [ ] **Step 1: 修改分享调用**

将 [data.vue](file:///d:/Code/TillSense/app/pages/data/data.vue) `doExport` try 块中的：

```js
        // \uFEFF BOM：Excel 识别 UTF-8 中文
        const csv = '\uFEFF' + toCSV(rows, columns)
        const filePath = await writeCSV(`${type}-${stamp()}.csv`, csv)
        uni.shareWithSystem({ filePath, success: () => {}, fail: () => {
          showToast({ title: '已写入 _doc/export/', icon: 'none' })
        } })
```

替换为：

```js
        // \uFEFF BOM：Excel 识别 UTF-8 中文
        const csv = '\uFEFF' + toCSV(rows, columns)
        const absPath = await writeCSV(`${type}-${stamp()}.csv`, csv)
        // plus.share.sendWithSystem：直接调系统分享面板发文件；
        // 失败不视为导出失败——文件已在公共下载目录，用户可自行获取
        plus.share.sendWithSystem({
          pictures: [absPath],
          href: '',
          title: ''
        }, () => {}, () => {
          showToast({ title: '分享面板调起失败，文件已保存到 下载/export 目录', icon: 'none' })
        })
```

要点：`uni.shareWithSystem({ filePath })` → `plus.share.sendWithSystem(options, successCB, errorCB)`，`pictures` 传 Task 2 返回的真实绝对路径；错误回调里的兜底提示不算导出失败。

- [ ] **Step 2: 运行测试确认全部通过（绿灯）**

Run: `node tests/data-export.test.js`
Expected: `3 passed, 0 failed`

---

### Task 4: 全量回归 + 提交

**Files:**
- Modify: 无（只运行验证与提交）

- [ ] **Step 1: 全量测试回归**

Run（PowerShell，仓库根目录）:

```powershell
Get-ChildItem tests\*.test.js | ForEach-Object { node $_.FullName; if ($LASTEXITCODE -ne 0) { exit 1 } }
```

Expected: 每个测试文件末尾输出 `N passed, 0 failed`，无任何 FAIL，整体退出码 0。重点关注 `csv.test.js`（toCSV 纯函数不受影响）、`pages.test.js`（data 页面注册不受影响）、`ui.test.js`。

- [ ] **Step 2: 提交**

```bash
git add app/pages/data/data.vue tests/data-export.test.js
git commit -m "fix(data): 导出文件改写公共下载目录并用系统分享，修复获取资源失败"
```

- [ ] **Step 3: 真机验收（需用户配合，无法自动化）**

按设计文档验收清单在 Android 真机验证：
1. 导出商品/库存/订单各一次，分享面板均能弹出
2. 微信发送 CSV，对方可打开，中文表头无乱码（BOM 生效）
3. 文件管理器 → Download/export 目录可见对应 CSV
4. 空库时提示"暂无数据可导出"

若验收通过，本计划即完成；若仍报错，将失败机型与报错文案带回，按设计文档错误处理表排查。
