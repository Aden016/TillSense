import assert from 'node:assert'
import { summarize, slowMovers, topSellers, lowStockProducts, rangeSince } from '../app/utils/stats.js'

let passed = 0, failed = 0
async function run(name, fn) {
  try { await fn(); passed++; console.log(`  ok - ${name}`) }
  catch (e) { failed++; console.error(`  FAIL - ${name}: ${e.message}`) }
}

// —— summarize ——
await run('summarize：空订单全为 0', () => {
  const s = summarize([])
  assert.deepStrictEqual(s, { sales: 0, profit: 0, orderCount: 0, itemCount: 0 })
})
await run('summarize：销售额/毛利/件数/订单数正确，无浮点误差', () => {
  const orders = [
    { total: 10.1, cost_total: 6.05, item_count: 2 },
    { total: 20.2, cost_total: 13.96, item_count: 3 }
  ]
  const s = summarize(orders)
  assert.strictEqual(s.sales, 30.3)        // 10.1+20.2 浮点和应为 30.3（分位整算）
  assert.strictEqual(s.profit, 10.29)      // (10.1-6.05)+(20.2-13.96)
  assert.strictEqual(s.orderCount, 2)
  assert.strictEqual(s.itemCount, 5)
})
await run('summarize：负毛利分位整算正确', () => {
  const s = summarize([{ total: 5, cost_total: 8, item_count: 1 }])
  assert.strictEqual(s.profit, -3)
})

// —— slowMovers ——
const products = [
  { id: 1, name: 'A', is_active: 1 },
  { id: 2, name: 'B', is_active: 1 },
  { id: 3, name: 'C', is_active: 1 },
  { id: 4, name: 'D停售', is_active: 0 }
]
await run('slowMovers：窗口内无销量的在售商品', () => {
  const recentItems = [{ product_id: 1, qty: 3 }]
  const s = slowMovers(recentItems, products)
  assert.deepStrictEqual(s.map(p => p.id), [2, 3])   // B、C 近期无销量；D 停售不列
})
await run('slowMovers：全部有销量则空', () => {
  const recentItems = [{ product_id: 1, qty: 1 }, { product_id: 2, qty: 2 }, { product_id: 3, qty: 1 }]
  assert.deepStrictEqual(slowMovers(recentItems, products), [])
})
await run('slowMovers：空窗口则全部在售商品均滞销', () => {
  assert.deepStrictEqual(slowMovers([], products).map(p => p.id), [1, 2, 3])
})

// —— 回归：已有函数行为不变 ——
await run('topSellers：按销量降序前2', () => {
  const items = [{ product_id: 1, qty: 1 }, { product_id: 2, qty: 5 }, { product_id: 3, qty: 3 }]
  assert.deepStrictEqual(topSellers(items, 2), [[2, 5], [3, 3]])
})
await run('lowStockProducts：stock<=阈值', () => {
  const ps = [
    { stock: 3, low_stock_threshold: 5, name: 'x' },
    { stock: 6, low_stock_threshold: 5, name: 'y' },
    { stock: 0, low_stock_threshold: undefined, name: 'z' }
  ]
  assert.deepStrictEqual(lowStockProducts(ps).map(p => p.name), ['x', 'z'])
})

// —— rangeSince ——
await run('rangeSince：今日窗口起点=当日00:00', () => {
  const night = new Date(2026, 10, 6, 22, 30, 0).getTime()   // 本地 2026-11-06 22:30
  const start = new Date(2026, 10, 6, 0, 0, 0).getTime()
  assert.strictEqual(rangeSince('今日', night), start)
})
await run('rangeSince：近7日起点=6天前00:00（含今天共7个自然日）', () => {
  const day = new Date(2026, 10, 6, 15, 0, 0).getTime()
  const expect = new Date(2026, 9, 31, 0, 0, 0).getTime()    // 2026-11-06 减 6 天 = 2026-10-31（含今天共 7 个自然日）
  assert.strictEqual(rangeSince('近7日', day), expect)
})
await run('rangeSince：未知范围抛错', () => {
  assert.throws(() => rangeSince('今年', Date.now()), /未知时间范围/)
})

// —— 批次 B：summarize 支持单商品退货扣减（功能 7 报表冲减） ——
await run('summarize：refunds 扣减销售额与毛利，orderCount 不变', () => {
  const orders = [{ total: 10, cost_total: 6, item_count: 2 }]
  const refunds = [{ amount: 3.5, cost: 2, qty: 1 }]
  const s = summarize(orders, refunds)
  assert.strictEqual(s.sales, 6.5)
  assert.strictEqual(s.profit, 2.5)   // (10-6) - (3.5-2)
  assert.strictEqual(s.orderCount, 1, '单商品退不减订单数')
  assert.strictEqual(s.itemCount, 1)
})
await run('summarize：多笔退款累计扣减，分位整算', () => {
  const orders = [{ total: 30.3, cost_total: 20.01, item_count: 5 }]
  const refunds = [{ amount: 3.5, cost: 2 }, { amount: 0.1, cost: 0.05 }]
  const s = summarize(orders, refunds)
  assert.strictEqual(s.sales, 26.7)
  assert.strictEqual(s.profit, 8.74)  // 10.29 - (3.5-2) - (0.1-0.05)
})
await run('summarize：无 refunds 参数行为不变（向后兼容）', () => {
  const s = summarize([{ total: 10, cost_total: 6, item_count: 1 }])
  assert.deepStrictEqual(s, { sales: 10, profit: 4, orderCount: 1, itemCount: 1 })
})

// —— 批次 C：周结/月结窗口（功能 17） ——
await run('rangeSince：本周起点=周一00:00', () => {
  const fri = new Date(2026, 10, 6, 15, 0, 0).getTime()      // 2026-11-06 周五
  const expect = new Date(2026, 10, 2, 0, 0, 0).getTime()    // 本周一 2026-11-02
  assert.strictEqual(rangeSince('本周', fri), expect)
})
await run('rangeSince：周一时本周起点=当天00:00（不回退到上周）', () => {
  const mon = new Date(2026, 10, 2, 9, 0, 0).getTime()
  const expect = new Date(2026, 10, 2, 0, 0, 0).getTime()
  assert.strictEqual(rangeSince('本周', mon), expect)
})
await run('rangeSince：周日回退到上周一', () => {
  const sun = new Date(2026, 10, 8, 12, 0, 0).getTime()      // 2026-11-08 周日
  const expect = new Date(2026, 10, 2, 0, 0, 0).getTime()
  assert.strictEqual(rangeSince('本周', sun), expect)
})
await run('rangeSince：本月起点=1号00:00', () => {
  const day = new Date(2026, 10, 6, 15, 0, 0).getTime()
  const expect = new Date(2026, 10, 1, 0, 0, 0).getTime()
  assert.strictEqual(rangeSince('本月', day), expect)
})

// —— 批次 C：客单价/连带率（功能 23） ——
import { avgTicket, payBreakdown } from '../app/utils/stats.js'
await run('avgTicket：客单价分位整算、连带率保留小数', () => {
  const t = avgTicket([
    { total: 30, item_count: 4 },
    { total: 10, item_count: 2 }
  ])
  // 销售额 40 / 2 单 = 20 元；件数 6 / 2 = 3
  assert.strictEqual(t.avgPrice, 20)
  assert.strictEqual(t.itemsPerOrder, 3)
})
await run('avgTicket：除不尽分位整算', () => {
  const t = avgTicket([{ total: 10, item_count: 1 }, { total: 5, item_count: 1 }, { total: 5, item_count: 1 }])
  // 20/3 = 6.666… → 6.67
  assert.strictEqual(t.avgPrice, 6.67)
  assert.strictEqual(t.itemsPerOrder, 1)
})
await run('avgTicket：空数组返回 0', () => {
  assert.deepStrictEqual(avgTicket([]), { avgPrice: 0, itemsPerOrder: 0 })
})
await run('avgTicket：部分退货后按净销售额和净件数计算', () => {
  const t = avgTicket(
    [{ total: 30, item_count: 4 }],
    [{ amount: 6, qty: 1 }]
  )
  assert.strictEqual(t.avgPrice, 24)
  assert.strictEqual(t.itemsPerOrder, 3)
})

// —— 批次 C：支付方式汇总（功能 17） ——
await run('payBreakdown：按 pay_type 聚合金额与笔数，按金额降序', () => {
  const rows = payBreakdown([
    { pay_type: 'cash', total: 10 },
    { pay_type: 'wechat', total: 30 },
    { pay_type: 'cash', total: 5.5 },
    { pay_type: 'alipay', total: 8 }
  ])
  assert.deepStrictEqual(rows, [
    { payType: 'wechat', count: 1, total: 30 },
    { payType: 'cash', count: 2, total: 15.5 },
    { payType: 'alipay', count: 1, total: 8 }
  ])
})
await run('payBreakdown：空数组返回空', () => {
  assert.deepStrictEqual(payBreakdown([]), [])
})
await run('payBreakdown：按原订单支付方式冲减退款', () => {
  const rows = payBreakdown(
    [{ pay_type: 'cash', total: 20 }, { pay_type: 'wechat', total: 30 }],
    [{ pay_type: 'cash', amount: 5 }]
  )
  assert.deepStrictEqual(rows, [
    { payType: 'wechat', count: 1, total: 30 },
    { payType: 'cash', count: 1, total: 15 }
  ])
})

// —— 退货后的净销售明细：排行榜、滞销和毛利使用净数量 ——
import { netOrderItems, profitRanking, pickLossMakers } from '../app/utils/stats.js'
await run('netOrderItems：按订单+商品扣减退款数量并移除全退明细', () => {
  const items = [
    { order_id: 1, product_id: 1, qty: 3 },
    { order_id: 1, product_id: 2, qty: 2 }
  ]
  const refunds = [
    { order_id: 1, product_id: 1, qty: 1 },
    { order_id: 1, product_id: 2, qty: 2 }
  ]
  const net = netOrderItems(items, refunds)
  assert.deepStrictEqual(net, [{ order_id: 1, product_id: 1, qty: 2 }])
})
await run('netOrderItems：称重小数退款可按三位精度扣减', () => {
  const net = netOrderItems(
    [{ order_id: 2, product_id: 9, qty: 1.5 }],
    [{ order_id: 2, product_id: 9, qty: 0.25 }]
  )
  assert.strictEqual(net[0].qty, 1.25)
})

// —— 批次 C：商品毛利排行（功能 18） ——
await run('profitRanking：按商品聚合销售额/成本/毛利/毛利率，按毛利降序', () => {
  const items = [
    { product_id: 1, name: '可乐', price: 3, cost: 2, qty: 10 },
    { product_id: 2, name: '烟', price: 20, cost: 17, qty: 5 },
    { product_id: 1, name: '可乐', price: 3, cost: 2, qty: 5 }
  ]
  const rank = profitRanking(items)
  assert.deepStrictEqual(rank, [
    { productId: 2, name: '烟', qty: 5, sales: 100, cost: 85, profit: 15, margin: 0.15 },
    { productId: 1, name: '可乐', qty: 15, sales: 45, cost: 30, profit: 15, margin: 0.3333 }
  ])
})
await run('profitRanking：亏本商品毛利为负、margin 为负', () => {
  const rank = profitRanking([{ product_id: 3, name: '促销品', price: 1, cost: 1.5, qty: 4 }])
  assert.strictEqual(rank[0].profit, -2)
  assert.strictEqual(rank[0].margin, -0.5)
})
await run('profitRanking：浮点价格分位整算', () => {
  const rank = profitRanking([{ product_id: 4, name: 'A', price: 3.5, cost: 2.1, qty: 3 }])
  assert.strictEqual(rank[0].sales, 10.5)
  assert.strictEqual(rank[0].profit, 4.2)
})
await run('profitRanking：空数组返回空', () => {
  assert.deepStrictEqual(profitRanking([]), [])
})
await run('pickLossMakers：销量达阈值且不赚钱的商品', () => {
  const rank = [
    { productId: 1, name: '好卖的亏本货', qty: 10, profit: -2 },
    { productId: 2, name: '低量亏本', qty: 2, profit: -1 },
    { productId: 3, name: '赚钱', qty: 20, profit: 30 }
  ]
  const loss = pickLossMakers(rank)
  assert.deepStrictEqual(loss.map(x => x.name), ['好卖的亏本货'])
})

// —— 批次 C：保本营业额（功能 20） ——
import { breakEvenSales } from '../app/utils/stats.js'
await run('breakEvenSales：固定开支÷平均毛利率', () => {
  assert.strictEqual(breakEvenSales(200, 1000, 250), 800)
})
await run('breakEvenSales：销售额为 0 或毛利率非正 → null（无法估算）', () => {
  assert.strictEqual(breakEvenSales(200, 0, 0), null)
  assert.strictEqual(breakEvenSales(200, 100, -5), null)
})
await run('breakEvenSales：固定开支 <= 0 → null', () => {
  assert.strictEqual(breakEvenSales(0, 1000, 250), null)
})
await run('breakEvenSales：结果分位整算', () => {
  // 毛利率 0.2 → 100/0.2 = 500；毛利 33.4/1000=0.0334 → 200/0.0334 = 5988.02…
  assert.strictEqual(breakEvenSales(200, 1000, 33.4), 5988.02)
})

// —— 批次 C：日目标进度条（功能 21） ——
import { dayProgress } from '../app/utils/stats.js'
await run('dayProgress：进行中返回百分比', () => {
  assert.deepStrictEqual(dayProgress(350, 500), { percent: 70, reached: false })
})
await run('dayProgress：达成封顶 100 并标记 reached', () => {
  assert.deepStrictEqual(dayProgress(600, 500), { percent: 100, reached: true })
})
await run('dayProgress：未设目标（<=0）返回 null', () => {
  assert.strictEqual(dayProgress(100, 0), null)
  assert.strictEqual(dayProgress(100, -5), null)
})

// —— 批次 C：利润模拟器（功能 24） ——
import { profitSim } from '../app/utils/stats.js'
await run('profitSim：毛利率、每件毛利、保本销量', () => {
  const r = profitSim(3, 2, 600)
  assert.strictEqual(r.marginPerUnit, 1)
  assert.strictEqual(r.margin, 0.3333)         // 1/3 保留 4 位
  assert.strictEqual(r.breakEvenQty, 600)      // 600/1
})
await run('profitSim：保本销量向上取整', () => {
  // 每件毛利 0.7，固定 100 → 142.857… → 143
  assert.strictEqual(profitSim(3.5, 2.8, 100).breakEvenQty, 143)
})
await run('profitSim：售价 <= 进价抛错', () => {
  assert.throws(() => profitSim(2, 2, 100), /售价须大于进价/)
  assert.throws(() => profitSim(1, 2, 100), /售价须大于进价/)
})
await run('profitSim：非法输入抛错', () => {
  assert.throws(() => profitSim(0, 0.5, 100), /售价/)
  assert.throws(() => profitSim(3, -1, 100), /进价/)
  assert.throws(() => profitSim(3, 2, -5), /固定开支/)
})

console.log(`\n${passed} passed, ${failed} failed`)
process.exit(failed ? 1 : 0)
