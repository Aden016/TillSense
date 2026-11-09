/**
 * 盘点与库存调整 SQL 纯函数。
 * 每次库存变化都写 op_logs，盘点页和商品编辑页共用同一审计口径。
 */
import { buildOpLogSql } from './oplog.js'

function esc(v) {
  if (typeof v === 'string') return `'${v.replace(/'/g, "''")}'`
  return v
}

function roundQty(v) {
  return Math.round((Number(v) || 0) * 1000) / 1000
}

function validStock(v) {
  return Number.isFinite(v) && v >= 0
}

/**
 * 批量盘点：actualById 中未填写或非法的行跳过，只对差异行更新并写日志。
 * @param {object[]} products 数据库商品行（id/name/stock）
 * @param {Record<string, string|number>} actualById 商品 id → 实盘数量
 * @param {number} now 时间戳
 * @param {string} [note] 盘点备注
 */
export function buildStocktakeSqls(products, actualById, now, note = '') {
  const sqls = []
  let changed = 0
  let unchanged = 0
  let skipped = 0
  const reason = String(note || '').trim()

  for (const p of products || []) {
    const raw = actualById && actualById[p.id]
    if (raw == null || String(raw).trim() === '') continue
    const actual = Number(raw)
    if (!validStock(actual)) {
      skipped++
      continue
    }
    const before = roundQty(p.stock)
    const after = roundQty(actual)
    if (Math.abs(after - before) < 0.0005) {
      unchanged++
      continue
    }
    sqls.push(`UPDATE products SET stock = ${after}, updated_at = ${now} WHERE id = ${p.id}`)
    const delta = roundQty(after - before)
    const sign = delta > 0 ? '+' : ''
    sqls.push(buildOpLogSql(
      '盘点',
      p.name,
      `系统库存 ${before} → 实盘 ${after}（差异 ${sign}${delta}）${reason ? `；${reason}` : ''}`,
      now
    ))
    changed++
  }
  return { sqls, changed, unchanged, skipped }
}

/** 单商品库存调整：返回 UPDATE + 库存调整日志；数量未变时返回空数组。 */
export function buildStockAdjustmentSqls(product, beforeStock, afterStock, now, {
  action = '库存调整',
  reason = ''
} = {}) {
  const before = roundQty(beforeStock)
  const after = roundQty(afterStock)
  if (!validStock(after)) throw new Error('库存数量须为非负数字')
  if (Math.abs(after - before) < 0.0005) return []
  const delta = roundQty(after - before)
  const sign = delta > 0 ? '+' : ''
  return [
    `UPDATE products SET stock = ${after}, updated_at = ${now} WHERE id = ${product.id}`,
    buildOpLogSql(
      action,
      product.name,
      `系统库存 ${before} → ${after}（差异 ${sign}${delta}）${reason ? `；${reason}` : ''}`,
      now
    )
  ]
}
