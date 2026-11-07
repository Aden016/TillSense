/**
 * 退货/作废 SQL 纯函数（功能 7）。调用方把返回数组包进 transaction()
 * 冲减口径：
 *  - 整单退/作废：置 orders.status（统计 SQL 只取 status='ok'），不写 refunds 表
 *  - 单商品退：写 refunds 行（summarize 扣减销售额与毛利）
 * 称重商品：只冲金额/状态，不回库存（散称库存不精确管理，与结算口径一致）
 * 明细行须来自 `SELECT oi.*, p.unit_type FROM order_items oi LEFT JOIN products p ...`（带 unit_type）
 * esc 契约：必须与 db.js 的 esc 保持一致，修改任一处须同步另一处
 */
import { buildOpLogSql } from './oplog.js'

function esc(v) {
  if (typeof v === 'string') return `'${v.replace(/'/g, "''")}'`
  return v
}

const QTY_EPSILON = 1e-9

function roundQty(v) {
  return Math.round((Number(v) || 0) * 1000) / 1000
}

/** 当前明细剩余可退数量：原始数量 - 已退数量 */
export function refundableQty(item, refundedQty = item && item.refunded_qty) {
  const original = roundQty(item && item.qty)
  const refunded = Math.min(original, Math.max(0, roundQty(refundedQty)))
  return Math.max(0, roundQty(original - refunded))
}

/** 状态置位（仅 ok 可退/废，防重复操作）+ 固定商品回库存 + 操作日志 */
function statusAndRestockSqls(order, items, status, action, now) {
  const sqls = [
    `UPDATE orders SET status = ${esc(status)} WHERE id = ${order.id} AND status = 'ok'`
  ]
  let alreadyRefunded = 0
  for (const it of items) {
    const remaining = refundableQty(it)
    alreadyRefunded = roundQty(alreadyRefunded + Math.max(0, Number(it.qty) - remaining))
    if (it.unit_type !== 'weight' && remaining > QTY_EPSILON) {
      sqls.push(`UPDATE products SET stock = stock + ${remaining}, updated_at = ${now} WHERE id = ${it.product_id}`)
    }
  }
  const refundNote = alreadyRefunded > 0 ? `；历史已退 ${alreadyRefunded}` : ''
  sqls.push(buildOpLogSql(action, `订单#${order.id}`, `金额 ¥${order.total}${refundNote}`, now))
  return sqls
}

/** 整单作废：status → void */
export function buildVoidSqls(order, items, now) {
  return statusAndRestockSqls(order, items, 'void', '作废', now)
}

/** 整单退货：status → refunded */
export function buildRefundOrderSqls(order, items, now) {
  return statusAndRestockSqls(order, items, 'refunded', '退货', now)
}

/**
 * 单商品退货：refunds 行 + 回库存 + 日志
 * @param {object} order {id}
 * @param {object} item order_items 行（含 id/unit_type/price/cost/qty）
 * @param {number} qty 退货数量（可小数，称重按斤）
 * @param {object} [options]
 * @param {number} [options.refundedQty] 该明细历史上已退数量
 * @param {boolean} [options.markOrderRefunded] 本次退完后是否整单标记为 refunded
 */
export function buildItemRefundSqls(order, item, qty, now, {
  refundedQty = 0,
  markOrderRefunded = false
} = {}) {
  const requested = roundQty(qty)
  if (!(requested > 0)) throw new Error('退货数量须大于 0')
  const remaining = refundableQty(item, refundedQty)
  if (requested > remaining + QTY_EPSILON) {
    throw new Error(`退货数量超过可退数量（剩余 ${remaining}）`)
  }
  const amount = Math.round(item.price * requested * 100) / 100
  const cost = Math.round(item.cost * requested * 100) / 100
  const orderItemId = item.id == null ? 'NULL' : item.id
  const sqls = [
    `INSERT INTO refunds (order_id, order_item_id, product_id, name, qty, amount, cost, created_at)
     VALUES (${order.id}, ${orderItemId}, ${item.product_id}, ${esc(item.name)}, ${requested}, ${amount}, ${cost}, ${now})`
  ]
  if (item.unit_type !== 'weight') {
    sqls.push(`UPDATE products SET stock = stock + ${requested}, updated_at = ${now} WHERE id = ${item.product_id}`)
  }
  sqls.push(buildOpLogSql(
    '退货',
    item.name,
    `订单#${order.id} 本次退 ${requested} ¥${amount}；历史已退 ${refundedQty}，剩余 ${roundQty(remaining - requested)}`,
    now
  ))
  if (markOrderRefunded) {
    sqls.push(`UPDATE orders SET status = 'refunded' WHERE id = ${order.id} AND status = 'ok'`)
  }
  return sqls
}
