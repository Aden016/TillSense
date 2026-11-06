/**
 * 保质期/临期判断（功能 13）：expire_date 为 YYYY-MM-DD 字符串（products.expire_date 列）
 * 口径：当天到期即 expired；距到期 ≤ 7 天为 soon；不填/非法日期一律 null（不误报）
 */

/** YYYY-MM-DD 解析为本地当天 00:00 时间戳，非法返回 null */
function parseDate(s) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s || ''))
  if (!m) return null
  const t = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]))
  // 反解校验（防止 2026-02-31 之类的伪日期）
  if (t.getMonth() !== Number(m[2]) - 1 || t.getDate() !== Number(m[3])) return null
  return t
}

const DAY = 24 * 60 * 60 * 1000

/**
 * @param {{expire_date?: string}} product
 * @param {Date|number} today 当前日期（Date 或时间戳）
 * @returns {'expired'|'soon'|null}
 */
export function shelfStatus(product, today = new Date()) {
  const expire = parseDate(product && product.expire_date)
  if (!expire) return null
  const t = today instanceof Date ? new Date(today.getTime()) : new Date(today)
  t.setHours(0, 0, 0, 0)
  if (t.getTime() >= expire.getTime()) return 'expired'
  if (expire.getTime() - t.getTime() <= 7 * DAY) return 'soon'
  return null
}
