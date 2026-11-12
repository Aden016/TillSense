/**
 * 退货/作废 SQL 纯函数（功能 7）。调用方把返回数组包进 transaction()
 * 冲减口径：
 *  - 整单退/作废：置 orders.status（统计 SQL 只取 status='ok'），不写 refunds 表
 *  - 单商品退：写 refunds 行（summarize 扣减销售额与毛利）；全部退完后订单置 refunded
 * 称重商品：只冲金额/状态，不回库存（散称库存不精确管理，与结算口径一致）
 * 明细行须来自 `SELECT oi.*, p.unit_type FROM order_items oi LEFT JOIN products p ...`（带 unit_type）
 * esc 契约：必须与 db.js 的 esc 保持一致，修改任一处须同步另一处
 */
import { buildOpLogSql } from './oplog.js'

function esc(v) {
  if (typeof v === 'string') return `'${v.replace(/'/g, "''")}'`
  return v
}

/** 状态置位（仅 ok 可退/废，防重复操作）+ 固定商品回库存 + 操作日志 */
function statusAndRestockSqls(order, items, status, action, now) {
  const sqls = [
    `UPDATE orders SET status = ${esc(status)} WHERE id = ${order.id} AND status = 'ok'`
  ]
  for (const it of items) {
    const qty = remainingQty(it)
    if (it.unit_type !== 'weight' && qty > 0) {
      sqls.push(`UPDATE products SET stock = stock + ${qty}, updated_at = ${now} WHERE id = ${it.product_id}`)
    }
  }
  const amount = order.net_total != null ? order.net_total : order.total
  sqls.push(buildOpLogSql(action, `订单#${order.id}`, `金额 ¥${amount}`, now))
  return sqls
}

/** 订单行尚未退的数量：整单退/作废只回这部分库存，避免部分退后重复回库 */
function remainingQty(item) {
  return Math.max(0, (Number(item.qty) || 0) - (Number(item.refunded_qty) || 0))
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
 * 单商品退货：refunds 行 + 回库存 + 全部退完时更新订单状态 + 日志
 * @param {object} order {id}
 * @param {object} item order_items 行（含 unit_type/price/cost/qty/refunded_qty）
 * @param {number} qty 退货数量（可小数，称重按斤）
 */
export function buildItemRefundSqls(order, item, qty, now) {
  if (!(qty > 0)) throw new Error('退货数量须大于 0')
  const remaining = remainingQty(item)
  if (qty > remaining + 1e-9) throw new Error('退货数量不能超过剩余可退数量')
  const amount = Math.round(item.price * qty * 100) / 100
  const cost = Math.round(item.cost * qty * 100) / 100
  const sqls = [
    `INSERT INTO refunds (order_id, product_id, name, qty, amount, cost, created_at)
     VALUES (${order.id}, ${item.product_id}, ${esc(item.name)}, ${qty}, ${amount}, ${cost}, ${now})`
  ]
  if (item.unit_type !== 'weight') {
    sqls.push(`UPDATE products SET stock = stock + ${qty}, updated_at = ${now} WHERE id = ${item.product_id}`)
  }
  // 所有明细的累计退款数量达到购买数量后，订单状态切为 refunded，报表不再重复计入
  sqls.push(`UPDATE orders SET status = 'refunded'
    WHERE id = ${order.id} AND status = 'ok'
      AND NOT EXISTS (
        SELECT 1 FROM order_items oi
        WHERE oi.order_id = ${order.id}
          AND oi.qty > IFNULL((
            SELECT SUM(r.qty) FROM refunds r
            WHERE r.order_id = oi.order_id AND r.product_id = oi.product_id
          ), 0)
      )`)
  const unit = item.unit_type === 'weight' ? '斤' : (item.unit || '件')
  sqls.push(buildOpLogSql('退货', item.name, `订单#${order.id} 退 ${qty} ${unit} ¥${amount}`, now))
  return sqls
}
