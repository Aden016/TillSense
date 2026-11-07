/**
 * 统计与经营建议的纯函数模块
 * 只吃数组/对象，不依赖 uni API，可用 Node 直接跑断言测试
 */
import { toCents, fromCents } from './money.js'

function roundQty(v) {
  return Math.round((Number(v) || 0) * 1000) / 1000
}

/**
 * 扣除单商品退货后的净销售明细。
 * 以 order_id + product_id 关联退款行；数量归零的商品不再参与销量/排行/滞销判断。
 */
export function netOrderItems(orderItems, refunds = []) {
  const refunded = new Map()
  for (const r of refunds) {
    const key = `${r.order_id}:${r.product_id}`
    refunded.set(key, roundQty((refunded.get(key) || 0) + Number(r.qty || 0)))
  }
  return orderItems
    .map(it => {
      const key = `${it.order_id}:${it.product_id}`
      const qty = roundQty(Number(it.qty || 0) - (refunded.get(key) || 0))
      return { ...it, qty }
    })
    .filter(it => it.qty > 0.0005)
}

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
    itemCount -= Number(r.qty || 0)
  }
  return {
    sales: fromCents(totalCents - refundCents),
    profit: fromCents(totalCents - costCents - (refundCents - refundCostCents)),
    orderCount: orders.length,
    itemCount: Math.max(0, roundQty(itemCount))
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
export function avgTicket(orders, refunds = []) {
  if (!orders.length) return { avgPrice: 0, itemsPerOrder: 0 }
  let totalCents = 0, items = 0
  for (const o of orders) {
    totalCents += toCents(o.total)
    items += o.item_count || 0
  }
  for (const r of refunds) {
    totalCents -= toCents(r.amount)
    items -= Number(r.qty || 0)
  }
  const avgCents = Math.round(totalCents / orders.length)
  return {
    avgPrice: fromCents(avgCents),
    itemsPerOrder: Math.round((Math.max(0, items) / orders.length) * 10) / 10
  }
}

/** 支付方式汇总：[{ payType, count, total }]，按 total 降序 */
export function payBreakdown(orders, refunds = []) {
  const map = new Map()
  for (const o of orders) {
    const k = o.pay_type || 'cash'
    const cur = map.get(k) || { payType: k, count: 0, cents: 0 }
    cur.count++
    cur.cents += toCents(o.total)
    map.set(k, cur)
  }
  for (const r of refunds) {
    const k = r.pay_type || 'cash'
    const cur = map.get(k) || { payType: k, count: 0, cents: 0 }
    cur.cents -= toCents(r.amount)
    map.set(k, cur)
  }
  return [...map.values()]
    .map(r => ({ payType: r.payType, count: r.count, total: fromCents(r.cents) }))
    .sort((a, b) => b.total - a.total)
}

// —— 批次 C：商品毛利排行（功能 18）。items 须为已过滤 status='ok' 订单的明细行 ——
/** 按商品聚合销量/销售额/成本/毛利/毛利率，按毛利降序（同毛利按销售额） */
export function profitRanking(orderItems) {
  const map = new Map()
  for (const it of orderItems) {
    const k = it.product_id
    const cur = map.get(k) || {
      productId: k, name: it.name, qty: 0, salesCents: 0, costCents: 0
    }
    cur.qty += it.qty
    cur.salesCents += toCents(it.price) * it.qty
    cur.costCents += toCents(it.cost) * it.qty
    map.set(k, cur)
  }
  return [...map.values()]
    .map(r => {
      const profitCents = r.salesCents - r.costCents
      return {
        productId: r.productId,
        name: r.name,
        qty: r.qty,
        sales: fromCents(r.salesCents),
        cost: fromCents(r.costCents),
        profit: fromCents(profitCents),
        // 毛利率 = 毛利/销售额，保留 4 位；无销量记 0
        margin: r.salesCents ? Math.round((profitCents / r.salesCents) * 10000) / 10000 : 0
      }
    })
    .sort((a, b) => (toCents(b.profit) - toCents(a.profit)) || (toCents(b.sales) - toCents(a.sales)))
}

/** "卖得多但不赚钱"：销量 >= minQty（默认 5 件/斤）且毛利 <= 0 */
export function pickLossMakers(ranking, minQty = 5) {
  return ranking.filter(r => r.qty >= minQty && r.profit <= 0)
}

// —— 批次 C：保本营业额（功能 20）。sales/profit 须为同窗口（status='ok' + refunds 冲减后）口径 ——
/** 保本营业额 = 固定开支 ÷ 平均毛利率；无法估算（无销售额/毛利率非正/无开支）返回 null */
export function breakEvenSales(fixedCost, sales, profit) {
  if (!(fixedCost > 0)) return null
  const marginCents = toCents(profit)
  const salesCents = toCents(sales)
  if (!salesCents || marginCents <= 0) return null
  const margin = marginCents / salesCents
  return Math.round((fixedCost / margin) * 100) / 100
}

// —— 批次 C：日目标进度条（功能 21） ——
/** 日目标进度：percent 封顶 100；target<=0（未设目标）返回 null */
export function dayProgress(todaySales, target) {
  if (!(target > 0)) return null
  const percent = Math.min(100, Math.round((toCents(todaySales) / toCents(target)) * 100))
  return { percent, reached: percent >= 100 }
}

// —— 批次 C：利润模拟器（功能 24） ——
/**
 * 输入售价/进价/每月固定开支（摊到该商品的量），算毛利率与保本销量
 * @returns {{ marginPerUnit: number, margin: number, breakEvenQty: number }}
 */
export function profitSim(price, cost, monthlyFixed) {
  if (!(price > 0)) throw new Error('售价须大于 0')
  if (!(cost >= 0)) throw new Error('进价不能为负')
  if (!(monthlyFixed >= 0)) throw new Error('固定开支不能为负')
  const marginPerUnitCents = toCents(price) - toCents(cost)
  if (marginPerUnitCents <= 0) throw new Error('售价须大于进价')
  const marginPerUnit = fromCents(marginPerUnitCents)
  return {
    marginPerUnit,
    // 毛利率 = 每件毛利/售价，保留 4 位
    margin: Math.round((marginPerUnitCents / toCents(price)) * 10000) / 10000,
    breakEvenQty: Math.ceil(monthlyFixed / marginPerUnit)
  }
}
