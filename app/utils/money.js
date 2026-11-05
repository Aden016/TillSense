/**
 * 金额工具：元 <-> 分，避免浮点误差
 * 统计计算一律先转分（整数）再算，展示时转回元
 */

/** 元 -> 分（整数，四舍五入） */
export function toCents(yuan) {
  return Math.round(Number(yuan || 0) * 100)
}

/** 分 -> 元 */
export function fromCents(cents) {
  return cents / 100
}

/** 格式化为两位小数字符串 */
export function fmt(yuan) {
  return (Number(yuan) || 0).toFixed(2)
}
