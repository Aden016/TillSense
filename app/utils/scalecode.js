/**
 * 电子秤「称重条码」解析（功能 8）
 * 常见秤签条码为 13 位、前缀 2（20~29，店内码段），内嵌克重：
 *   布局 A：2 + 6位商品码(PLU) + 5位重量(克) + 校验位  如 2001234015004 → PLU 001234，1500g = 3斤
 *   布局 B：2 + 5位商品码(PLU) + 6位重量(克) + 校验位  如 2000120015005 → PLU 00012，1500g = 3斤
 * 布局 A/B 有歧义（前缀 2 + PLU 末位 0 + 克重 ≤ 5 万时两者均合法），
 * 解析按 A → B 优先级返回候选，收银端逐个按 PLU 查商品，命中即用。
 * 仅支持克重码；金额内嵌码依赖具体秤型配置，待真机确认后再扩展。
 */

/** EAN-13 校验位验证（含 13 位数字格式检查） */
export function isValidEan13(code) {
  if (!/^\d{13}$/.test(code)) return false
  let sum = 0
  for (let i = 0; i < 12; i++) sum += Number(code[i]) * (i % 2 === 0 ? 1 : 3)
  return (10 - (sum % 10)) % 10 === Number(code[12])
}

/** 克 → 斤（保留 2 位小数：秤精度 5g 对应 0.01 斤步进） */
export function gramsToJin(grams) {
  return Math.round(grams / 5) / 100
}

/**
 * 解析称重条码，返回候选列表（可能为空）
 * @param {string} code 扫码/手输内容
 * @returns {{ plu: string, grams: number, jin: number }[]}
 *   克重合法区间 (0, 50000]（100 斤封顶，防止把普通 EAN-13 误读成重量）
 */
export function parseScaleCode(code) {
  const c = String(code || '').trim()
  if (!isValidEan13(c)) return []
  if (!/^[2]/.test(c)) return [] // 只处理店内码段前缀 2
  const cand = (plu, grams) => {
    if (!(grams > 0 && grams <= 50000)) return null
    return { plu, grams, jin: gramsToJin(grams) }
  }
  // 布局 A：PLU6 + 5 位克重 + 校验位（最常见默认布局，优先）
  const a = cand(c.slice(1, 7), Number(c.slice(7, 12)))
  // 布局 B：PLU5 + 6 位克重 + 校验位
  const b = cand(c.slice(1, 6), Number(c.slice(6, 12)))
  return [a, b].filter(Boolean)
}
