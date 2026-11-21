# 模型管理（AI 配置导入）实施计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 在功能中心新增「模型管理」入口，用户可在设备上导入/切换多套 AI 模型服务配置（接口地址 + 模型名 + API Key），APK 内不再包含任何 Key。

**Architecture:** 新增 `app/utils/ai-settings.js` 作为配置唯一读写层（uni 本地存储，key `tillsense_ai_settings`）；`app/utils/ai.js` 改为从运行时配置读取 apiKey/baseUrl/model；新增单页面 `app/pages/ai/models.vue`（列表/表单同页切换）承载管理交互；功能中心与 AI 页增加引导入口。

**Tech Stack:** uni-app（Vue2 选项式 API）+ 项目自有组件（pos-icon / pos-feedback / 全局 pos-* 类）+ uni.scss 设计令牌 + Node ESM 测试（`node tests/xxx.test.js` 直接运行）。

**设计文档：** `docs/superpowers/specs/2026-11-21-ai-model-management-design.md`

**测试运行方式：** 在仓库根目录执行 `node tests/<file>.test.js`（tests/package.json 已是 `"type": "module"`）。输出末行 `<n> passed, <m> failed`，`failed > 0` 时进程退出码为 1。

**关键约定（所有任务通用）：**

- 循环依赖说明：`utils/ai-settings.js` 会 `import { normalizeHttpError } from './ai.js'`，而任务 4 后 `utils/ai.js` 会 `import { resolveActiveConfig } from './ai-settings.js'`。两处均为 hoisted 函数声明且只在调用期使用，ESM 循环依赖是安全的；任务 4 的测试会实际验证。
- `utils/ai-settings.js` 顶层不得触碰 `uni`，只在函数调用期访问（Node 测试通过 `globalThis.uni` 桩注入内存 storage）。
- 样式只用 `uni.scss` 设计令牌，禁止硬编码颜色；触控区高度 ≥ 84rpx；正文级辅助文字用 `$c-ink-500`。

---

### Task 1: `utils/ai.js` 导出 HTTP 错误归一化函数

**Files:**
- Modify: `app/utils/ai.js`（`requestAiAnalysis` 的 success 回调，约 293-307 行）
- Test: `tests/ai.test.js`

- [ ] **Step 1: 写失败测试**

在 `tests/ai.test.js` 顶部 import 列表（第 5-17 行）中加入 `normalizeHttpError`，并在最后一个 `await run(...)` 之前（约 99 行「请求：...」用例之前）追加：

```js
await run('错误归一化：优先透出服务端 message，再按状态码归类', () => {
  assert.equal(normalizeHttpError(401, { error: { message: 'bad key' } }), 'bad key')
  assert.equal(normalizeHttpError(422, { detail: [{ loc: ['body', 'model'], msg: 'field required' }] }), 'body.model: field required')
  assert.equal(normalizeHttpError(401, null), '鉴权失败，请检查 API Key 是否正确')
  assert.equal(normalizeHttpError(403, null), '鉴权失败，请检查 API Key 是否正确')
  assert.equal(normalizeHttpError(404, null), '接口地址或模型名不正确')
  assert.equal(normalizeHttpError(400, null), '接口地址或模型名不正确')
  assert.equal(normalizeHttpError(429, null), '额度不足或请求频率超限，请检查模型服务商账户')
  assert.equal(normalizeHttpError(402, null), '额度不足或请求频率超限，请检查模型服务商账户')
  assert.equal(normalizeHttpError(502, null), '模型服务暂时不可用，请稍后重试')
  assert.match(normalizeHttpError(418, null), /AI 服务请求失败（418）/)
})
```

- [ ] **Step 2: 运行确认失败**

Run: `node tests/ai.test.js`
Expected: `FAIL - 错误归一化：... normalizeHttpError is not ...`（或 import 报错），进程退出码 1。

- [ ] **Step 3: 重构实现**

在 `app/utils/ai.js` 中、`function apiUrl()` 之前插入：

```js
/**
 * 把 HTTP 非 2xx 响应归一化为用户可读文案。
 * 优先透出服务端 message（兼容 OpenAI 的 error.message 与 FastAPI 的 detail），
 * 无服务端信息时按状态码归类；测试连接与正式请求共用。
 */
export function normalizeHttpError(statusCode, data) {
  const body = data || {}
  let serverMessage = body.error && body.error.message
  if (!serverMessage && typeof body.detail === 'string') serverMessage = body.detail
  if (!serverMessage && Array.isArray(body.detail)) {
    serverMessage = body.detail.map(d => `${(d.loc || []).join('.')}: ${d.msg}`).join('; ')
  }
  if (serverMessage) return serverMessage
  if ([401, 403].includes(statusCode)) return '鉴权失败，请检查 API Key 是否正确'
  if ([400, 404].includes(statusCode)) return '接口地址或模型名不正确'
  if ([402, 429].includes(statusCode)) return '额度不足或请求频率超限，请检查模型服务商账户'
  if (statusCode >= 500) return '模型服务暂时不可用，请稍后重试'
  return `AI 服务请求失败（${statusCode}）`
}
```

同时把 `requestAiAnalysis` success 回调中的这段（原 293-307 行）：

```js
      if (res.statusCode < 200 || res.statusCode >= 300) {
        // 兼容两种错误格式：OpenAI 的 error.message 与 FastAPI 的 detail（字符串或数组）。
        const data = res.data || {}
        let serverMessage = data.error && data.error.message
        if (!serverMessage && typeof data.detail === 'string') serverMessage = data.detail
        if (!serverMessage && Array.isArray(data.detail)) {
          serverMessage = data.detail.map(d => `${(d.loc || []).join('.')}: ${d.msg}`).join('; ')
        }
        const message = serverMessage || `AI 服务请求失败（${res.statusCode}）`
        const err = makeError(message, 'AI_HTTP_ERROR')
        err.statusCode = res.statusCode
        reject(err)
        return
      }
```

替换为：

```js
      if (res.statusCode < 200 || res.statusCode >= 300) {
        const err = makeError(normalizeHttpError(res.statusCode, res.data), 'AI_HTTP_ERROR')
        err.statusCode = res.statusCode
        reject(err)
        return
      }
```

- [ ] **Step 4: 运行确认通过**

Run: `node tests/ai.test.js`
Expected: 全部 `ok`，`0 failed`。

- [ ] **Step 5: 提交**

```bash
git add app/utils/ai.js tests/ai.test.js
git commit -m "refactor: 导出 AI HTTP 错误归一化函数 normalizeHttpError"
```

---

### Task 2: `utils/ai-settings.js` 存储层与纯函数

**Files:**
- Create: `app/utils/ai-settings.js`
- Test: `tests/ai-settings.test.js`

- [ ] **Step 1: 写失败测试**

新建 `tests/ai-settings.test.js`：

```js
import assert from 'node:assert'

// 内存 storage 桩：ai-settings.js 只在函数调用期访问 uni，导入顺序无关
const storage = new Map()
globalThis.uni = {
  getStorageSync: k => (storage.has(k) ? storage.get(k) : ''),
  setStorageSync: (k, v) => storage.set(k, v),
  removeStorageSync: k => storage.delete(k)
}

const {
  listPresets, savePreset, deletePreset,
  getActiveId, setActiveId, resolveActiveConfig,
  validatePresetInput, maskApiKey, defaultPresetForm
} = await import('../app/utils/ai-settings.js')

let passed = 0, failed = 0
async function run(name, fn) {
  try { await fn(); passed++; console.log(`  ok - ${name}`) }
  catch (e) { failed++; console.error(`  FAIL - ${name}: ${e.message}`) }
}

const BASE = { name: '测试配置', baseUrl: 'https://gw.example.com/v1', model: 'test-model', apiKey: 'sk-test1234567890' }

await run('校验：必填与 URL 格式规则', () => {
  assert.equal(validatePresetInput(BASE), null)
  assert.match(validatePresetInput({ ...BASE, name: ' ' }), /配置名称/)
  assert.match(validatePresetInput({ ...BASE, baseUrl: '' }), /接口地址/)
  assert.match(validatePresetInput({ ...BASE, baseUrl: 'ftp://x' }), /http/)
  assert.match(validatePresetInput({ ...BASE, model: '' }), /模型名称/)
  assert.match(validatePresetInput({ ...BASE, apiKey: '' }), /API Key/)
})

await run('脱敏：保留前 3 后 4，短 Key 全遮', () => {
  assert.equal(maskApiKey('sk-abcdefghij'), 'sk-****ghij')
  assert.equal(maskApiKey('abc'), '****')
  assert.equal(maskApiKey(''), '')
})

await run('保存：新增自动补 id/createdAt 并设为生效', () => {
  const preset = savePreset(BASE)
  assert.ok(preset.id.startsWith('p_'))
  assert.ok(preset.createdAt > 0)
  assert.equal(getActiveId(), preset.id)
  assert.equal(resolveActiveConfig().apiKey, 'sk-test1234567890')
  assert.equal(resolveActiveConfig().baseUrl, 'https://gw.example.com/v1')
})

await run('保存：更新保留原 id 与 createdAt，地址尾部斜杠被去除', () => {
  const first = savePreset(BASE)
  const updated = savePreset({ ...BASE, id: first.id, baseUrl: 'https://gw.example.com/v1/', name: '改名' })
  assert.equal(updated.id, first.id)
  assert.equal(updated.createdAt, first.createdAt)
  assert.equal(updated.name, '改名')
  assert.equal(updated.baseUrl, 'https://gw.example.com/v1')
  assert.equal(listPresets().length, 1)
})

await run('切换：setActiveId 只接受存在的预设', () => {
  const a = savePreset(BASE)
  const b = savePreset({ ...BASE, name: '第二套', model: 'm2' })
  assert.equal(setActiveId('p_not_exist'), false)
  assert.equal(setActiveId(b.id), true)
  assert.equal(resolveActiveConfig().model, 'm2')
  assert.ok(a.id && b.id)
})

await run('删除：删除生效预设自动转移到剩余第一个，清空后复位', () => {
  const a = savePreset(BASE)
  const b = savePreset({ ...BASE, name: '第二套' })
  setActiveId(b.id)
  deletePreset(b.id)
  assert.equal(getActiveId(), a.id)
  deletePreset(a.id)
  assert.equal(getActiveId(), '')
  assert.equal(resolveActiveConfig(), null)
  assert.equal(listPresets().length, 0)
})

await run('损坏数据：解析失败自动重置为空配置', () => {
  savePreset(BASE)
  storage.set('tillsense_ai_settings', 'garbage-string')
  assert.deepEqual(listPresets(), [])
  assert.equal(getActiveId(), '')
  // 再次保存恢复正常
  const p = savePreset(BASE)
  assert.equal(getActiveId(), p.id)
})

await run('默认表单：预填 AI_CONFIG 的地址与模型，不含 Key', () => {
  const form = defaultPresetForm()
  assert.equal(form.name, '')
  assert.equal(form.apiKey, '')
  assert.ok(form.baseUrl.startsWith('http'))
  assert.ok(form.model.length > 0)
})

console.log(`\n${passed} passed, ${failed} failed`)
if (failed > 0) process.exit(1)
```

- [ ] **Step 2: 运行确认失败**

Run: `node tests/ai-settings.test.js`
Expected: import 失败（`Cannot find module .../ai-settings.js`），退出码 1。

- [ ] **Step 3: 实现模块**

新建 `app/utils/ai-settings.js`：

```js
/**
 * AI 模型配置管理：多套预设（接口地址 / 模型名 / API Key）的本地存储层。
 *
 * 设计要点：
 * - Key 只存应用私有 storage，不进 SQLite、不进导出、不写日志
 * - uni 仅在函数调用期访问（模块顶层不触碰），Node 测试可通过 globalThis.uni 注入内存桩
 * - storage 数据损坏（解析失败 / 结构不符）时自动重置为空配置，不抛错
 */
import { normalizeHttpError } from './ai.js'
import { AI_CONFIG } from '../config/ai.js'

const STORAGE_KEY = 'tillsense_ai_settings'

function makeError(message) {
  return new Error(message)
}

function emptyStore() {
  return { presets: [], activeId: '' }
}

/** 宽松解析：任何不符结构的数据都视为空配置（自动重置语义）。 */
function parseStore(raw) {
  if (!raw || typeof raw !== 'object' || !Array.isArray(raw.presets)) return emptyStore()
  const presets = raw.presets.filter(p => p && typeof p === 'object' && String(p.id || ''))
  const activeId = presets.some(p => p.id === raw.activeId) ? raw.activeId : ''
  return { presets, activeId }
}

function readStore() {
  let raw = null
  try {
    if (typeof uni !== 'undefined' && uni && typeof uni.getStorageSync === 'function') {
      raw = uni.getStorageSync(STORAGE_KEY)
    }
  } catch (e) {
    raw = null
  }
  return parseStore(raw)
}

function writeStore(store) {
  if (typeof uni === 'undefined' || !uni || typeof uni.setStorageSync !== 'function') return
  uni.setStorageSync(STORAGE_KEY, store)
}

function makeId() {
  return `p_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`
}

/** 表单校验：返回第一条错误文案，全部通过返回 null。 */
export function validatePresetInput(input) {
  const name = String((input && input.name) || '').trim()
  const baseUrl = String((input && input.baseUrl) || '').trim()
  const model = String((input && input.model) || '').trim()
  const apiKey = String((input && input.apiKey) || '').trim()
  if (!name) return '请填写配置名称'
  if (!baseUrl) return '请填写接口地址'
  if (!/^https?:\/\/.+/i.test(baseUrl)) return '接口地址需以 http(s):// 开头'
  if (!model) return '请填写模型名称'
  if (!apiKey) return '请填写 API Key'
  return null
}

/** 展示脱敏：保留前 3 后 4，中间以 **** 代替；过短或为空时全遮。 */
export function maskApiKey(key) {
  const s = String(key || '').trim()
  if (s.length <= 7) return s ? '****' : ''
  return `${s.slice(0, 3)}****${s.slice(-4)}`
}

export function listPresets() {
  return readStore().presets.map(p => ({ ...p }))
}

export function getActiveId() {
  return readStore().activeId
}

/** 切换生效预设；id 不存在时返回 false 不写入。 */
export function setActiveId(id) {
  const store = readStore()
  if (!store.presets.some(p => p.id === id)) return false
  store.activeId = id
  writeStore(store)
  return true
}

/** 当前生效配置（apiKey/baseUrl/model）；无生效预设返回 null。 */
export function resolveActiveConfig() {
  const store = readStore()
  const preset = store.presets.find(p => p.id === store.activeId)
  if (!preset) return null
  return {
    apiKey: String(preset.apiKey || '').trim(),
    baseUrl: String(preset.baseUrl || '').trim(),
    model: String(preset.model || '').trim()
  }
}

/** 新增或更新预设并设为当前生效；校验不过抛错（页面先经 validatePresetInput）。 */
export function savePreset(input) {
  const err = validatePresetInput(input)
  if (err) throw makeError(err)
  const store = readStore()
  const name = String(input.name).trim()
  const baseUrl = String(input.baseUrl).trim().replace(/\/+$/, '')
  const model = String(input.model).trim()
  const apiKey = String(input.apiKey).trim()
  const existing = input.id ? store.presets.find(p => p.id === input.id) : null
  if (existing) {
    existing.name = name
    existing.baseUrl = baseUrl
    existing.model = model
    existing.apiKey = apiKey
    store.activeId = existing.id
    writeStore(store)
    return { ...existing }
  }
  const preset = { id: makeId(), name, baseUrl, model, apiKey, createdAt: Date.now() }
  store.presets.push(preset)
  store.activeId = preset.id
  writeStore(store)
  return { ...preset }
}

/** 删除预设；若删除的是当前生效项，自动切换到剩余第一个，无剩余则清空。 */
export function deletePreset(id) {
  const store = readStore()
  store.presets = store.presets.filter(p => p.id !== id)
  if (store.activeId === id) {
    store.activeId = store.presets.length ? store.presets[0].id : ''
  }
  writeStore(store)
}

/** 新建预设表单的默认填充值（取自 AI_CONFIG，不含 Key）。 */
export function defaultPresetForm() {
  return {
    id: null,
    name: '',
    baseUrl: String(AI_CONFIG.BASE_URL || ''),
    model: String(AI_CONFIG.MODEL || ''),
    apiKey: ''
  }
}
```

- [ ] **Step 4: 运行确认通过**

Run: `node tests/ai-settings.test.js`
Expected: 全部 `ok`，`0 failed`（`normalizeHttpError` 尚未被本文件调用，循环依赖此刻单向不触发）。

- [ ] **Step 5: 提交**

```bash
git add app/utils/ai-settings.js tests/ai-settings.test.js
git commit -m "feat: 新增 AI 模型配置存储层 ai-settings（多预设 CRUD/切换/脱敏）"
```

---

### Task 3: `testConnection` 连接测试

**Files:**
- Modify: `app/utils/ai-settings.js`（文件末尾追加）
- Test: `tests/ai-settings.test.js`

- [ ] **Step 1: 写失败测试**

在 `tests/ai-settings.test.js` 顶部 import 解构中加入 `testConnection`，并在最后一个 `await run(...)` 前追加：

```js
await run('测试连接：成功时 resolve true，请求体为最小 ping', async () => {
  let captured = null
  const previousUni = globalThis.uni
  globalThis.uni = {
    getStorageSync: k => (storage.has(k) ? storage.get(k) : ''),
    setStorageSync: (k, v) => storage.set(k, v),
    request(options) {
      captured = options
      options.success({ statusCode: 200, data: { choices: [] } })
    }
  }
  try {
    const ok = await testConnection({ baseUrl: 'https://gw.example.com/v1/', apiKey: 'sk-x', model: 'm' })
    assert.equal(ok, true)
    assert.equal(captured.url, 'https://gw.example.com/v1/chat/completions')
    assert.equal(captured.data.max_tokens, 1)
    assert.equal(captured.data.model, 'm')
    assert.equal(captured.header.Authorization, 'Bearer sk-x')
  } finally {
    globalThis.uni = previousUni
  }
})

await run('测试连接：失败时 reject 归一化文案', async () => {
  const previousUni = globalThis.uni
  globalThis.uni = {
    getStorageSync: k => (storage.has(k) ? storage.get(k) : ''),
    setStorageSync: (k, v) => storage.set(k, v),
    request(options) {
      options.success({ statusCode: 401, data: {} })
    }
  }
  try {
    await assert.rejects(
      testConnection({ baseUrl: 'https://gw.example.com/v1', apiKey: 'sk-x', model: 'm' }),
      e => /鉴权失败/.test(e.message)
    )
  } finally {
    globalThis.uni = previousUni
  }
})

await run('测试连接：网络失败与本地校验失败', async () => {
  const previousUni = globalThis.uni
  globalThis.uni = {
    getStorageSync: k => (storage.has(k) ? storage.get(k) : ''),
    setStorageSync: (k, v) => storage.set(k, v),
    request(options) {
      options.fail({ errMsg: 'request:fail timeout' })
    }
  }
  try {
    await assert.rejects(
      testConnection({ baseUrl: 'https://gw.example.com', apiKey: 'sk-x', model: 'm' }),
      e => /网络请求失败/.test(e.message)
    )
    await assert.rejects(
      testConnection({ baseUrl: 'bad-url', apiKey: 'sk-x', model: 'm' }),
      e => /http/.test(e.message)
    )
  } finally {
    globalThis.uni = previousUni
  }
})
```

- [ ] **Step 2: 运行确认失败**

Run: `node tests/ai-settings.test.js`
Expected: `FAIL - 测试连接：... testConnection is not defined`，退出码 1。

- [ ] **Step 3: 实现**

在 `app/utils/ai-settings.js` 末尾追加：

```js
/**
 * 测试连接：用表单当前值发一条 max_tokens=1 的最小请求。
 * 成功 resolve true；失败 reject 归一化后的 Error（与正式请求文案一致）。
 */
export function testConnection({ baseUrl, apiKey, model }) {
  const err = validatePresetInput({ name: 'x', baseUrl, model, apiKey })
  if (err) return Promise.reject(makeError(err))
  const base = String(baseUrl).trim().replace(/\/+$/, '')
  const url = /\/chat\/completions$/.test(base) ? base : `${base}/chat/completions`
  return new Promise((resolve, reject) => {
    uni.request({
      url,
      method: 'POST',
      timeout: 15000,
      header: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${String(apiKey).trim()}`
      },
      data: { model: String(model).trim(), messages: [{ role: 'user', content: 'ping' }], max_tokens: 1 },
      success(res) {
        if (res.statusCode < 200 || res.statusCode >= 300) {
          reject(makeError(normalizeHttpError(res.statusCode, res.data)))
          return
        }
        resolve(true)
      },
      fail(e) {
        const detail = e && (e.errMsg || e.message)
        reject(makeError(detail ? `网络请求失败：${detail}` : '网络请求失败，请检查接口地址与网络'))
      }
    })
  })
}
```

- [ ] **Step 4: 运行确认通过**

Run: `node tests/ai-settings.test.js`
Expected: 全部 `ok`，`0 failed`。此时 `normalizeHttpError` 的循环导入开始生效（ai-settings → ai.js → ai-settings），两个文件均只有 hoisted 函数声明被跨模块调用，安全。

- [ ] **Step 5: 提交**

```bash
git add app/utils/ai-settings.js tests/ai-settings.test.js
git commit -m "feat: ai-settings 增加 testConnection 最小请求连通性测试"
```

---

### Task 4: `utils/ai.js` 接入运行时配置

**Files:**
- Modify: `app/utils/ai.js`（import 区、`apiUrl`、`isAiConfigured`、`requestAiAnalysis`）
- Test: `tests/ai.test.js`

- [ ] **Step 1: 写失败测试**

1. 在 `tests/ai.test.js` import 区加入：

```js
import { isAiConfigured } from '../app/utils/ai.js'
import { savePreset as savePresetConfig } from '../app/utils/ai-settings.js'
```

（`isAiConfigured` 是 `ai.js` 既有导出，直接补进现有解构即可；`savePresetConfig` 用于配置桩写入生效预设。）

2. 在文件顶部 helper 区（`const read = ...` 之后）加入配置桩：

```js
/** 运行时配置桩：内存 storage + 一个生效预设；返回对象可与 request 桩合并成 globalThis.uni。 */
function makeTestConfig() {
  const storage = new Map()
  const uniStub = {
    getStorageSync: k => (storage.has(k) ? storage.get(k) : ''),
    setStorageSync: (k, v) => storage.set(k, v),
    removeStorageSync: k => storage.delete(k)
  }
  return {
    uni: uniStub,
    setup() {
      savePresetConfig({ name: '测试配置', baseUrl: 'https://gw.example.com/v1', model: 'test-model', apiKey: 'test-demo-key' })
    }
  }
}
```

3. 把现有 7 处 `AI_CONFIG.API_KEY = 'test-demo-key'` 模式机械替换。旧模式（行 99-128、130-156、158-194、226-246、258-282、287-302、307-323、328-348 附近，共 7 处）：

```js
  const previousKey = AI_CONFIG.API_KEY
  const previousUni = globalThis.uni
  AI_CONFIG.API_KEY = 'test-demo-key'
  globalThis.uni = {
    request(options) { /* 各用例原有断言与 success/fail 调用，保持不变 */ }
  }
  try {
    // ...原有断言...
  } finally {
    AI_CONFIG.API_KEY = previousKey
    globalThis.uni = previousUni
  }
```

新模式：

```js
  const previousUni = globalThis.uni
  const cfg = makeTestConfig()
  cfg.setup()
  globalThis.uni = {
    ...cfg.uni,
    request(options) { /* 各用例原有断言与 success/fail 调用，保持不变 */ }
  }
  try {
    // ...原有断言...
  } finally {
    globalThis.uni = previousUni
  }
```

4. 第一处（「请求：通过 Authorization Bearer 发送 Key...」）的 request 断言同步修正为运行时配置来源：

```js
    request(options) {
      assert.equal(options.url, 'https://gw.example.com/v1/chat/completions')
      assert.equal(options.header.Authorization, 'Bearer test-demo-key')
      assert.equal(options.data.response_format.type, 'json_object')
      assert.equal(options.data.model, 'test-model')
      assert.equal(options.data.messages.length, 2)
      assert.equal(options.data.messages[0].role, 'system')
      assert.equal(options.data.messages[1].role, 'user')
      options.success({
        statusCode: 200,
        data: { choices: [{ message: { content: '{"analysis":"请求成功","cards":[]}' } }] }
      })
    }
```

5. 文件末尾追加未配置用例：

```js
await run('请求：未导入配置时提示前往模型管理', async () => {
  const previousUni = globalThis.uni
  const storage = new Map()
  globalThis.uni = {
    getStorageSync: k => (storage.has(k) ? storage.get(k) : ''),
    setStorageSync: (k, v) => storage.set(k, v)
  }
  try {
    assert.equal(isAiConfigured(), false)
    await assert.rejects(
      requestAiAnalysis({ question: '分析经营', context: { restockCandidates: [] } }),
      e => e.code === 'AI_KEY_MISSING' && /模型管理/.test(e.message)
    )
  } finally {
    globalThis.uni = previousUni
  }
})
```

- [ ] **Step 2: 运行确认失败**

Run: `node tests/ai.test.js`
Expected: 多个请求类用例 FAIL（`AI_KEY_MISSING` 报错，因配置来源已计划改为 storage 而测试仍写 AI_CONFIG），退出码 1。

- [ ] **Step 3: 实现**

`app/utils/ai.js`：

1. import 区加入：

```js
import { resolveActiveConfig } from './ai-settings.js'
```

2. `apiUrl` 改为接收 base 参数：

```js
function apiUrl(base) {
  const b = String(base || '').replace(/\/+$/, '')
  return /\/chat\/completions$/.test(b) ? b : `${b}/chat/completions`
}
```

3. `isAiConfigured` 与错误文案：

```js
export function isAiConfigured() {
  return Boolean(resolveActiveConfig())
}
```

4. `requestAiAnalysis` 开头与请求体改为：

```js
export function requestAiAnalysis({ question, context }) {
  const config = resolveActiveConfig()
  if (!config) {
    return Promise.reject(makeError('尚未导入模型配置，请到「功能 → 模型管理」添加', 'AI_KEY_MISSING'))
  }
  return new Promise((resolve, reject) => {
    uni.request({
      url: apiUrl(config.baseUrl),
      method: 'POST',
      timeout: Number(AI_CONFIG.REQUEST_TIMEOUT) || 45000,
      header: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${config.apiKey}`
      },
      data: {
        model: config.model,
        messages: requestMessages(question, context),
        temperature: 0.2,
        max_tokens: Number(AI_CONFIG.MAX_TOKENS) || 1200,
        response_format: { type: 'json_object' }
      },
```

（success / fail 回调保持 Task 1 后的状态不变。）

- [ ] **Step 4: 运行确认通过**

Run: `node tests/ai.test.js && node tests/ai-settings.test.js`
Expected: 两文件全部 `ok`，`0 failed`（此处同时验证循环依赖在 Node 下可用）。

- [ ] **Step 5: 提交**

```bash
git add app/utils/ai.js tests/ai.test.js
git commit -m "feat: AI 请求改用运行时模型配置（ai-settings），不再读内置 Key"
```

---

### Task 5: 清理 `config/ai.js`

**Files:**
- Modify: `app/config/ai.js`（整文件重写）

- [ ] **Step 1: 重写文件**

```js
/**
 * AI 接入配置（仅保留非敏感默认值）。
 *
 * API Key 不再写进代码：请在 App 内「功能 → 模型管理」导入接口地址、
 * 模型名与 API Key，配置仅存设备本地，不会打包进安装包或随备份导出。
 * 这里的 BASE_URL / MODEL 仅作为新建配置时的表单默认值。
 */
export const AI_CONFIG = {
  API_KEY: '',
  BASE_URL: 'https://api-gateway.openagents.org/v1',
  MODEL: 'deepseek-v4.1-flash',
  REQUEST_TIMEOUT: 120000,
  MAX_TOKENS: 4000
}
```

- [ ] **Step 2: 全局确认无残留内置 Key 引导**

Run: `grep -rn "填写 AI_CONFIG.API_KEY\|临时把 API Key\|API_KEY: ''" app tests --include=*.js --include=*.vue`
Expected: `config/ai.js` 仅剩 `API_KEY: ''` 一处；无其他文件引导在代码里填 Key。

- [ ] **Step 3: 回归测试**

Run: `node tests/ai.test.js && node tests/ai-settings.test.js`
Expected: 全部 `ok`（`defaultPresetForm` 依赖 BASE_URL/MODEL 仍在）。

- [ ] **Step 4: 提交**

```bash
git add app/config/ai.js
git commit -m "chore: 移除 config/ai.js 内置 Key 引导注释，指向模型管理页"
```

---

### Task 6: 模型管理页面与注册

**Files:**
- Create: `app/pages/ai/models.vue`
- Modify: `app/pages.json`（pages 数组，restock 之后插入）
- Test: `tests/pages.test.js`

- [ ] **Step 1: 写失败测试**

在 `tests/pages.test.js` 的「AI：交互页与补货确认页已注册...」用例（42-49 行）中补一行断言：

```js
  assert.ok(registered.has('pages/ai/models'), '模型管理页未注册')
```

Run: `node tests/pages.test.js`
Expected: `FAIL - AI：... 模型管理页未注册`，退出码 1。

- [ ] **Step 2: 注册页面**

`app/pages.json` 在 `pages/ai/restock` 条目后插入：

```json
    {
      "path": "pages/ai/models",
      "style": { "navigationStyle": "custom" }
    },
```

- [ ] **Step 3: 创建页面**

新建 `app/pages/ai/models.vue`（完整文件）：

```vue
<template>
  <view class="pos-app pos-app--safe">
    <view class="pos-topbar">
      <view class="pos-topbar__left">
        <view class="pos-iconbtn" hover-class="card-press" :hover-stay-time="80" @click="goBack">
          <pos-icon name="chevron-left" :size="20" />
        </view>
        <view class="pos-topbar__titles">
          <view class="pos-page-title">模型管理</view>
        </view>
      </view>
    </view>

    <!-- 列表视图 -->
    <view v-if="view === 'list'" class="pos-body md-body">
      <view class="pos-card md-card">
        <view v-if="!presets.length" class="md-empty">
          <text class="md-empty__title">还没有模型配置</text>
          <text class="md-empty__desc">添加服务商的接口地址、模型名与 API Key，AI 功能即可使用；Key 只保存在本机，不会打进安装包。</text>
        </view>
        <view
          v-for="p in presets" :key="p.id"
          class="md-row"
          hover-class="card-press"
          :hover-stay-time="80"
          @click="activate(p)"
        >
          <view class="md-row__main">
            <view class="md-row__name-line">
              <text class="md-row__name">{{ p.name }}</text>
              <view v-if="p.id === activeId" class="pos-chip md-chip-on">使用中</view>
            </view>
            <text class="md-row__desc">{{ p.model }} · {{ maskApiKey(p.apiKey) }}</text>
          </view>
          <view class="md-row__edit" hover-class="card-press" :hover-stay-time="80" @click.stop="editPreset(p)">
            <pos-icon name="chevron-right" :size="16" color="#6B7280" />
          </view>
        </view>
      </view>

      <view class="pos-btn pos-btn--lg pos-btn--soft md-add" hover-class="card-press" @click="addPreset">
        <pos-icon name="plus" :size="18" color="#1E40AF" />
        新增配置
      </view>

      <text class="md-tip">API Key 仅保存在本机应用存储中，不会随数据导出或备份带出。</text>
    </view>

    <!-- 表单视图 -->
    <view v-else class="pos-body md-body">
      <view class="pos-card md-card">
        <view class="pos-field">
          <text class="pos-label">配置名称</text>
          <input class="pos-input" v-model="form.name" placeholder="如：DeepSeek 官方" placeholder-class="pos-ph" />
        </view>
        <view class="pos-field">
          <text class="pos-label">接口地址</text>
          <input class="pos-input" v-model="form.baseUrl" placeholder="https://api.deepseek.com" placeholder-class="pos-ph" />
        </view>
        <view class="pos-field">
          <text class="pos-label">模型名称</text>
          <input class="pos-input" v-model="form.model" placeholder="如 deepseek-chat" placeholder-class="pos-ph" />
        </view>
        <view class="pos-field">
          <text class="pos-label">API Key</text>
          <input class="pos-input" v-model="form.apiKey" password placeholder="仅保存在本机" placeholder-class="pos-ph" />
        </view>
        <text v-if="formError" class="md-form-error">{{ formError }}</text>

        <view class="md-test-row">
          <view class="md-test-btn" :class="{ 'is-disabled': testing }" hover-class="card-press" :hover-stay-time="80" @click="runTest">
            {{ testing ? '测试中…' : '测试连接' }}
          </view>
          <text v-if="testResult" class="md-test-result" :class="testResult.ok ? 'is-ok' : 'is-bad'">{{ testResult.text }}</text>
        </view>
      </view>

      <view v-if="form.id" class="md-remove" @click="removePreset">删除该配置</view>
    </view>

    <!-- 吸底操作（仅表单视图） -->
    <view v-if="view === 'form'" class="md-foot">
      <view class="pos-btn pos-btn--lg md-foot__save" @click="submitPreset">
        <pos-icon name="check" :size="18" color="#FFFFFF" />
        保存并启用
      </view>
    </view>

    <pos-feedback />
  </view>
</template>

<script>
import { showModal, showToast } from '@/utils/feedback.js'
import {
  listPresets, savePreset, deletePreset,
  getActiveId, setActiveId,
  validatePresetInput, maskApiKey, testConnection, defaultPresetForm
} from '@/utils/ai-settings.js'

/** 功能中心 → 模型管理：多套 AI 服务预设的导入、切换、编辑、删除与连通性测试 */
export default {
  data() {
    return {
      view: 'list',
      presets: [],
      activeId: '',
      form: defaultPresetForm(),
      formError: '',
      testing: false,
      testResult: null
    }
  },
  onShow() {
    this.load()
  },
  methods: {
    maskApiKey,
    goBack() {
      uni.navigateBack()
    },
    load() {
      this.presets = listPresets()
      this.activeId = getActiveId()
    },
    activate(p) {
      if (p.id === this.activeId) return
      setActiveId(p.id)
      this.load()
      showToast({ title: `已切换为「${p.name}」`, icon: 'success' })
    },
    addPreset() {
      this.form = defaultPresetForm()
      this.formError = ''
      this.testResult = null
      this.view = 'form'
    },
    editPreset(p) {
      this.form = { id: p.id, name: p.name, baseUrl: p.baseUrl, model: p.model, apiKey: p.apiKey }
      this.formError = ''
      this.testResult = null
      this.view = 'form'
    },
    backToList() {
      this.view = 'list'
      this.load()
    },
    submitPreset() {
      this.formError = validatePresetInput(this.form)
      if (this.formError) return
      try {
        const preset = savePreset(this.form)
        this.backToList()
        showToast({ title: `已保存并启用「${preset.name}」`, icon: 'success' })
      } catch (e) {
        this.formError = e && e.message ? e.message : '保存失败，请重试'
      }
    },
    async runTest() {
      if (this.testing) return
      const err = validatePresetInput(this.form)
      if (err) {
        this.formError = err
        this.testResult = null
        return
      }
      this.testing = true
      this.testResult = null
      try {
        await testConnection(this.form)
        this.testResult = { ok: true, text: '连接成功，模型可用' }
      } catch (e) {
        this.testResult = { ok: false, text: e && e.message ? e.message : '连接失败' }
      } finally {
        this.testing = false
      }
    },
    removePreset() {
      showModal({
        title: '删除配置',
        content: `确定删除「${this.form.name}」？删除后 AI 将无法使用该配置。`,
        success: ({ confirm }) => {
          if (!confirm) return
          deletePreset(this.form.id)
          this.backToList()
          showToast({ title: '已删除', icon: 'success' })
        }
      })
    }
  }
}
</script>

<style lang="scss" scoped>
.md-body { padding-bottom: 48rpx; }
.md-card { margin-top: 24rpx; }

/* 空状态 */
.md-empty { padding: 40rpx 8rpx 24rpx; display: flex; flex-direction: column; gap: 12rpx; }
.md-empty__title { font-size: 33rpx; font-weight: 600; color: $color-ink; }
.md-empty__desc { font-size: 27rpx; color: $c-ink-500; line-height: 1.5; }

/* 预设行卡：主信息 + 编辑入口，整行可点击切换生效 */
.md-row {
  display: flex; align-items: center; gap: 20rpx;
  min-height: 84rpx;
  padding: 24rpx 0;
  border-bottom: $line;
}
.md-row:last-child { border-bottom: none; }
.md-row__main { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 8rpx; }
.md-row__name-line { display: flex; align-items: center; gap: 16rpx; }
.md-row__name { font-size: 33rpx; font-weight: 600; color: $color-ink; }
.md-chip-on { font-size: 25rpx; }
.md-row__desc { font-size: 27rpx; color: $c-ink-500; }
.md-row__edit {
  width: 64rpx; height: 84rpx; flex: 0 0 64rpx;
  display: flex; align-items: center; justify-content: flex-end;
}

.md-add {
  margin-top: 32rpx;
  display: flex; align-items: center; justify-content: center; gap: 12rpx;
}
.md-tip { display: block; margin: 24rpx 4rpx 0; font-size: 25rpx; color: $c-ink-500; line-height: 1.5; }

/* 表单：校验错误紧贴输入区，测试连接次级按钮 + 行内结果 */
.md-form-error { display: block; margin-top: 8rpx; font-size: 27rpx; color: $c-error; }
.md-test-row { display: flex; align-items: center; gap: 20rpx; margin-top: 28rpx; flex-wrap: wrap; }
.md-test-btn {
  min-height: 84rpx;
  padding: 0 28rpx;
  display: flex; align-items: center;
  background: $c-primary-50;
  border: 1rpx solid $c-primary-200;
  border-radius: $r-sm;
  color: $c-primary-700;
  font-size: 31rpx;
}
.md-test-btn.is-disabled { opacity: 0.6; }
.md-test-result { font-size: 27rpx; }
.md-test-result.is-ok { color: $c-success; }
.md-test-result.is-bad { color: $c-error; }

.md-remove { margin-top: 32rpx; padding: 28rpx 0; text-align: center; font-size: 31rpx; color: $c-error; }

/* 吸底保存 */
.md-foot {
  position: fixed; left: 0; right: 0; bottom: 0;
  padding: 20rpx 32rpx;
  padding-bottom: calc(20rpx + env(safe-area-inset-bottom));
  background: $c-paper;
  box-shadow: $shadow-float;
}
.md-foot__save {
  width: 100%;
  display: flex; align-items: center; justify-content: center; gap: 12rpx;
  background: $c-primary-600;
  color: #FFFFFF;
}
</style>
```

- [ ] **Step 4: 运行确认通过**

Run: `node tests/pages.test.js`
Expected: 全部 `ok`（含「路径合法且对应 .vue 文件存在」对新页面的校验），`0 failed`。

- [ ] **Step 5: 提交**

```bash
git add app/pages/ai/models.vue app/pages.json tests/pages.test.js
git commit -m "feat: 新增模型管理页（预设列表/表单/测试连接），注册到 pages.json"
```

---

### Task 7: 功能中心入口

**Files:**
- Modify: `app/pages/more/more.vue`（data 中 groups 数组）

- [ ] **Step 1: 新增分组**

在 `more.vue` 的 `groups` 数组末尾（「商品与供货」分组之后）追加：

```js
        {
          title: 'AI 辅助',
          items: [
            { name: '模型管理', desc: '导入 API Key · 管理模型服务', icon: 'gear', url: '/pages/ai/models' }
          ]
        }
```

- [ ] **Step 2: 确认图标类型可用**

Run: `grep -o "\"gear[-a-z]*\"" app/node_modules/@dcloudio/uni-ui/lib/uni-icons/uniiconsfont/uniicons_fontvue.css | head -5`（若无该文件，改查 `app/node_modules/@dcloudio/uni-ui/lib/uni-icons/uniicons.js` 中的 type 定义）
Expected: 存在 `gear` 或 `gear-filled` 类型；若两者都不存在，改用已确认存在的 `'list'` 同款风格图标 `settings`（同样需 grep 确认，确认失败则回退 `gear-filled`→`gear`→`settings` 顺序择一）。

- [ ] **Step 3: 真机路径自查**

页面无需新增 import（`uni.navigateTo` 已在 `go(item)` 中）。人工检查：入口行高由现有 `.nav-row` 的 `padding: 24rpx 0` 决定，无需改动。

- [ ] **Step 4: 提交**

```bash
git add app/pages/more/more.vue
git commit -m "feat: 功能中心新增「AI 辅助 → 模型管理」入口"
```

---

### Task 8: AI 页未配置引导

**Files:**
- Modify: `app/pages/ai/ai.vue`（模板 15-77 行区域、script data/methods、错误分支 216-218 行、style 区）

- [ ] **Step 1: 模板加入引导卡片**

在 `<view class="ai-chat">` 开标签后、消息 `v-for` 之前插入：

```html
        <view v-if="!configured" class="ai-guide">
          <view class="ai-guide__head">
            <pos-icon name="sparkles" :size="16" color="#1D4ED8" />
            <text class="ai-guide__title">尚未导入模型配置</text>
          </view>
          <text class="ai-guide__desc">请在「功能 → 模型管理」中添加接口地址、模型名与 API Key，配置仅保存在本机。</text>
          <view class="ai-guide__btn" hover-class="card-press" @click="goModels">去导入模型配置</view>
        </view>
```

- [ ] **Step 2: script 改动**

1. import 区（`@/utils/ai.js` 的解构中）加入 `isAiConfigured`：

```js
import {
  AI_RESTOCK_RESULT_KEY,
  analyzeBusinessQuestion,
  applyRestockCompletion,
  isAiConfigured,
  loadBusinessContext
} from '@/utils/ai.js'
```

2. `data()` 中加入 `configured: false`。

3. 页面若已有 `onShow` 钩子则在其中加一行；没有则新增钩子：

```js
  onShow() {
    this.configured = isAiConfigured()
  },
```

4. methods 中加入：

```js
    goModels() {
      uni.navigateTo({ url: '/pages/ai/models' })
    },
```

5. 把错误分支（约 216-218 行）：

```js
        if (e && e.code === 'AI_KEY_MISSING') {
          text = '尚未配置 API Key。请在 app/config/ai.js 中填写 AI_CONFIG.API_KEY 后再试。'
        }
```

替换为：

```js
        if (e && e.code === 'AI_KEY_MISSING') {
          this.configured = false
          text = '尚未导入模型配置，请到「功能 → 模型管理」添加后再试。'
        }
```

- [ ] **Step 3: style 加入卡片样式**

在 `<style>` 区末尾追加（全部使用设计令牌）：

```scss
/* 未配置引导卡片 */
.ai-guide {
  margin: 24rpx 0 32rpx;
  padding: 32rpx;
  background: $c-primary-50;
  border: 1rpx solid $c-primary-100;
  border-radius: $r-md;
  display: flex; flex-direction: column; gap: 16rpx;
}
.ai-guide__head { display: flex; align-items: center; gap: 12rpx; }
.ai-guide__title { font-size: 31rpx; font-weight: 600; color: $color-ink; }
.ai-guide__desc { font-size: 27rpx; color: $c-ink-500; line-height: 1.5; }
.ai-guide__btn {
  margin-top: 8rpx; height: 84rpx;
  display: flex; align-items: center; justify-content: center;
  background: $c-primary-600;
  color: #FFFFFF;
  font-size: 31rpx;
  border-radius: $r-sm;
}
```

- [ ] **Step 4: 回归测试**

Run: `node tests/ai.test.js && node tests/ai-settings.test.js && node tests/pages.test.js && node tests/date-picker.test.js`
Expected: 全部 `ok`，`0 failed`。

- [ ] **Step 5: 提交**

```bash
git add app/pages/ai/ai.vue
git commit -m "feat: AI 页未配置时显示引导卡片，一键跳转模型管理"
```

---

## 验收清单（全部任务完成后人工核对）

- [ ] APK 内 `grep -r "sk-" app/config app/utils app/pages` 无真实 Key（本就为空，确认无回归）
- [ ] 未导入配置：AI 页显示引导卡片，发送提问得到引导文案；功能中心可见「AI 辅助 → 模型管理」
- [ ] 新增配置（乱填地址）→ 测试连接给出明确错误文案；填正确配置 → 连接成功
- [ ] 保存并启用后 AI 提问正常；列表点击其他预设可切换；删除生效预设自动转移到剩余第一个
- [ ] 列表中 Key 显示为脱敏形态（前 3 + **** + 后 4）
- [ ] 「数据导出」CSV 中不含任何 Key 字段
