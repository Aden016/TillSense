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

/** 距到期天数（正数为剩余天数，负数为已过期天数），无到期日返回 null */
export function daysLeft(product, today = new Date()) {
  const expire = parseDate(product && product.expire_date)
  if (!expire) return null
  const t = today instanceof Date ? new Date(today.getTime()) : new Date(today)
  t.setHours(0, 0, 0, 0)
  return Math.round((expire.getTime() - t.getTime()) / DAY)
}

/**
 * @param {{expire_date?: string, expire_warn_days?: number}} product
 * @param {Date|number} today 当前日期（Date 或时间戳）
 * @returns {'expired'|'soon'|null}
 */
export function shelfStatus(product, today = new Date()) {
  const left = daysLeft(product, today)
  if (left === null) return null
  if (left <= 0) return 'expired'
  // 设计稿：默认到期前 30 天标黄，商品可单独设置提醒天数
  const warn = Number(product && product.expire_warn_days)
  const threshold = Number.isFinite(warn) && warn > 0 ? warn : 30
  if (left <= threshold) return 'soon'
  return null
}
