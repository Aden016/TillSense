/**
 * 统计与经营建议的纯函数模块
 * 只吃数组/对象，不依赖 uni API，可用 Node 直接跑断言测试
 */
import { toCents, fromCents } from './money.js'

/** 低库存商品：stock <= low_stock_threshold */
export function lowStockProducts(products) {
  return products.filter(p => p.stock <= (p.low_stock_threshold != null ? p.low_stock_threshold : 5))
}

/** 畅销榜：按销量合计降序取前 n */
export function topSellers(orderItems, n = 5) {
  const map = new Map()
  for (const it of orderItems) {
    map.set(it.product_id, (map.get(it.product_id) || 0) + it.qty)
  }
  return [...map.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, n)
}

/** 滞销：窗口内（recentItems 已按时间过滤）无销量的在售商品 */
export function slowMovers(recentItems, products) {
  const soldIds = new Set(recentItems.map(it => it.product_id))
  return products.filter(p => p.is_active === 1 && !soldIds.has(p.id))
}

/** 时间范围内订单汇总：分位整算避免浮点误差；refunds 为窗口内单商品退货行（功能 7 报表冲减） */
export function summarize(orders, refunds = []) {
  let totalCents = 0, costCents = 0, itemCount = 0, refundCents = 0, refundCostCents = 0
  for (const o of orders) {
    totalCents += toCents(o.total)
    costCents += toCents(o.cost_total)
    itemCount += o.item_count || 0
  }
  for (const r of refunds) {
    refundCents += toCents(r.amount)
    refundCostCents += toCents(r.cost)
  }
  return {
    sales: fromCents(totalCents - refundCents),
    profit: fromCents(totalCents - costCents - (refundCents - refundCostCents)),
    orderCount: orders.length,
    itemCount
  }
}

const DAY = 24 * 60 * 60 * 1000
const RANGES = { '今日': 1, '近7日': 7, '近30日': 30 }

/** 时间窗口起点（本地时区自然日 00:00 的毫秒时间戳）：今日=当日 00:00；近N日=含今天共 N 个自然日；
 *  本周=周一 00:00（周日回退到上周一）；本月=1 号 00:00（功能 17 周结/月结） */
export function rangeSince(range, now = Date.now()) {
  const d = new Date(now)
  d.setHours(0, 0, 0, 0)
  if (range === '本周') {
    // getDay() 0=周日；换算为周一=0 … 周日=6，回退相应天数
    const back = (d.getDay() + 6) % 7
    return d.getTime() - back * DAY
  }
  if (range === '本月') {
    return new Date(d.getFullYear(), d.getMonth(), 1).getTime()
  }
  const days = RANGES[range]
  if (!days) throw new Error(`未知时间范围: ${range}`)
  if (days === 1) return d.getTime()
  return d.getTime() - (days - 1) * DAY
}

// —— 批次 C：客单价/连带率（功能 23）。orders 须为已过滤 status='ok' 的行 ——
/** 客单价 = 销售额/订单数（分位整算）；连带率 = 销售件数/订单数 */
export function avgTicket(orders) {
  if (!orders.length) return { avgPrice: 0, itemsPerOrder: 0 }
  let totalCents = 0, items = 0
  for (const o of orders) {
    totalCents += toCents(o.total)
    items += o.item_count || 0
  }
  const avgCents = Math.round(totalCents / orders.length)
  return {
    avgPrice: fromCents(avgCents),
    itemsPerOrder: Math.round((items / orders.length) * 10) / 10
  }
}

/** 支付方式汇总：[{ payType, count, total }]，按 total 降序 */
export function payBreakdown(orders) {
  const map = new Map()
  for (const o of orders) {
    const k = o.pay_type || 'cash'
    const cur = map.get(k) || { payType: k, count: 0, cents: 0 }
    cur.count++
    cur.cents += toCents(o.total)
    map.set(k, cur)
  }
  return [...map.values()]
    .map(r => ({ payType: r.payType, count: r.count, total: fromCents(r.cents) }))
    .sort((a, b) => b.total - a.total)
}
