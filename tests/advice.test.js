import assert from 'node:assert'
import { buildAdvice } from '../app/utils/advice.js'

let passed = 0, failed = 0
async function run(name, fn) {
  try { await fn(); passed++; console.log(`  ok - ${name}`) }
  catch (e) { failed++; console.error(`  FAIL - ${name}: ${e.message}`) }
}

await run('无任何数据：给空数组（不凑文案）', () => {
  assert.deepStrictEqual(
    buildAdvice({ lowStock: [], top: [], slow: [] }), []
  )
})
await run('低库存 → 补货建议', () => {
  const a = buildAdvice({ lowStock: [{ name: 'A' }, { name: 'B' }], top: [], slow: [] })
  assert.ok(a.some(s => s.includes('2 件商品库存不足') && s.includes('补货')))
})
await run('滞销 → 促销建议', () => {
  const a = buildAdvice({ lowStock: [], top: [], slow: [{ name: 'C' }, { name: 'D' }, { name: 'E' }] })
  assert.ok(a.some(s => s.includes('3 个商品近 7 日无销量') && s.includes('促销')))
})
await run('畅销 → 报数建议', () => {
  const a = buildAdvice({ lowStock: [], top: [[1, 9]], slow: [] })
  assert.ok(a.some(s => s.includes('最畅销商品近 7 日售出 9 件')))
})
await run('三者齐全 → 三条建议', () => {
  const a = buildAdvice({
    lowStock: [{ name: 'A' }],
    top: [[1, 9]],
    slow: [{ name: 'C' }, { name: 'D' }, { name: 'E' }]
  })
  assert.strictEqual(a.length, 3)
})

// —— 批次 C：建议规则扩充（功能 22） ——
await run('保本未达成 → 距保本提醒', () => {
  const a = buildAdvice({
    lowStock: [], top: [], slow: [],
    breakEven: { required: 800, sales: 350 }
  })
  assert.ok(a.some(s => s.includes('¥350') && s.includes('¥450') && s.includes('保本')))
})
await run('保本已达成 → 不产出该提醒（避免噪音）', () => {
  const a = buildAdvice({
    lowStock: [], top: [], slow: [],
    breakEven: { required: 800, sales: 900 }
  })
  assert.ok(!a.some(s => s.includes('保本')))
})
await run('卖得多不赚钱 → 检查定价提醒（最多列 2 个商品）', () => {
  const a = buildAdvice({
    lowStock: [], top: [], slow: [],
    lossMakers: [{ name: 'A' }, { name: 'B' }, { name: 'C' }]
  })
  const tip = a.find(s => s.includes('不赚钱'))
  assert.ok(tip, '应包含亏本畅销提醒')
  assert.ok(tip.includes('A') && tip.includes('B') && !tip.includes('C'), '最多列 2 个商品名')
})
await run('不传新字段行为不变（向后兼容）', () => {
  const a = buildAdvice({ lowStock: [{ name: 'A' }], top: [], slow: [] })
  assert.strictEqual(a.length, 1)
})

// —— 批次 D：临期提醒（功能 13） ——
await run('有过期商品 → 立即处理提醒', () => {
  const a = buildAdvice({ lowStock: [], top: [], slow: [], expiring: { expired: 2, soon: 0 } })
  assert.ok(a.some(s => s.includes('已过期') && s.includes('2')))
})
await run('7 天内临期 → 临期提醒（过期与临期只出一条合并提醒）', () => {
  const a = buildAdvice({ lowStock: [], top: [], slow: [], expiring: { expired: 0, soon: 3 } })
  assert.ok(a.some(s => s.includes('临期') && s.includes('3')))
})
await run('无临期不出提醒', () => {
  const a = buildAdvice({ lowStock: [], top: [], slow: [], expiring: { expired: 0, soon: 0 } })
  assert.ok(!a.some(s => s.includes('临期') || s.includes('过期')))
})

console.log(`\n${passed} passed, ${failed} failed`)
process.exit(failed ? 1 : 0)
