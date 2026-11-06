/** 规则拼接经营建议（spec 6.4）：无数据则返回空数组，不凑文案 */
export function buildAdvice({ lowStock = [], top = [], slow = [] }) {
  const tips = []
  if (lowStock.length) {
    tips.push(`${lowStock.length} 件商品库存不足，建议尽快补货`)
  }
  if (top.length) {
    const [, bestQty] = top[0]
    tips.push(`最畅销商品近 7 日售出 ${bestQty} 件，可保持备货`)
  }
  if (slow.length) {
    tips.push(`${slow.length} 个商品近 7 日无销量，可考虑促销或调整陈列`)
  }
  return tips
}
