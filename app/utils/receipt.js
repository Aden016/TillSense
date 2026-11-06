/**
 * 小票纯数据构建：canvas 只负责画（Task 6），数据组装可 Node 测试
 */
import { lineCents } from './checkout.js'

export const PAY_TYPE_NAMES = { cash: '现金', wechat: '微信', alipay: '支付宝', credit: '赊账' }

const money = cents => `¥${(cents / 100).toFixed(2)}`

/** 时间戳 → 'YYYY-MM-DD HH:mm'（本地时区） */
export function formatTs(ts) {
  const d = new Date(Number(ts))
  const p = n => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`
}

/** 称重行"×1.5 斤"，件数行"×2" */
function qtyLabel(item) {
  return item.unitType === 'weight' ? `×${item.qty} 斤` : `×${item.qty}`
}

/**
 * @param {object} order 订单行 {id, total, discount_total, pay_type, created_at}
 * @param {Array} items 结算快照（购物车行契约：{name, price, qty, unitType, priceOrig}）
 */
export function buildReceiptData(order, items) {
  const data = {
    title: 'TillSense 收银小票',
    orderNo: `单号 ${order.id}`,
    time: formatTs(order.created_at),
    lines: items.map(i => ({
      name: i.name,
      qty: qtyLabel(i),
      amount: money(lineCents(i)),
      changed: i.priceOrig != null && Number(i.priceOrig) !== Number(i.price)
    })),
    total: money(Math.round(Number(order.total) * 100)),
    pay: PAY_TYPE_NAMES[order.pay_type] || order.pay_type
  }
  if (Number(order.discount_total) > 0) {
    data.discount = `已优惠 ${money(Math.round(Number(order.discount_total) * 100))}`
  }
  return data
}
