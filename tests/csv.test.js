import assert from 'node:assert'
import { toCSV } from '../app/utils/csv.js'

let passed = 0, failed = 0
async function run(name, fn) {
  try { await fn(); passed++; console.log(`  ok - ${name}`) }
  catch (e) { failed++; console.error(`  FAIL - ${name}: ${e.message}`) }
}

// —— toCSV ——
await run('toCSV：基本两行两列，逗号分隔', () => {
  const cols = [{ key: 'name', label: '名称' }, { key: 'price', label: '售价' }]
  const csv = toCSV([{ name: '可乐', price: 3 }, { name: '雪碧', price: 2.5 }], cols)
  assert.strictEqual(csv, '名称,售价\n可乐,3\n雪碧,2.5')
})
await run('toCSV：值含逗号 → 双引号包裹', () => {
  const csv = toCSV([{ a: 'x,y' }], [{ key: 'a', label: 'A' }])
  assert.strictEqual(csv, 'A\n"x,y"')
})
await run('toCSV：值含双引号 → 内部 "" 转义并包裹', () => {
  const csv = toCSV([{ a: 'he said "hi"' }], [{ key: 'a', label: 'A' }])
  assert.strictEqual(csv, 'A\n"he said ""hi"""')
})
await run('toCSV：值含换行 → 包裹', () => {
  const csv = toCSV([{ a: 'l1\nl2' }], [{ key: 'a', label: 'A' }])
  assert.strictEqual(csv, 'A\n"l1\nl2"')
})
await run('toCSV：数字原样，null/undefined 输出空串', () => {
  const csv = toCSV([{ a: 3.5, b: null, c: undefined }], [{ key: 'a', label: 'A' }, { key: 'b', label: 'B' }, { key: 'c', label: 'C' }])
  assert.strictEqual(csv, 'A,B,C\n3.5,,')
})

console.log(`\n${passed} passed, ${failed} failed`)
process.exit(failed ? 1 : 0)
