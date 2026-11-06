/**
 * 结算纯函数：校验库存、生成 SQL 语句数组
 * 只做字符串/数字处理，不依赖 uni API，可 Node 测试
 */
import { toCents } from './money.js'

/** 购物车中库存不足的商品 */
export function findShortage(cart) {
  return cart.filter(i => i.qty > i.stock)
}

/** SQL 字符串转义。契约：必须与 db.js 的 esc 保持一致，修改任一处须同步另一处 */
function esc(v) {
  if (typeof v === 'string') return `'${v.replace(/'/g, "''")}'`
  return v
}

/**
 * 生成结算 SQL 序列（调用方包进 transaction()）：
 * orders 1 条 + 每商品（order_items 1 条快照 → 扣库存 1 条）交替
 * order_id 用 (SELECT MAX(id) FROM orders)：单设备单事务内安全
 */
export function buildSettleSqls(cart, payType, now) {
  if (!cart.length) throw new Error('购物车为空，拒绝生成结算 SQL')
  const totalCents = cart.reduce((s, i) => s + toCents(i.price) * i.qty, 0)
  const costCents = cart.reduce((s, i) => s + toCents(i.cost) * i.qty, 0)
  const itemCount = cart.reduce((s, i) => s + i.qty, 0)
  // 分转元并固定两位小数字面量（如 7.00），SQLite REAL 合法，订单金额快照可读
  const total = (totalCents / 100).toFixed(2)
  const costTotal = (costCents / 100).toFixed(2)

  const sqls = [
    `INSERT INTO orders (total, cost_total, pay_type, item_count, created_at)
     VALUES (${total}, ${costTotal}, ${esc(payType)}, ${itemCount}, ${now})`
  ]
  for (const i of cart) {
    sqls.push(
      `INSERT INTO order_items (order_id, product_id, name, price, cost, qty)
       VALUES ((SELECT MAX(id) FROM orders), ${i.id}, ${esc(i.name)}, ${i.price}, ${i.cost}, ${i.qty})`
    )
    sqls.push(`UPDATE products SET stock = stock - ${i.qty}, updated_at = ${now} WHERE id = ${i.id}`)
  }
  return sqls
}
