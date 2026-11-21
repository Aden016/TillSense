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
