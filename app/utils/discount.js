/**
 * 整单优惠纯函数：去尾到角抹零 / 折扣 / 直减
 * 全部分位整算（整数分），不依赖 uni API，可 Node 测试
 */
import { toCents } from './money.js'

/** 去尾到角：2347 分 → 2340 分 */
export function roundOffToJiao(cents) {
  return Math.floor(cents / 10) * 10
}

/** 去尾到元：2090 分 → 2000 分（设计稿“抹去 ¥0.90”的口径） */
export function roundOffToYuan(cents) {
  return Math.floor(cents / 100) * 100
}

/**
 * 整单优惠（折扣与直减互斥，都传时以折扣为准，页面层保证只传一个）
 * @param {object} p
 * @param {number} p.subtotalCents 优惠前合计（分）
 * @param {number|null} [p.discountRate] 折扣率百分数，90 = 9 折；null/undefined 不打折
 * @param {number|null} [p.directCut] 直减金额（元）；null/undefined 不直减
 * @returns {{finalCents: number, discountCents: number}}
 * @throws 折扣率不在 (0,100] 或优惠后金额 <= 0
 */
export function applyOrderDiscount({ subtotalCents, discountRate = null, directCut = null }) {
  // NaN 比较恒为 false 会穿透范围检查，先做有限性拦截（fail-fast）
  if (!Number.isFinite(subtotalCents)) throw new Error('优惠前合计须为有效数字')
  if (discountRate != null && !Number.isFinite(discountRate)) throw new Error('折扣率须为有效数字')
  if (directCut != null && !Number.isFinite(directCut)) throw new Error('直减金额须为有效数字')
  let finalCents = subtotalCents
  if (discountRate != null) {
    if (discountRate <= 0 || discountRate > 100) throw new Error('折扣率须在 (0, 100] 内')
    finalCents = Math.round(subtotalCents * discountRate / 100)
  } else if (directCut != null) {
    finalCents = subtotalCents - toCents(directCut)
  }
  if (finalCents <= 0) throw new Error('优惠后金额须大于 0')
  return { finalCents, discountCents: subtotalCents - finalCents }
}
