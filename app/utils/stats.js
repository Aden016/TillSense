/**
 * 统计与经营建议的纯函数模块
 * 只吃数组/对象，不依赖 uni API，可用 Node 直接跑断言测试
 */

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

/** TODO: 滞销商品（近7日无销量/从未售出） */
export function slowMovers(orderItems, products, sinceTs) {
  // 按需实现，见设计文档 6.4
  return []
}

/** TODO: 时间范围内的销售/毛利汇总 */
export function summarize(orders) {
  // 按需实现：SUM(total)、SUM(total-cost_total)、订单数、件数
  return { sales: 0, profit: 0, orderCount: 0, itemCount: 0 }
}
