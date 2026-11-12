/**
 * 赊账本 SQL 纯函数（功能 29）。调用方把返回数组包进 transaction()
 * 口径：一次结算一行（整行 settled，部分还款小店场景可整单清）；防重复收款用 status='open' 条件更新
 * esc 契约：必须与 db.js 的 esc 保持一致，修改任一处须同步另一处
 */
import { buildOpLogSql } from './oplog.js'
import { toCents, fromCents } from './money.js'

function esc(v) {
  if (typeof v === 'string') return `'${v.replace(/'/g, "''")}'`
  return v == null ? 'NULL' : v
}

/**
 * 记一笔赊账（收银结算事务后调用，orderId 为关联订单号；历史手工登记数据 order_id 为 NULL）
 * @param {string} customer 客户名（必填）
 * @param {number} amount 欠款金额（>0）
 * @param {string} note 备注（可空）
 * @param {number|null} orderId 关联订单号（历史手工登记数据为 NULL）
 */
export function buildCreditCreateSqls(customer, amount, note, orderId, now) {
  const name = String(customer || '').trim()
  if (!name) throw new Error('请填写客户名')
  if (!(amount > 0)) throw new Error('金额须大于 0')
  const noteText = String(note || '')
  return [
    `INSERT INTO credit_ledger (customer, amount, note, order_id, status, created_at)
     VALUES (${esc(name)}, ${amount}, ${esc(noteText)}, ${orderId == null ? 'NULL' : orderId}, 'open', ${now})`,
    buildOpLogSql('赊账', name, `欠款 ¥${amount}${noteText ? `（${noteText}）` : ''}`, now)
  ]
}

/** 收款：status 条件置 settled（仅 open 可收，防重复），settled_at 记录时间 */
export function buildCreditSettleSqls(id, amount, now) {
  if (!(amount > 0)) throw new Error('金额须大于 0')
  return [
    `UPDATE credit_ledger SET status = 'settled', settled_at = ${now} WHERE id = ${id} AND status = 'open'`,
    buildOpLogSql('收款', '', `赊账 #${id} 收款 ¥${amount}`, now)
  ]
}

/**
 * 按客户分组赊账记录（赊账本页"欠款总览"合并展示）
 * 入参为页面单条 SQL 取出的记录行；O(n) 单遍分组，按未还总额降序
 * @param {Array<{customer:string, amount:number, status:string}>} rows
 * @returns {Array<{customer:string, openRows:Array, settledRows:Array, openTimes:number, openTotal:number}>}
 */
export function groupCreditByCustomer(rows) {
  const map = new Map()
  for (const r of rows || []) {
    let g = map.get(r.customer)
    if (!g) {
      g = { customer: r.customer, openRows: [], settledRows: [], openTimes: 0, openTotalCents: 0 }
      map.set(r.customer, g)
    }
    if (r.status === 'open') {
      g.openRows.push(r)
      g.openTimes++
      g.openTotalCents += toCents(r.amount)
    } else {
      g.settledRows.push(r)
    }
  }
  return [...map.values()]
    .map(({ openTotalCents, ...rest }) => ({ ...rest, openTotal: fromCents(openTotalCents) }))
    .sort((a, b) => toCents(b.openTotal) - toCents(a.openTotal))
}

/**
 * 赊账单退款联动冲减（现金口径防虚增）：冲减该订单 open 欠款，减到 0 自动结清（settled_at=now）
 * 无 open 行（欠款已结清或无赊账记录）时 UPDATE 空匹配、日志不落，调用方可安全追加
 * 注意：oplog/条件判断须在 UPDATE 之前执行（同事务语句顺序执行，UPDATE 会改变 status）
 * @param {number} orderId 关联订单号
 * @param {number} refundAmount 退款金额（>0）
 * @param {number} now 时间戳
 */
export function buildCreditReduceSqls(orderId, refundAmount, now) {
  if (!(refundAmount > 0)) return []
  return [
    `INSERT INTO op_logs (action, target, detail, created_at)
     SELECT ${esc('赊账冲减')}, ${esc(`订单#${orderId}`)}, ${esc(`退款冲减欠款 ¥${refundAmount}`)}, ${now}
     WHERE EXISTS (SELECT 1 FROM credit_ledger WHERE order_id = ${orderId} AND status = 'open')`,
    `UPDATE credit_ledger
       SET amount = MAX(0, ROUND((amount - ${refundAmount}) * 100) / 100),
           status = CASE WHEN amount - ${refundAmount} <= 0 THEN 'settled' ELSE 'open' END,
           settled_at = CASE WHEN amount - ${refundAmount} <= 0 THEN ${now} ELSE settled_at END
     WHERE order_id = ${orderId} AND status = 'open'`
  ]
}

/**
 * 赊账单整单退/作废联动（整单路径不写 refunds 表，需在此补齐现金口径记录）：
 * - 若欠款已结清（钱已实际收取）且无 open 行：补写 refunds 行，统计据此按现金流出扣减营业额
 * - 若存在 open 欠款：仅冲减欠款（不写 refunds，统计已排除 credit 订单的 refunds 行，不会重复扣减）
 * 语句顺序必须是「先条件 INSERT、后冲减 UPDATE」，保证条件基于语句执行前的状态判断
 * @param {object} order 订单行 {id, pay_type}
 * @param {number} refundAmount 退款金额（>0）
 * @param {number} refundCost 退款对应成本（毛利冲减，可为 0）
 * @param {number} now 时间戳
 */
export function buildCreditRefundSqls(order, refundAmount, refundCost, now) {
  if ((order.pay_type || '') !== 'credit') return []
  if (!(refundAmount > 0)) return []
  const cost = refundCost == null || !(refundCost > 0) ? 0 : refundCost
  const insertRefund = `INSERT INTO refunds (order_id, product_id, name, qty, amount, cost, created_at)
     SELECT ${order.id}, NULL, ${esc('赊账整单退款')}, 0, ${refundAmount}, ${cost}, ${now}
     WHERE EXISTS (SELECT 1 FROM credit_ledger WHERE order_id = ${order.id} AND status = 'settled')
       AND NOT EXISTS (SELECT 1 FROM credit_ledger WHERE order_id = ${order.id} AND status = 'open')`
  return [insertRefund, ...buildCreditReduceSqls(order.id, refundAmount, now)]
}
