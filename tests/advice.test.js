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

console.log(`\n${passed} passed, ${failed} failed`)
process.exit(failed ? 1 : 0)
