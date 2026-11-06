import assert from 'node:assert'
import { isValidEan13, gramsToJin, parseScaleCode } from '../app/utils/scalecode.js'

let passed = 0, failed = 0
async function run(name, fn) {
  try { await fn(); passed++; console.log(`  ok - ${name}`) }
  catch (e) { failed++; console.error(`  FAIL - ${name}: ${e.message}`) }
}

// —— EAN-13 校验位 ——
await run('isValidEan13：校验位正确', () => {
  assert.strictEqual(isValidEan13('2001234015004'), true)
})
await run('isValidEan13：校验位错误', () => {
  assert.strictEqual(isValidEan13('2001234015000'), false)
})
await run('isValidEan13：非 13 位/非数字拒绝', () => {
  assert.strictEqual(isValidEan13('20012340150'), false)
  assert.strictEqual(isValidEan13('20012340150ab'), false)
  assert.strictEqual(isValidEan13(''), false)
  assert.strictEqual(isValidEan13(null), false)
})

// —— 克转斤 ——
await run('gramsToJin：整斤/半斤/5g 步进', () => {
  assert.strictEqual(gramsToJin(1500), 3)
  assert.strictEqual(gramsToJin(750), 1.5)
  assert.strictEqual(gramsToJin(5), 0.01)   // 秤精度 5g → 0.01 斤
  assert.strictEqual(gramsToJin(505), 1.01)
})

// —— 布局 A：2 + PLU6 + 5位克重 + 校验位 ——
// 2001234015004：校验位 4；PLU 001234，1500g
await run('parseScaleCode：布局 A（PLU6+5位克重）', () => {
  assert.deepStrictEqual(parseScaleCode('2001234015004'), [
    { plu: '001234', grams: 1500, jin: 3 }
  ])
})
await run('parseScaleCode：布局 A 半斤 750g', () => {
  // 2000123007502：校验位 2；PLU 000123，750g
  assert.deepStrictEqual(parseScaleCode('2000123007502'), [
    { plu: '000123', grams: 750, jin: 1.5 }
  ])
})

// —— 布局 B：2 + PLU5 + 6位克重 + 校验位 ——
// 2000120015005：A 解析得 PLU 000120（不存在的档），B 解析得 PLU 00012、1500g
await run('parseScaleCode：布局 B 作次优先候选保留', () => {
  const cands = parseScaleCode('2000120015005')
  assert.deepStrictEqual(cands[0], { plu: '000120', grams: 1500, jin: 3 }) // A 优先
  assert.deepStrictEqual(cands[1], { plu: '00012', grams: 1500, jin: 3 })  // B 兜底
})

// —— 歧义场景：PLU 末位 0 + 克重 ≤ 5 万时 A/B 均合法，按 A → B 返回两个候选 ——
// 2001230015008：A → PLU 001230/1500g；B → PLU 00123/1500g
await run('parseScaleCode：歧义码返回 A、B 两个候选', () => {
  const cands = parseScaleCode('2001230015008')
  assert.strictEqual(cands.length, 2)
  assert.deepStrictEqual(cands[0], { plu: '001230', grams: 1500, jin: 3 })
  assert.deepStrictEqual(cands[1], { plu: '00123', grams: 1500, jin: 3 })
})

// —— 非法输入 ——
await run('parseScaleCode：校验位错返回空', () => {
  assert.deepStrictEqual(parseScaleCode('2001234015000'), [])
})
await run('parseScaleCode：非 2 前缀（普通商品码）不解析', () => {
  assert.deepStrictEqual(parseScaleCode('6901234567892'), [])
})
await run('parseScaleCode：长度/字符非法返回空', () => {
  assert.deepStrictEqual(parseScaleCode('20012340150'), [])
  assert.deepStrictEqual(parseScaleCode('20012340150abc'), [])
  assert.deepStrictEqual(parseScaleCode(''), [])
  assert.deepStrictEqual(parseScaleCode(null), [])
})
await run('parseScaleCode：0 克重返回空（防止误读加 0 斤）', () => {
  // 2001234000000：A/B 克重均为 0
  assert.deepStrictEqual(parseScaleCode('2001234000000'), [])
})
await run('parseScaleCode：克重 > 50kg 返回空（上限防误读）', () => {
  // 2001234505000：A 克重 50500g 超上限，B 克重 450500g 也超
  assert.deepStrictEqual(parseScaleCode('2001234505000'), [])
})

console.log(`\n通过 ${passed}，失败 ${failed}`)
if (failed) process.exit(1)
