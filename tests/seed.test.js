import assert from 'node:assert'
import { makeSeedData, buildSeedSqls } from '../app/utils/seed.js'
import { toCents } from '../app/utils/money.js'

let passed = 0, failed = 0
async function run(name, fn) {
  try { await fn(); passed++; console.log(`  ok - ${name}`) }
  catch (e) { failed++; console.error(`  FAIL - ${name}: ${e.message}`) }
}

const NOW = new Date('2026-11-10T12:00:00').getTime()
const data = makeSeedData(NOW)

await run('makeSeedData：确定性——同一时间戳两次生成完全一致', () => {
  assert.deepStrictEqual(makeSeedData(NOW), data)
})

await run('makeSeedData：商品覆盖称重/低库存/临期/畅销标签', () => {
  assert.ok(data.products.length >= 10, '商品不少于 10 个')
  const weight = data.products.filter(p => p.unitType === 'weight')
  assert.strictEqual(weight.length, 2, '称重商品 2 个')
  weight.forEach(p => assert.ok(p.plu, '称重商品须有 plu 秤码'))
  assert.ok(data.products.some(p => p.stock <= p.low), '有低库存商品')
  assert.ok(data.products.some(p => p.expireDate), '有带到期日商品')
  assert.ok(data.products.filter(p => p.quick).length >= 5, '收银快捷位商品充足')
})

await run('makeSeedData：订单金额/件数与明细自洽（分位整算）', () => {
  assert.ok(data.orders.length >= 15, '近 7 日订单充足')
  const dayStart = new Date(NOW); dayStart.setHours(0, 0, 0, 0)
  for (const o of data.orders) {
    const sumCents = o.items.reduce((s, it) => s + Math.round(toCents(it.price) * it.qty), 0) - toCents(o.discount)
    assert.strictEqual(toCents(o.total), sumCents, `订单总额应等于明细合计-优惠：${o.createdAt}`)
    assert.strictEqual(o.itemCount, o.items.reduce((s, it) => s + it.qty, 0), 'item_count = 明细件数合计')
    assert.ok(toCents(o.total) > 0, '订单总额须大于 0（与 buildSettleSqls 口径一致）')
    // 近 7 日窗口（自然日口径）；今天的订单允许时间戳晚于 NOW（当日稍晚时段的演示单，仍计入"今日"），
    // 但 6 天前的订单必须落在窗口内、不得超前
    assert.ok(o.createdAt >= dayStart.getTime() - 6 * 86400000, '订单须落在近 7 日窗口内')
    if (o.createdAt < dayStart.getTime()) assert.ok(o.createdAt <= NOW, '历史订单时间不超前')
  }
  assert.ok(data.orders.some(o => o.createdAt >= dayStart.getTime()), '今天有订单')
})

await run('makeSeedData：刻意覆盖作废/优惠/赊账场景', () => {
  assert.strictEqual(data.orders.filter(o => o.status === 'void').length, 1, '恰好 1 单作废')
  assert.strictEqual(data.orders.filter(o => o.status === 'ok' && o.discount > 0).length, 1, '恰好 1 单整单优惠')
  const creditOrders = data.orders.filter(o => o.payType === 'credit' && o.status === 'ok')
  assert.strictEqual(creditOrders.length, 1, '恰好 1 笔赊账订单')
})

await run('makeSeedData：赊账/预约/挂单/配置齐备', () => {
  const creditOrder = data.orders.find(o => o.payType === 'credit' && o.status === 'ok')
  const linked = data.credits.find(c => c.orderCreatedAt === creditOrder.createdAt)
  assert.ok(linked, '赊账订单有对应赊账记录')
  assert.strictEqual(toCents(linked.amount), toCents(creditOrder.total), '赊账金额=订单总额')
  assert.strictEqual(linked.status, 'open')
  assert.ok(data.credits.some(c => c.status === 'settled'), '有已结清赊账')
  assert.strictEqual(data.reservations.filter(r => r.status === 'open').length, 2, '2 条待备货预约')
  assert.strictEqual(data.reservations.filter(r => r.status === 'done').length, 1, '1 条已完成预约')
  assert.ok(data.purchases.length >= 3, '有采购入库流水')
  for (const row of data.hold.cart) {
    assert.ok(row.barcode && row.name && row.unitType && row.priceOrig != null, '挂单购物车行符合收银页契约')
  }
  assert.strictEqual(data.hold.cart.length, 2, '挂单 2 行商品')
  assert.ok(data.settings.some(s => s.key === 'daily_target' && Number(s.value) > 0), '有日目标配置')
  assert.ok(data.settings.some(s => s.key === 'fixed_cost' && Number(s.value) > 0), '有固定开支配置')
})

await run('buildSeedSqls：SQL 数量与转义正确', () => {
  const sqls = buildSeedSqls(data)
  const itemCount = data.orders.reduce((s, o) => s + o.items.length, 0)
  const count = (re) => sqls.filter(s => re.test(s)).length
  assert.strictEqual(count(/^INSERT INTO products /m), data.products.length, '商品 INSERT 数量')
  assert.strictEqual(count(/^INSERT INTO orders /m), data.orders.length, '订单 INSERT 数量')
  assert.strictEqual(count(/INSERT INTO order_items /), itemCount, '明细 INSERT 数量 = Σ行数')
  assert.strictEqual(count(/^INSERT INTO credit_ledger /m), data.credits.length, '赊账 INSERT 数量')
  assert.strictEqual(count(/^INSERT INTO reservations /m), data.reservations.length, '预约 INSERT 数量')
  assert.strictEqual(count(/^INSERT INTO purchases /m), data.purchases.length, '采购 INSERT 数量')
  assert.strictEqual(count(/^INSERT OR REPLACE INTO settings /m), data.settings.length, '配置 INSERT 数量')
  // 挂单 cart 是 JSON 字符串，经 esc 转义后应可还原
  const holdSql = sqls.find(s => s.startsWith('INSERT INTO holds'))
  const raw = holdSql.match(/VALUES \('(.*)',/s)[1].replace(/''/g, "'")
  const cart = JSON.parse(raw)
  assert.deepStrictEqual(cart, data.hold.cart, '挂单 JSON 转义往返一致')
  // 赊账订单外键用 created_at 子查询定位
  assert.match(
    sqls.find(s => s.startsWith('INSERT INTO credit_ledger') && s.includes("'open'")),
    /\(SELECT id FROM orders WHERE created_at = \d+\)/,
    '赊账记录通过订单时间戳回链'
  )
})

await run('buildSeedSqls：可空字段落 NULL，SQL 无 undefined/NaN 裸字面量', () => {
  const sqls = buildSeedSqls(data)
  sqls.forEach((s, i) => {
    assert.ok(!/\bundefined\b/.test(s), `SQL #${i} 含 undefined：${s.slice(0, 120)}`)
    assert.ok(!/\bNaN\b/.test(s), `SQL #${i} 含 NaN：${s.slice(0, 120)}`)
  })
  // 非称重商品无 plu，应落 NULL 而不是裸标识符（列序：...unit_type, plu, spec, unit...）
  assert.ok(
    sqls.some(s => s.startsWith('INSERT INTO products') && /'fixed', NULL, '/.test(s)),
    '非称重商品的 plu 应为 NULL 字面量'
  )
})

await run('buildSeedSqls：称重明细行 qty 保留斤数小数', () => {
  const sqls = buildSeedSqls(data)
  const weightItems = data.orders.flatMap(o => o.items).filter(it => it.qty % 1 !== 0)
  if (weightItems.length) {
    assert.ok(sqls.some(s => /INSERT INTO order_items/.test(s) && /, 1\.5,/.test(s)), '存在 1.5 斤的称重明细')
  }
})

console.log(`\nseed.test: ${passed} passed, ${failed} failed`)
if (failed) process.exit(1)
