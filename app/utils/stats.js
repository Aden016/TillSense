/**
 * 统计与经营建议的纯函数模块
 * 只吃数组/对象，不依赖 uni API，可用 Node 直接跑断言测试
 */
import { toCents, fromCents } from './money.js'

/** 低库存商品：stock <= low_stock_threshold */
export function lowStockProducts(products) {
  return products.filter(p => p.stock <= (p.low_stock_threshold ?? 5))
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

/** 时间范围内订单汇总：分位整算避免浮点误差 */
export function summarize(orders) {
  let totalCents = 0, costCents = 0, itemCount = 0
  for (const o of orders) {
    totalCents += toCents(o.total)
    costCents += toCents(o.cost_total)
    itemCount += o.item_count || 0
  }
  return {
    sales: fromCents(totalCents),
    profit: fromCents(totalCents - costCents),
    orderCount: orders.length,
    itemCount
  }
}
