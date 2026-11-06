/**
 * 采购入库 SQL 纯函数（功能 11）：进货记录 + 加库存 + 更新最新进价 + 操作日志。
 * 调用方把返回数组包进 transaction()；product 为 DB 行（含 id/name）
 * esc 契约：必须与 db.js 的 esc 保持一致，修改任一处须同步另一处
 */
import { buildOpLogSql } from './oplog.js'

export function buildPurchaseSqls(product, { qty, cost, supplier }, now) {
  if (!(qty > 0)) throw new Error('入库数量须大于 0')
  if (!(cost >= 0)) throw new Error('进价不能为负')
  const supplierText = String(supplier || '').trim()
  const supplierValue = supplierText ? `'${supplierText.replace(/'/g, "''")}'` : 'NULL'
  return [
    `INSERT INTO purchases (product_id, qty, cost, supplier, created_at)
     VALUES (${product.id}, ${qty}, ${cost}, ${supplierValue}, ${now})`,
    `UPDATE products SET stock = stock + ${qty}, cost = ${cost}, updated_at = ${now} WHERE id = ${product.id}`,
    buildOpLogSql('入库', product.name, `+${qty} @ ¥${cost}${supplierText ? `（${supplierText}）` : ''}`, now)
  ]
}
