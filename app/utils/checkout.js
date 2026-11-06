/**
 * 结算纯函数：校验库存、生成 SQL 语句数组
 * 只做字符串/数字处理，不依赖 uni API，可 Node 测试
 * 购物车行契约见 docs/superpowers/plans/2026-11-06-batch-a-checkout-experience.md 文件结构总览
 */
import { toCents } from './money.js'

/** 购物车中库存不足的商品（称重商品不参与库存管理，spec 第 2 节决策） */
export function findShortage(cart) {
  return cart.filter(i => i.unitType !== 'weight' && i.qty > i.stock)
}

/** 单行金额（分）：件数行 = 单价分×件数；称重行 = 单价分×斤数 四舍五入 */
export function lineCents(item) {
  return item.unitType === 'weight'
    ? Math.round(toCents(item.price) * item.qty)
    : toCents(item.price) * item.qty
}

/** 单行成本（分），口径同 lineCents */
function lineCostCents(item) {
  return item.unitType === 'weight'
    ? Math.round(toCents(item.cost) * item.qty)
    : toCents(item.cost) * item.qty
}

/** SQL 字符串转义。契约：必须与 db.js 的 esc 保持一致，修改任一处须同步另一处 */
function esc(v) {
  if (typeof v === 'string') return `'${v.replace(/'/g, "''")}'`
  return v
}

/**
 * 生成结算 SQL 序列（调用方包进 transaction()）：
 * orders 1 条 + 每商品（order_items 1 条快照 → 扣库存 1 条，称重商品跳过）交替
 * order_id 用 (SELECT MAX(id) FROM orders)：单设备单事务内安全
 * @param {Array} cart 购物车行
 * @param {string} payType cash|wechat|alipay|credit
 * @param {number} now 时间戳
 * @param {{discountCents?: number}} [opts] 整单优惠合计（分），由 discount.js 计算后传入
 */
export function buildSettleSqls(cart, payType, now, { discountCents = 0 } = {}) {
  if (!cart.length) throw new Error('购物车为空，拒绝生成结算 SQL')
  if (discountCents < 0) throw new Error('整单优惠不能为负数')
  const totalCents = cart.reduce((s, i) => s + lineCents(i), 0) - discountCents
  if (totalCents <= 0) throw new Error('优惠后金额须大于 0')
  const costCents = cart.reduce((s, i) => s + lineCostCents(i), 0)
  const itemCount = cart.reduce((s, i) => s + i.qty, 0)
  // 分转元并固定两位小数字面量（如 7.00），SQLite REAL 合法，订单金额快照可读
  const total = (totalCents / 100).toFixed(2)
  const costTotal = (costCents / 100).toFixed(2)
  const discountTotal = (discountCents / 100).toFixed(2)

  const sqls = [
    `INSERT INTO orders (total, cost_total, pay_type, item_count, discount_total, created_at)
     VALUES (${total}, ${costTotal}, ${esc(payType)}, ${itemCount}, ${discountTotal}, ${now})`
  ]
  for (const i of cart) {
    const priceOrig = i.priceOrig != null ? i.priceOrig : i.price
    sqls.push(
      `INSERT INTO order_items (order_id, product_id, name, price, cost, qty, price_orig)
       VALUES ((SELECT MAX(id) FROM orders), ${i.id}, ${esc(i.name)}, ${i.price}, ${i.cost}, ${i.qty}, ${priceOrig})`
    )
    // 称重商品不扣库存（散装商品库存难精确管理，spec 第 2 节决策）
    if (i.unitType !== 'weight') {
      sqls.push(`UPDATE products SET stock = stock - ${i.qty}, updated_at = ${now} WHERE id = ${i.id}`)
    }
  }
  return sqls
}
