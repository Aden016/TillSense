import assert from 'node:assert'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
import {
  AI_RESTOCK_RESULT_KEY,
  applyRestockCompletion,
  analyzeBusinessQuestion,
  buildLocalAnalysis,
  buildAnalyticsContext,
  isAiConfigured,
  isRestockQuestion,
  invalidateBusinessContext,
  loadBusinessContext,
  normalizeAiResult,
  normalizeHttpError,
  parseAiContent,
  requestAiAnalysis
} from '../app/utils/ai.js'
import { savePreset as savePresetConfig } from '../app/utils/ai-settings.js'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const read = rel => readFileSync(join(root, 'app', rel), 'utf8')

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
      // savePreset 依赖 uni storage（writeStore 在 uni 缺失时静默跳过），写入期间临时挂载本用例的桩
      const previous = globalThis.uni
      globalThis.uni = uniStub
      try {
        savePresetConfig({ name: '测试配置', baseUrl: 'https://gw.example.com/v1', model: 'test-model', apiKey: 'test-demo-key' })
      } finally {
        globalThis.uni = previous
      }
    }
  }
}

let passed = 0, failed = 0
async function run(name, fn) {
  try { await fn(); passed++; console.log(`  ok - ${name}`) }
  catch (e) { failed++; console.error(`  FAIL - ${name}: ${e.message}`) }
}

const now = new Date(2026, 10, 16, 12, 0, 0).getTime()
const day = 24 * 60 * 60 * 1000
const products = [
  { id: 1, name: '可乐', category: '饮料', price: 3, cost: 2, stock: 4, low_stock_threshold: 5, unit: '瓶', unit_type: 'fixed', is_active: 1 },
  { id: 2, name: '薯片', category: '零食', price: 8, cost: 5, stock: 30, low_stock_threshold: 5, unit: '包', unit_type: 'fixed', is_active: 1 },
  { id: 3, name: '苹果', category: '生鲜', price: 6, cost: 4, stock: 8, low_stock_threshold: 5, unit: '斤', unit_type: 'weight', is_active: 1 }
]
const items = []
for (let i = 0; i < 7; i++) {
  items.push({ product_id: 1, price: 3, cost: 2, qty: 5, refunded_qty: i === 0 ? 1 : 0, created_at: now - i * day })
  items.push({ product_id: 2, price: 8, cost: 5, qty: 1, refunded_qty: 0, created_at: now - i * day })
}
items.push({ product_id: 3, price: 6, cost: 4, qty: 2.5, refunded_qty: 0.5, created_at: now })

const context = buildAnalyticsContext({
  products,
  items,
  periods: {
    today: { sales: 30, profit: 9, margin: 0.3, orderCount: 3, itemCount: 5, avgTicket: 10, itemsPerOrder: 1.7 },
    week: { sales: 190, profit: 57, margin: 0.3, orderCount: 20, itemCount: 36, avgTicket: 9.5, itemsPerOrder: 1.8 },
    last30: { sales: 700, profit: 210, margin: 0.3, orderCount: 80, itemCount: 140, avgTicket: 8.75, itemsPerOrder: 1.75 }
  },
  now
})

await run('经营快照：按退款后的净销量聚合商品', () => {
  const top = context.topProducts.find(p => p.id === 1)
  assert.ok(top, '可乐应进入畅销榜')
  assert.equal(top.qty7, 34)
  assert.equal(top.qty30, 34)
  assert.equal(top.sales30, 102)
})

await run('经营快照：低库存商品进入补货候选并计算建议量', () => {
  const c = context.restockCandidates.find(p => p.productId === 1)
  assert.ok(c, '低库存可乐应进入补货候选')
  assert.ok(c.suggestedQty > 0)
  assert.equal(c.unit, '瓶')
  assert.equal(c.urgency, 'high')
})

await run('经营快照：库存充足商品不进入补货候选', () => {
  assert.ok(!context.restockCandidates.some(p => p.productId === 2), '薯片库存 30，不应建议补货')
})

await run('经营快照：不包含客户、赊账等个人敏感字段', () => {
  const json = JSON.stringify(context)
  assert.ok(!/customer|phone|note|credit/i.test(json), 'AI 上下文不应包含个人赊账字段')
})

await run('解析：兼容 JSON Markdown 代码块', () => {
  const parsed = parseAiContent('```json\n{"analysis":"ok","cards":[]}\n```')
  assert.deepEqual(parsed, { analysis: 'ok', cards: [] })
})

await run('解析：没有 analysis 时直接输出模型返回的文字字段', () => {
  const result = normalizeAiResult('{"summary":"经营总体平稳","cards":[]}', context, '分析经营')
  assert.equal(result.analysis, '经营总体平稳')
})

await run('解析：模型返回普通文本而非 JSON 时仍直接输出原文', () => {
  const result = normalizeAiResult('近7日销售稳定，建议关注低库存商品。', context, '分析经营')
  assert.equal(result.analysis, '近7日销售稳定，建议关注低库存商品。')
})

await run('解析：兼容 result/message 等嵌套返回结构', () => {
  const result = normalizeAiResult('{"result":{"message":"嵌套结构也可展示"},"cards":[]}', context, '分析经营')
  assert.equal(result.analysis, '嵌套结构也可展示')
})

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

await run('请求：通过 Authorization Bearer 发送 Key，并要求 JSON 结果', async () => {
  const previousUni = globalThis.uni
  const cfg = makeTestConfig()
  cfg.setup()
  globalThis.uni = {
    ...cfg.uni,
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
  }
  try {
    const content = await requestAiAnalysis({
      question: '分析经营',
      context: { restockCandidates: [] }
    })
    assert.match(content, /请求成功/)
  } finally {
    globalThis.uni = previousUni
  }
})

await run('请求隔离：每次只发送当前问题与最新数据，不携带历史回答', async () => {
  const previousUni = globalThis.uni
  const cfg = makeTestConfig()
  cfg.setup()
  globalThis.uni = {
    ...cfg.uni,
    request(options) {
      assert.equal(options.data.messages.length, 2)
      assert.ok(options.data.messages[1].content.includes('当前问题'))
      assert.ok(!JSON.stringify(options.data.messages).includes('上一轮回答'))
      options.success({
        statusCode: 200,
        data: { choices: [{ message: { content: '{"analysis":"本轮独立分析","cards":[]}' } }] }
      })
    }
  }
  try {
    const result = await analyzeBusinessQuestion({
      question: '当前问题',
      context: { restockCandidates: [] },
      history: [{ role: 'assistant', text: '上一轮回答' }]
    })
    assert.equal(result.analysis, '本轮独立分析')
  } finally {
    globalThis.uni = previousUni
  }
})

await run('网关5xx：自动重试一次，且发给模型的快照已压缩', async () => {
  const previousUni = globalThis.uni
  const cfg = makeTestConfig()
  cfg.setup()
  let calls = 0
  let firstPayload = ''
  globalThis.uni = {
    ...cfg.uni,
    request(options) {
      calls++
      if (calls === 1) {
        firstPayload = JSON.stringify(options.data.messages)
        options.success({ statusCode: 502, data: { error: { message: 'Bad Gateway' } } })
        return
      }
      options.success({
        statusCode: 200,
        data: { choices: [{ message: { content: '{"analysis":"重试成功","cards":[]}' } }] }
      })
    }
  }
  const bigContext = {
    periods: {},
    topProducts: Array.from({ length: 8 }, (_, i) => ({ id: i + 1, name: `商品${i + 1}`, lastSoldAt: 1765000000000, qty30: i })),
    lowStock: Array.from({ length: 10 }, (_, i) => ({ id: i + 100, name: `低库存${i + 1}`, stock: 1, unit: '件', price: 5, cost: 3 })),
    slowMovers: Array.from({ length: 8 }, (_, i) => ({ name: `滞销${i + 1}`, stock: 2, unit: '件' })),
    restockCandidates: []
  }
  try {
    const result = await analyzeBusinessQuestion({ question: '分析最近7天经营情况', context: bigContext })
    assert.equal(result.analysis, '重试成功')
    assert.ok(!firstPayload.includes('lastSoldAt'), '发给模型的快照应剔除 lastSoldAt 字段')
    assert.ok(!firstPayload.includes('商品6'), 'topProducts 应只保留前 5 个')
    assert.ok(!firstPayload.includes('滞销6'), 'slowMovers 应只保留前 5 个')
    assert.ok(!firstPayload.includes('低库存9'), 'lowStock 应只保留前 8 个')
  } finally {
    globalThis.uni = previousUni
  }
})

await run('上下文缓存：30秒TTL内复用快照不重查库，失效后重新查询', async () => {
  const previousPlus = globalThis.plus
  let selectCalls = 0
  globalThis.plus = {
    sqlite: {
      selectSql({ success }) {
        selectCalls++
        success([])
      }
    }
  }
  try {
    const now = Date.now()
    const first = await loadBusinessContext(now)
    const callsAfterFirst = selectCalls
    const second = await loadBusinessContext(now + 10 * 1000)
    assert.equal(selectCalls, callsAfterFirst, 'TTL 内第二次调用不应再查库')
    assert.equal(second, first)
    invalidateBusinessContext()
    await loadBusinessContext(now + 40 * 1000)
    assert.ok(selectCalls > callsAfterFirst, '失效后应重新查库')
  } finally {
    globalThis.plus = previousPlus
    invalidateBusinessContext()
  }
})

await run('重试退避：连续两次空内容、第三次有效 JSON 时正常返回', async () => {
  const previousUni = globalThis.uni
  const cfg = makeTestConfig()
  cfg.setup()
  let calls = 0
  globalThis.uni = {
    ...cfg.uni,
    request(options) {
      calls++
      if (calls <= 2) {
        options.success({ statusCode: 200, data: { choices: [{ message: { content: '{"analysis":"","cards":[]}' } }] } })
        return
      }
      options.success({ statusCode: 200, data: { choices: [{ message: { content: '{"analysis":"第三次成功","cards":[]}' } }] } })
    }
  }
  try {
    const result = await analyzeBusinessQuestion({ question: '最近什么卖得最好？', context })
    assert.equal(result.analysis, '第三次成功')
    assert.equal(calls, 3)
  } finally {
    globalThis.uni = previousUni
  }
})

await run('本地摘要：模型空响应时仍能生成非空经营文字', () => {
  const text = buildLocalAnalysis(context)
  assert.ok(text.length > 20)
  assert.match(text, /近7日销售额/)
  assert.match(text, /可乐/)
})

await run('自动重试：第一次空内容、第二次有效 JSON 时正常返回模型分析', async () => {
  const previousUni = globalThis.uni
  const cfg = makeTestConfig()
  cfg.setup()
  let calls = 0
  globalThis.uni = {
    ...cfg.uni,
    request(options) {
      calls++
      if (calls === 1) {
        options.success({ statusCode: 200, data: { choices: [{ message: { content: '' } }] } })
      } else {
        options.success({
          statusCode: 200,
          data: { choices: [{ message: { content: '{"analysis":"重试成功","cards":[]}' } }] }
        })
      }
    }
  }
  try {
    const result = await analyzeBusinessQuestion({ question: '分析经营', context })
    assert.equal(calls, 2)
    assert.equal(result.analysis, '重试成功')
    assert.equal(result.fallback, undefined)
  } finally {
    globalThis.uni = previousUni
  }
})

await run('兜底：连续空内容时返回本地摘要，普通分析不附带补货卡片', async () => {
  const previousUni = globalThis.uni
  const cfg = makeTestConfig()
  cfg.setup()
  globalThis.uni = {
    ...cfg.uni,
    request(options) {
      options.success({ statusCode: 200, data: { choices: [{ message: { content: '{"analysis":"","cards":[]}' } }] } })
    }
  }
  try {
    const result = await analyzeBusinessQuestion({ question: '最近什么卖得最好？', context })
    assert.equal(result.fallback, true)
    assert.match(result.analysis, /本地经营分析/)
    assert.deepEqual(result.cards, [])
  } finally {
    globalThis.uni = previousUni
  }
})

await run('兜底：网络失败也自动返回本地分析，并展示错误原因', async () => {
  const previousUni = globalThis.uni
  const cfg = makeTestConfig()
  cfg.setup()
  globalThis.uni = {
    ...cfg.uni,
    request(options) {
      options.fail({ errMsg: 'request:fail timeout' })
    }
  }
  try {
    const result = await analyzeBusinessQuestion({ question: '分析最近7天经营情况', context })
    assert.equal(result.fallback, true)
    assert.match(result.analysis, /已自动切换为本地经营分析/)
    assert.match(result.analysis, /网络请求失败|timeout/)
    assert.deepEqual(result.cards, [])
  } finally {
    globalThis.uni = previousUni
  }
})

await run('兜底：鉴权或额度错误也返回本地分析，并展示错误原因', async () => {
  const previousUni = globalThis.uni
  const cfg = makeTestConfig()
  cfg.setup()
  globalThis.uni = {
    ...cfg.uni,
    request(options) {
      options.success({
        statusCode: 401,
        data: { error: { message: 'Insufficient Balance' } }
      })
    }
  }
  try {
    const result = await analyzeBusinessQuestion({ question: '哪些商品需要补货？', context })
    assert.equal(result.fallback, true)
    assert.match(result.analysis, /已自动切换为本地经营分析/)
    assert.equal(result.cards.length, 1)
    assert.equal(result.cards[0].productId, 1)
    assert.doesNotMatch(result.analysis, /401/)
  } finally {
    globalThis.uni = previousUni
  }
})

await run('结果校验：模型卡片的商品、库存和建议量全部以本地数据为准', () => {
  const result = normalizeAiResult({
    analysis: '可乐库存偏低，建议优先补货。',
    cards: [{
      type: 'restock',
      productId: 1,
      suggestedQty: 12.2,
      reason: '库存仅 4 瓶'
    }]
  }, context, '给补货建议')
  assert.equal(result.cards.length, 1)
  assert.equal(result.cards[0].productName, '可乐')
  assert.equal(result.cards[0].currentStock, 4)
  assert.equal(result.cards[0].suggestedQty, context.restockCandidates[0].suggestedQty)
  assert.equal(result.cards[0].afterStock, 4 + context.restockCandidates[0].suggestedQty)
})

await run('结果校验：丢弃模型编造的商品卡片', () => {
  const result = normalizeAiResult({
    analysis: '测试',
    cards: [{ type: 'restock', productId: 999, suggestedQty: 10 }]
  }, context, '分析一下')
  assert.deepEqual(result.cards, [])
})

await run('结果校验：用户明确问补货但模型漏卡片时补一张本地首选卡片', () => {
  const result = normalizeAiResult({ analysis: '建议补货。', cards: [] }, context, '哪些商品要补货？')
  assert.equal(result.cards.length, 1)
  assert.equal(result.cards[0].productId, 1)
  assert.ok(result.cards[0].suggestedQty > 0)
})

await run('补货意图：只有补货、进货、缺货、库存等问题允许展示卡片', () => {
  assert.equal(isRestockQuestion('哪些商品需要补货？'), true)
  assert.equal(isRestockQuestion('最近什么卖得最好？'), false)
  assert.equal(isRestockQuestion('分析最近7天经营情况'), false)
})

await run('补货意图：普通经营分析即使模型返回卡片也会被本地过滤', () => {
  const result = normalizeAiResult({
    analysis: '近7天销售表现稳定。',
    cards: [{ type: 'restock', productId: 1, reason: '模型误返回' }]
  }, context, '分析最近7天经营情况')
  assert.deepEqual(result.cards, [])
})

await run('补货完成：只更新本次点击的卡片并提示完成、刷新当前库存', () => {
  const messages = [
    {
      id: 7,
      role: 'assistant',
      text: '建议补货',
      cards: [
        { productId: 1, productName: '可乐', currentStock: 4, suggestedQty: 24, afterStock: 28, unit: '瓶' },
        { productId: 2, productName: '薯片', currentStock: 4, suggestedQty: 6, afterStock: 10, unit: '包' }
      ]
    }
  ]
  const updated = applyRestockCompletion(messages, {
    cardKey: '7:1',
    productId: 1,
    addedQty: 24,
    newStock: 28,
    completedAt: now
  })
  assert.equal(updated[0].cards[0].completed, true)
  assert.equal(updated[0].cards[0].currentStock, 28)
  assert.equal(updated[0].cards[0].completedQty, 24)
  assert.equal(updated[0].cards[1].completed, undefined)
})

await run('页面接入：底部 AI 入口、数据读取、文字输出与对话页面齐全', () => {
  const nav = read('components/pos-nav/pos-nav.vue')
  const page = read('pages/ai/ai.vue')
  assert.ok(nav.includes("key: 'ai'") && nav.includes("icon: 'sparkles'"), '底部导航缺少 AI sparkles 图标')
  assert.ok(page.includes('loadBusinessContext'), 'AI 页面未读取本地经营数据')
  assert.ok(page.includes('analyzeBusinessQuestion'), 'AI 页面未调用完整分析与重试流程')
  assert.ok(page.includes('result.analysis'), 'AI 页面未输出分析文字')
  assert.ok(!page.includes('问经营，不只看数字'), 'AI 页面顶部介绍框应已移除')
  const compose = page.slice(page.indexOf('<view class="ai-compose">'), page.indexOf('<pos-nav'))
  assert.match(compose, /ai-compose__suggest-row[\s\S]*ai-compose__input/, '快捷提问应位于提示词输入框上方')
  assert.match(compose, /name="arrow-up"/, '发送按钮应使用向上箭头')
  assert.match(page, /copyMessage[\s\S]*?setClipboardData/, '消息缺少复制到剪贴板的处理')
  assert.match(page, /hideToast/, '复制后应隐藏系统提示，仅用图标打勾反馈')
  assert.match(page, /copiedId[\s\S]*?'check'/, '复制后应显示打勾图标')
  assert.match(page, /'check' : 'copy'/, '消息气泡缺少复制按钮图标')
  assert.match(page, /ai-msg__col[\s\S]*?ai-bubble/, '复制按钮应位于气泡外层的独立纵向容器中')
  assert.ok(read('utils/icons.js').includes('"copy":'), '图标库缺少 copy 图标')
})

await run('补货卡片：携带商品与建议量进入人工确认页，确认后才写库存', () => {
  const page = read('pages/ai/ai.vue')
  const restock = read('pages/ai/restock.vue')
  assert.match(page, /\/pages\/ai\/restock\?id=\$\{card\.productId\}&qty=\$\{qty\}&cardKey=\$\{cardKey\}/, '补货卡片跳转未预填商品、建议量和卡片标识')
  assert.match(restock, /onLoad\(query\)[\s\S]*?Number\(query\.qty\)/, '补货页未读取预填数量')
  assert.match(restock, /showModal\([\s\S]*?if \(res\.confirm\) this\.doRestock\(qty\)/, '补货页缺少人工二次确认')
  assert.match(restock, /buildPurchaseSqls[\s\S]*?transaction\(/, '人工确认后应通过采购入库事务修改库存')
  assert.match(restock, new RegExp(`setStorageSync\\(AI_RESTOCK_RESULT_KEY`), '补货成功后未写入完成结果')
  assert.match(page, /consumeRestockResult[\s\S]*?applyRestockCompletion/, 'AI 页面未消费补货完成结果并刷新卡片')
  assert.ok(page.includes('补货已完成'), '卡片缺少补货完成提示')
  assert.ok(AI_RESTOCK_RESULT_KEY.length > 0)
})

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

console.log(`\nAI: ${passed} passed, ${failed} failed`)
process.exit(failed ? 1 : 0)
