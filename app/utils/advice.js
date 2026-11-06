/** 规则拼接经营建议（spec 6.4）：无数据则返回空数组，不凑文案。
 *  批次 C 扩充（功能 22）：breakEven（保本未达成提醒）、lossMakers（卖得多不赚钱提醒）
 *  批次 D 扩充（功能 13）：expiring { expired, soon }（临期/过期提醒，合并一条）
 *  不传字段行为不变 */
export function buildAdvice({ lowStock = [], top = [], slow = [], breakEven = null, lossMakers = [], expiring = null }) {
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
  if (breakEven && breakEven.required > 0 && breakEven.sales < breakEven.required) {
    const gap = Math.round((breakEven.required - breakEven.sales) * 100) / 100
    tips.push(`今日营业额 ¥${breakEven.sales}，距保本还差 ¥${gap}（保本线 ¥${breakEven.required}）`)
  }
  if (lossMakers.length) {
    const names = lossMakers.slice(0, 2).map(r => r.name).join('、')
    tips.push(`${names} 卖得多但不赚钱，建议检查进价与定价`)
  }
  if (expiring && (expiring.expired > 0 || expiring.soon > 0)) {
    const parts = []
    if (expiring.expired > 0) parts.push(`${expiring.expired} 件已过期`)
    if (expiring.soon > 0) parts.push(`${expiring.soon} 件 7 天内临期`)
    tips.push(`${parts.join('、')}，建议优先处理（商品页可看临期标）`)
  }
  return tips
}
