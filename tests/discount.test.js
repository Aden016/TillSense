import assert from 'node:assert'
import { roundOffToJiao, roundOffToYuan, applyOrderDiscount } from '../app/utils/discount.js'

let passed = 0, failed = 0
async function run(name, fn) {
  try { await fn(); passed++; console.log(`  ok - ${name}`) }
  catch (e) { failed++; console.error(`  FAIL - ${name}: ${e.message}`) }
}

// —— roundOffToJiao 去尾到角 ——
await run('roundOffToJiao：2347 → 2340', () => {
  assert.strictEqual(roundOffToJiao(2347), 2340)
})
await run('roundOffToJiao：整角/小于1角/0', () => {
  assert.strictEqual(roundOffToJiao(2300), 2300)
  assert.strictEqual(roundOffToJiao(7), 0)
  assert.strictEqual(roundOffToJiao(0), 0)
})

// —— roundOffToYuan 去尾到元（设计稿“抹去 ¥0.90”口径） ——
await run('roundOffToYuan：2090 → 2000', () => {
  assert.strictEqual(roundOffToYuan(2090), 2000)
  assert.strictEqual(roundOffToYuan(2000), 2000)
  assert.strictEqual(roundOffToYuan(99), 0)
})

// —— applyOrderDiscount ——
await run('无优惠：原样返回，discountCents = 0', () => {
  assert.deepStrictEqual(
    applyOrderDiscount({ subtotalCents: 2347 }),
    { finalCents: 2347, discountCents: 0 }
  )
})
await run('9 折：四舍五入到分', () => {
  const r = applyOrderDiscount({ subtotalCents: 2347, discountRate: 90 })
  assert.strictEqual(r.finalCents, 2112)   // 2347*0.9=2112.3 → 2112
  assert.strictEqual(r.discountCents, 235)
})
await run('100 折 = 不变；折扣率优先于直减（互斥传参兜底）', () => {
  assert.strictEqual(applyOrderDiscount({ subtotalCents: 1000, discountRate: 100 }).finalCents, 1000)
  const r = applyOrderDiscount({ subtotalCents: 1000, discountRate: 80, directCut: 1 })
  assert.strictEqual(r.finalCents, 800, '都传时以折扣为准')
})
await run('直减 0.5 元', () => {
  const r = applyOrderDiscount({ subtotalCents: 2347, directCut: 0.5 })
  assert.strictEqual(r.finalCents, 2297)
  assert.strictEqual(r.discountCents, 50)
})
await run('折扣率非法：0/101 抛错', () => {
  assert.throws(() => applyOrderDiscount({ subtotalCents: 1000, discountRate: 0 }), /折扣率/)
  assert.throws(() => applyOrderDiscount({ subtotalCents: 1000, discountRate: 101 }), /折扣率/)
})
await run('优惠后 ≤ 0 抛错', () => {
  assert.throws(() => applyOrderDiscount({ subtotalCents: 1000, directCut: 10 }), /大于 0/)
})
await run('非法输入：NaN 穿透拦截', () => {
  assert.throws(() => applyOrderDiscount({ subtotalCents: NaN }), /合计/)
  assert.throws(() => applyOrderDiscount({ subtotalCents: 1000, discountRate: NaN }), /折扣率/)
  assert.throws(() => applyOrderDiscount({ subtotalCents: 1000, directCut: NaN }), /直减/)
})

console.log(`\n${passed} passed, ${failed} failed`)
process.exit(failed ? 1 : 0)
