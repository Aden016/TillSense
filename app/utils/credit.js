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
