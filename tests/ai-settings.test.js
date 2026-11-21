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
  validatePresetInput, maskApiKey, defaultPresetForm, testConnection
} = await import('../app/utils/ai-settings.js')

let passed = 0, failed = 0
async function run(name, fn) {
  storage.clear() // 每个用例独立存储，避免前序用例的预设影响计数与 activeId 断言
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

console.log(`\n${passed} passed, ${failed} failed`)
if (failed > 0) process.exit(1)
