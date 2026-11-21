/**
 * AI 经营分析：本地经营数据整理、模型请求与结构化结果校验。
 * 页面只依赖本模块，不直接接触模型返回的未校验内容。
 */
import { AI_CONFIG } from '../config/ai.js'
import { select } from './db.js'
import { avgTicket, rangeSince, summarize } from './stats.js'
import { resolveActiveConfig } from './ai-settings.js'

const DAY = 24 * 60 * 60 * 1000
export const AI_RESTOCK_RESULT_KEY = 'tillsense_ai_restock_result'

function round2(v) {
  return Math.round((Number(v) || 0) * 100) / 100
}

function roundQty(v, unitType) {
  const n = Math.max(0, Number(v) || 0)
  if (unitType === 'weight') return Math.round(n * 10) / 10
  return Math.ceil(n)
}

function localDayStart(now) {
  const d = new Date(now)
  d.setHours(0, 0, 0, 0)
  return d.getTime()
}

function metric(summary, avg) {
  const sales = round2(summary.sales)
  return {
    sales,
    profit: round2(summary.profit),
    margin: sales > 0 ? round2(summary.profit / sales) : 0,
    orderCount: Number(summary.orderCount) || 0,
    itemCount: round2(summary.itemCount),
    avgTicket: round2(avg.avgPrice),
    itemsPerOrder: Number(avg.itemsPerOrder) || 0
  }
}

/**
 * 把已有数据库行整理成适合发给模型的小型经营快照。
 * 纯函数，不依赖 uni/plus，便于用 Node 测试。
 */
export function buildAnalyticsContext({ products = [], items = [], periods = {}, now = Date.now() }) {
  const activeProducts = products.filter(p => Number(p.is_active) === 1)
  const productMap = new Map(activeProducts.map(p => [Number(p.id), p]))
  const weekStart = localDayStart(now) - 6 * DAY
  const statMap = new Map()

  for (const it of items) {
    const pid = Number(it.product_id)
    if (!productMap.has(pid)) continue
    const qty = Math.max(0, Number(it.qty) - Number(it.refunded_qty || 0))
    if (!qty) continue
    const price = Number(it.price) || 0
    const cost = Number(it.cost) || 0
    const row = statMap.get(pid) || {
      qty7: 0,
      qty30: 0,
      sales30: 0,
      profit30: 0,
      lastSoldAt: 0
    }
    row.qty30 += qty
    row.sales30 += price * qty
    row.profit30 += (price - cost) * qty
    if (Number(it.created_at) >= weekStart) row.qty7 += qty
    row.lastSoldAt = Math.max(row.lastSoldAt, Number(it.created_at) || 0)
    statMap.set(pid, row)
  }

  const productRows = activeProducts.map(p => {
    const s = statMap.get(Number(p.id)) || { qty7: 0, qty30: 0, sales30: 0, profit30: 0, lastSoldAt: 0 }
    const stock = Number(p.stock) || 0
    const threshold = Number(p.low_stock_threshold == null ? 5 : p.low_stock_threshold)
    const daily7 = s.qty7 / 7
    const daily30 = s.qty30 / 30
    const dailyAvg = daily7 * 0.65 + daily30 * 0.35
    return {
      id: Number(p.id),
      name: String(p.name || ''),
      category: String(p.category || ''),
      stock,
      lowStockThreshold: threshold,
      unitType: p.unit_type === 'weight' ? 'weight' : 'fixed',
      unit: p.unit_type === 'weight' ? '斤' : String(p.unit || '件'),
      price: round2(p.price),
      cost: round2(p.cost),
      qty7: round2(s.qty7),
      qty30: round2(s.qty30),
      sales30: round2(s.sales30),
      profit30: round2(s.profit30),
      dailyAvg: round2(dailyAvg),
      daysOfCover: dailyAvg > 0 ? round2(stock / dailyAvg) : null,
      lastSoldAt: s.lastSoldAt || null
    }
  })

  const topProducts = productRows
    .filter(p => p.qty30 > 0)
    .sort((a, b) => b.qty30 - a.qty30 || b.sales30 - a.sales30)
    .slice(0, 10)

  const lowStock = productRows
    .filter(p => p.stock <= p.lowStockThreshold)
    .sort((a, b) => (a.stock - a.lowStockThreshold) - (b.stock - b.lowStockThreshold))
    .slice(0, 12)

  const slowMovers = productRows
    .filter(p => p.qty7 === 0 && p.stock > 0)
    .sort((a, b) => b.stock - a.stock)
    .slice(0, 10)

  const restockCandidates = productRows
    .filter(p => {
      const coverRisk = p.daysOfCover != null && p.daysOfCover <= 7
      return p.stock <= p.lowStockThreshold || coverRisk
    })
    .map(p => {
      const targetStock = Math.max(p.lowStockThreshold + 1, Math.ceil(p.dailyAvg * 7))
      const suggestedQty = roundQty(targetStock - p.stock, p.unitType)
      let urgency = 'medium'
      if (p.stock <= p.lowStockThreshold || (p.daysOfCover != null && p.daysOfCover <= 3)) urgency = 'high'
      return {
        productId: p.id,
        productName: p.name,
        currentStock: p.stock,
        unit: p.unit,
        unitType: p.unitType,
        dailyAvg: p.dailyAvg,
        daysOfCover: p.daysOfCover,
        qty7: p.qty7,
        qty30: p.qty30,
        suggestedQty,
        urgency
      }
    })
    .filter(p => p.suggestedQty > 0)
    .sort((a, b) => {
      if (a.urgency !== b.urgency) return a.urgency === 'high' ? -1 : 1
      const ac = a.daysOfCover == null ? 9999 : a.daysOfCover
      const bc = b.daysOfCover == null ? 9999 : b.daysOfCover
      return ac - bc || b.qty7 - a.qty7
    })
    .slice(0, 12)

  return {
    generatedAt: new Date(now).toISOString(),
    periods,
    activeProductCount: activeProducts.length,
    inventoryCostValue: round2(productRows.reduce((sum, p) => sum + p.stock * p.cost, 0)),
    topProducts,
    lowStock,
    slowMovers,
    restockCandidates
  }
}

async function loadPeriod(range) {
  const since = rangeSince(range)
  const [orders, refunds, creditSettled] = await Promise.all([
    select(`SELECT total, cost_total, item_count FROM orders
            WHERE created_at >= ${since} AND status = 'ok' AND pay_type != 'credit'`),
    select(`SELECT r.amount, r.cost FROM refunds r
            JOIN orders o ON o.id = r.order_id
            LEFT JOIN credit_ledger cl ON cl.order_id = o.id
            WHERE r.created_at >= ${since} AND o.status = 'ok'
              AND (o.pay_type != 'credit' OR (cl.status = 'settled' AND r.created_at > cl.settled_at))`),
    select(`SELECT cl.amount, IFNULL(o.cost_total, 0) AS cost
            FROM credit_ledger cl
            LEFT JOIN orders o ON o.id = cl.order_id
            WHERE cl.status = 'settled' AND cl.settled_at >= ${since}`)
  ])
  return metric(summarize(orders, refunds, creditSettled), avgTicket(orders))
}

/** 从手机本地 SQLite 读取经营分析所需数据。 */
/** 经营快照缓存：30 秒 TTL 内复用，避免每次提问都全量查库；补货写库后强制失效。 */
const CONTEXT_CACHE_TTL = 30 * 1000
let contextCache = null

export function invalidateBusinessContext() {
  contextCache = null
}

export async function loadBusinessContext(now = Date.now()) {
  if (contextCache && now - contextCache.cachedAt < CONTEXT_CACHE_TTL) {
    return contextCache.value
  }
  const since30 = rangeSince('近30日', now)
  const [products, items, today, week, last30] = await Promise.all([
    select('SELECT * FROM products WHERE is_active = 1 ORDER BY id'),
    select(`SELECT oi.product_id, oi.price, oi.cost, oi.qty, o.created_at,
                   IFNULL((
                     SELECT SUM(r.qty) FROM refunds r
                     WHERE r.order_id = oi.order_id AND r.product_id = oi.product_id
                   ), 0) AS refunded_qty
            FROM order_items oi
            JOIN orders o ON o.id = oi.order_id
            WHERE o.created_at >= ${since30} AND o.status = 'ok'`),
    loadPeriod('今日'),
    loadPeriod('近7日'),
    loadPeriod('近30日')
  ])
  const value = buildAnalyticsContext({
    products,
    items,
    periods: { today, week, last30 },
    now
  })
  contextCache = { cachedAt: now, value }
  return value
}

function makeError(message, code) {
  const err = new Error(message)
  err.code = code
  return err
}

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

function apiUrl(base) {
  const b = String(base || '').replace(/\/+$/, '')
  return /\/chat\/completions$/.test(b) ? b : `${b}/chat/completions`
}

export function isAiConfigured() {
  return Boolean(resolveActiveConfig())
}

/**
 * 压缩发给模型的经营快照：剔除本地才需要的字段、截断长列表。
 * 网关对大 prompt 会直接 502/504，尽量减小请求体。
 */
function contextForModel(context) {
  const c = context || {}
  return {
    periods: c.periods,
    activeProductCount: c.activeProductCount,
    inventoryCostValue: c.inventoryCostValue,
    topProducts: (c.topProducts || []).slice(0, 5).map(p => ({
      id: p.id, name: p.name, category: p.category, stock: p.stock, unit: p.unit,
      qty7: p.qty7, qty30: p.qty30, sales30: p.sales30, profit30: p.profit30, daysOfCover: p.daysOfCover
    })),
    lowStock: (c.lowStock || []).slice(0, 8).map(p => ({ id: p.id, name: p.name, stock: p.stock, unit: p.unit })),
    slowMovers: (c.slowMovers || []).slice(0, 5).map(p => ({ name: p.name, stock: p.stock, unit: p.unit })),
    restockCandidates: (c.restockCandidates || []).slice(0, 12)
  }
}

function requestMessages(question, context) {
  const system = [
    '你是 TillSense 门店经营助手，只能依据 currentContext 中的数据回答，不得编造库存、销量、利润或商品。',
    '用简体中文。analysis 总量不超过120字：第一行一句结论，随后每个要点单独一行、以 "- " 开头（2-3个要点），只引用最关键的1-3个数据点，不要复述全部数据。关键数字可用 **加粗**。',
    'analysis 只允许换行、"- " 分点和 **加粗** 三种排版，禁止使用表格、标题或代码块；不要把所有内容挤成一段。',
    '如果用户问题超出经营范围，analysis 只回复一句简短的拒绝说明，并提示可询问经营分析或补货建议；不要附加任何经营数据。',
    '只输出一个 JSON 对象，包含两个字段：analysis 是按上述排版的中文字符串（换行写作 \\n），cards 是数组。',
    'cards 仅当用户明确问补货/进货/缺货/库存时才非空：只能从 currentContext.restockCandidates 选择 productId 和 suggestedQty，最多3张，reason 一句话引用库存、近期销量或可售天数。',
    'currentContext.restockCandidates 为空时，analysis 明确说明当前没有需要补货的商品，不得虚构商品或数量。',
    '其他情况 cards 为 []。'
  ].join('\n')

  return [
    { role: 'system', content: system },
    {
      role: 'user',
      content: `用户问题：${question}\n\ncurrentContext：${JSON.stringify(contextForModel(context))}`
    }
  ]
}

/** 调 OpenAI 兼容 Chat Completions 接口，每次只发送当前问题和最新数据。 */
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
      success(res) {
        if (res.statusCode < 200 || res.statusCode >= 300) {
          const err = makeError(normalizeHttpError(res.statusCode, res.data), 'AI_HTTP_ERROR')
          err.statusCode = res.statusCode
          reject(err)
          return
        }
        const content = res.data &&
          res.data.choices &&
          res.data.choices[0] &&
          res.data.choices[0].message &&
          res.data.choices[0].message.content
        if (!content) {
          reject(makeError('AI 未返回有效内容', 'AI_EMPTY_RESPONSE'))
          return
        }
        resolve(content)
      },
      fail(err) {
        const detail = err && (err.errMsg || err.message)
        reject(makeError(detail ? `网络请求失败：${detail}` : '网络请求失败', 'AI_NETWORK_ERROR'))
      }
    })
  })
}

/** 容忍模型偶尔包裹 Markdown 代码块，仍然优先按严格 JSON 解析。 */
export function parseAiContent(content) {
  if (content && typeof content === 'object') return content
  const text = String(content || '').trim()
  if (!text) throw makeError('AI 返回内容为空', 'AI_PARSE_ERROR')
  const unfenced = text.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim()
  try {
    return JSON.parse(unfenced)
  } catch (e) {
    const start = unfenced.indexOf('{')
    const end = unfenced.lastIndexOf('}')
    if (start >= 0 && end > start) {
      try {
        return JSON.parse(unfenced.slice(start, end + 1))
      } catch (inner) {
        // 模型返回了普通文字而不是 JSON：保留原文作为分析内容。
        return { analysis: unfenced, cards: [] }
      }
    }
    return { analysis: unfenced, cards: [] }
  }
}

function fallbackCard(candidate) {
  const basis = candidate.daysOfCover == null
    ? `当前库存 ${candidate.currentStock} ${candidate.unit}，近7日售出 ${candidate.qty7} ${candidate.unit}`
    : `当前库存 ${candidate.currentStock} ${candidate.unit}，按近期销量约可售 ${candidate.daysOfCover} 天`
  return {
    type: 'restock',
    productId: candidate.productId,
    productName: candidate.productName,
    currentStock: candidate.currentStock,
    suggestedQty: candidate.suggestedQty,
    unit: candidate.unit,
    afterStock: round2(candidate.currentStock + candidate.suggestedQty),
    reason: basis
  }
}

/** 仅供本地决定是否允许展示补货卡片，不依赖模型自行判断。 */
export function isRestockQuestion(question) {
  return /补货|进货|缺货|库存|备货|采购/.test(String(question || ''))
}

function money(v) {
  return (Number(v) || 0).toFixed(2)
}

/** 模型未给出有效文字时，用本地快照生成可读摘要，避免技术性空内容提示。 */
export function buildLocalAnalysis(context) {
  const ctx = context || {}
  const periods = ctx.periods || {}
  const parts = []
  const week = periods.week
  if (week) {
    parts.push(`近7日销售额 ¥${money(week.sales)}，毛利 ¥${money(week.profit)}，共 ${Number(week.orderCount) || 0} 单。`)
  }
  const today = periods.today
  if (today) {
    parts.push(`今日销售额 ¥${money(today.sales)}，毛利 ¥${money(today.profit)}，共 ${Number(today.orderCount) || 0} 单。`)
  }
  const top = Array.isArray(ctx.topProducts) && ctx.topProducts[0]
  if (top) {
    parts.push(`近期销量最高的是${top.name}，近7日售出 ${Number(top.qty7) || 0} ${String(top.unit || '件')}。`)
  }
  const restock = Array.isArray(ctx.restockCandidates) ? ctx.restockCandidates : []
  if (restock.length) {
    const first = restock[0]
    parts.push(`当前有 ${restock.length} 个商品存在补货或低库存风险，优先关注${first.productName}，库存 ${first.currentStock} ${first.unit}。`)
  } else {
    parts.push('当前没有明显的库存不足风险。')
  }
  return parts.length ? parts.join('\n') : '当前可用的经营数据不足，暂时无法形成有效分析。'
}

function firstAnalysisText(data, depth = 0) {
  if (typeof data === 'string') return data.trim()
  if (!data || typeof data !== 'object' || depth > 2) return ''
  if (Array.isArray(data)) {
    return data
      .map(item => firstAnalysisText(item, depth + 1))
      .filter(Boolean)
      .join('\n')
  }
  const keys = [
    'analysis', 'summary', 'message', 'text', 'content', 'response',
    'answer', 'reply', 'result', 'data', 'explanation', 'recommendation'
  ]
  for (const key of keys) {
    const value = data[key]
    const text = firstAnalysisText(value, depth + 1)
    if (text) return text
  }
  return ''
}

/**
 * 用本地快照纠正模型卡片：商品、库存和建议量均以数据库数据为准。
 * 如果用户明确询问补货但模型漏卡片，则补一张由规则计算的首选卡片。
 */
export function normalizeAiResult(raw, context, question = '') {
  const data = parseAiContent(raw)
  const analysis = firstAnalysisText(data)
  if (!analysis) throw makeError('AI 返回的分析内容为空', 'AI_ANALYSIS_EMPTY')

  const allowRestockCards = isRestockQuestion(question)
  const candidates = Array.isArray(context && context.restockCandidates)
    ? context.restockCandidates
    : []
  const candidateMap = new Map(candidates.map(c => [Number(c.productId), c]))
  const modelCards = allowRestockCards && Array.isArray(data.cards) ? data.cards : []
  const cards = []

  for (const item of modelCards) {
    // 精简 prompt 后模型可能省略 type 字段，缺省视为 restock；显式给错类型才丢弃
    if (!item || (item.type && item.type !== 'restock')) continue
    const candidate = candidateMap.get(Number(item.productId))
    if (!candidate) continue
    // 建议量由本地规则根据库存与销量计算，模型只负责选择商品和解释原因。
    const qty = roundQty(candidate.suggestedQty, candidate.unitType)
    if (!(qty > 0)) continue
    cards.push({
      type: 'restock',
      productId: candidate.productId,
      productName: candidate.productName,
      currentStock: candidate.currentStock,
      suggestedQty: qty,
      unit: candidate.unit,
      afterStock: round2(candidate.currentStock + qty),
      reason: String(item.reason || '').trim() || fallbackCard(candidate).reason
    })
    if (cards.length >= 3) break
  }

  if (!cards.length && allowRestockCards && candidates.length) {
    cards.push(fallbackCard(candidates[0]))
  }

  return { analysis, cards }
}

/** 补货事务成功后更新对应聊天卡片；cardKey 保证只更新本次点击的卡片。 */
export function applyRestockCompletion(messages, result) {
  if (!Array.isArray(messages) || !result) return messages
  const cardKey = String(result.cardKey || '')
  const productId = Number(result.productId)
  const newStock = Number(result.newStock)
  const qty = Number(result.addedQty)
  if (!cardKey || !Number.isFinite(newStock) || !(qty > 0)) return messages
  return messages.map(m => {
    if (!Array.isArray(m.cards) || !m.cards.length) return m
    let changed = false
    const cards = m.cards.map(c => {
      const key = `${m.id}:${c.productId}`
      if (key !== cardKey || Number(c.productId) !== productId) return c
      changed = true
      return {
        ...c,
        currentStock: newStock,
        afterStock: newStock,
        completed: true,
        completedQty: qty,
        completedAt: Number(result.completedAt) || Date.now()
      }
    })
    return changed ? { ...m, cards } : m
  })
}

function shouldRetryAiError(error) {
  if (!error) return false
  // 空内容/格式异常重试；网关侧 502/503/504 多为后端抖动，也重试一次
  if (['AI_EMPTY_RESPONSE', 'AI_PARSE_ERROR', 'AI_ANALYSIS_EMPTY'].includes(error.code)) return true
  return error.code === 'AI_HTTP_ERROR' && [502, 503, 504].includes(Number(error.statusCode))
}

/**
 * 完整分析流程：正常返回模型结果；空内容/格式异常/网关5xx最多重试 2 次（500ms→1500ms 退避）；
 * 仍失败则回退本地摘要，保证用户始终看到可用文字。
 */
function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms))
}

/** 重试间隔（指数退避）：500ms → 1500ms，只用于可重试错误。 */
const RETRY_DELAYS = [500, 1500]

export async function analyzeBusinessQuestion({ question, context }) {
  let lastError = null
  for (let attempt = 0; attempt <= RETRY_DELAYS.length; attempt++) {
    if (attempt > 0) await sleep(RETRY_DELAYS[attempt - 1])
    try {
      const content = await requestAiAnalysis({
        question: attempt === 0
          ? question
          : `${question}\n请重新回答，analysis 必须是非空中文经营分析，cards 必须符合要求。`,
        context
      })
      return normalizeAiResult(content, context, question)
    } catch (e) {
      lastError = e
      // 空内容/格式异常/网关5xx按退避重试；网络、鉴权、额度等错误直接走本地兜底，
      // 避免等待多次超时拖慢演示。
      if (!shouldRetryAiError(e)) break
    }
  }

  const cards = isRestockQuestion(question) &&
    Array.isArray(context && context.restockCandidates) &&
    context.restockCandidates.length
    ? [fallbackCard(context.restockCandidates[0])]
    : []
  const detail = lastError ? `（原因：${lastError.message || lastError.code || '未知错误'}）` : ''
  return {
    analysis: `AI 增强分析暂时繁忙${detail}，已自动切换为本地经营分析：\n\n${buildLocalAnalysis(context)}`,
    cards,
    fallback: true,
    fallbackReason: lastError && lastError.code
  }
}
