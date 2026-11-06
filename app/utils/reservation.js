/**
 * 预约订货 SQL 纯函数（功能 31）。调用方把返回数组包进 transaction()
 * 口径：顾客要的商品没货时登记，到货后置 done；不关联库存/订单
 * esc 契约：必须与 db.js 的 esc 保持一致，修改任一处须同步另一处
 */
import { buildOpLogSql } from './oplog.js'

function esc(v) {
  if (typeof v === 'string') return `'${v.replace(/'/g, "''")}'`
  return v == null ? 'NULL' : v
}

/**
 * 登记预约
 * @param {{customer?: string, phone?: string, productName: string, qty?: number, note?: string}} r
 */
export function buildReservationCreateSqls(r, now) {
  const name = String(r.productName || '').trim()
  if (!name) throw new Error('请填写商品名称')
  const customer = String(r.customer || '').trim() || null
  const phone = String(r.phone || '').trim() || null
  const note = String(r.note || '')
  const qty = Number(r.qty) > 0 ? Number(r.qty) : 1
  return [
    `INSERT INTO reservations (customer, phone, product_name, qty, note, status, created_at)
     VALUES (${esc(customer)}, ${esc(phone)}, ${esc(name)}, ${qty}, ${esc(note)}, 'open', ${now})`,
    buildOpLogSql('预约', name, customer ? `${customer} 预约 ${qty} 件${note ? `（${note}）` : ''}` : `预约 ${qty} 件`, now)
  ]
}

/** 到货：仅 open 可置 done（防重复） */
export function buildReservationDoneSqls(id, now) {
  return [
    `UPDATE reservations SET status = 'done', done_at = ${now} WHERE id = ${id} AND status = 'open'`
  ]
}
