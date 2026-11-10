/**
 * 演示数据灌入（首次启动且库为空时自动执行）
 * 覆盖面：商品（含称重/低库存/临期）/ 近7日订单与明细（含作废/优惠/赊账）/
 * 赊账本 / 预约订货 / 采购入库 / 挂单 / 日目标与固定开支配置
 * 分层保证可测：
 *   makeSeedData(now)   纯函数：生成结构化模拟数据（确定性无随机，金额分位整算）
 *   buildSeedSqls(data) 纯函数：转 SQL 数组，调用方包进 transaction()
 *   seedDemoData()      App 端入口：products 表为空才灌入，返回是否已灌入
 */
import { esc, select, transaction } from './db.js'
import { toCents, fromCents } from './money.js'

const DAY = 24 * 60 * 60 * 1000
const HOUR = 60 * 60 * 1000
const MINUTE = 60 * 1000

/** 金额字面量：分转两位小数字符串（如 7.00），与 checkout.js 的快照口径一致 */
function money(v) {
  return (toCents(v) / 100).toFixed(2)
}

/** 可空字段转义：null/undefined 必须落成 NULL 字面量，否则会拼成裸标识符（如列名 undefined） */
function nul(v) {
  return v == null ? 'NULL' : esc(v)
}

/** daysBack 天前本地自然日的 hour:minute 时间戳 */
function dayAt(now, daysBack, hour, minute) {
  const d = new Date(now)
  d.setHours(0, 0, 0, 0)
  return d.getTime() - daysBack * DAY + hour * HOUR + minute * MINUTE
}

/** 相对 expireInDays 天后的 YYYY-MM-DD 日期串（临期/到期提醒用） */
function dateAfter(now, expireInDays) {
  const d = new Date(now + expireInDays * DAY)
  const p = n => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

/**
 * 商品清单：unitType fixed|weight；weight 商品按斤售卖，plu 关联电子秤码
 * 库存/低库存/到期日刻意制造少量异常，便于低库存与临期提醒页面有内容可看
 */
function makeProducts(now) {
  return [
    { barcode: '6901234500017', name: '农夫山泉 550ml', price: 2.00, cost: 1.20, stock: 48, low: 10, unitType: 'fixed', unit: '瓶', spec: '550ml', category: '饮料', shelf: 'A-01', supplier: '清源饮品', quick: true },
    { barcode: '6901234500024', name: '可口可乐 330ml', price: 3.00, cost: 2.10, stock: 36, low: 10, unitType: 'fixed', unit: '罐', spec: '330ml', category: '饮料', shelf: 'A-01', supplier: '清源饮品', quick: true },
    { barcode: '6901234500031', name: '冰红茶 500ml', price: 3.50, cost: 2.40, stock: 24, low: 10, unitType: 'fixed', unit: '瓶', spec: '500ml', category: '饮料', shelf: 'A-02', supplier: '清源饮品', quick: true },
    { barcode: '6901234500048', name: '王老吉 310ml', price: 4.50, cost: 3.20, stock: 6, low: 10, unitType: 'fixed', unit: '罐', spec: '310ml', category: '饮料', shelf: 'A-02', supplier: '清源饮品', quick: false },
    { barcode: '6901234500055', name: '乐事薯片 原味', price: 6.50, cost: 4.50, stock: 20, low: 8, unitType: 'fixed', unit: '袋', spec: '70g', category: '零食', shelf: 'B-01', supplier: '汇丰食品', quick: true, expireInDays: 10 },
    { barcode: '6901234500062', name: '奥利奥夹心饼干', price: 8.90, cost: 6.30, stock: 16, low: 6, unitType: 'fixed', unit: '盒', spec: '97g', category: '零食', shelf: 'B-01', supplier: '汇丰食品', quick: true, expireInDays: 120 },
    { barcode: '6901234500079', name: '卫龙辣条', price: 3.50, cost: 2.20, stock: 30, low: 10, unitType: 'fixed', unit: '袋', spec: '65g', category: '零食', shelf: 'B-02', supplier: '汇丰食品', quick: false, expireInDays: 45 },
    { barcode: '6901234500086', name: '洽洽瓜子', price: 9.90, cost: 7.00, stock: 14, low: 6, unitType: 'fixed', unit: '袋', spec: '160g', category: '零食', shelf: 'B-02', supplier: '汇丰食品', quick: false, expireInDays: 200 },
    { barcode: '6901234500093', name: '蓝月亮洗衣液', price: 29.90, cost: 21.00, stock: 8, low: 3, unitType: 'fixed', unit: '瓶', spec: '1kg', category: '日用', shelf: 'C-01', supplier: '洁美百货', quick: false, expireInDays: 900 },
    { barcode: '6901234500109', name: '心相印抽纸', price: 12.50, cost: 8.80, stock: 3, low: 4, unitType: 'fixed', unit: '提', spec: '3包/提', category: '日用', shelf: 'C-01', supplier: '洁美百货', quick: false },
    { barcode: '2001', name: '散装瓜子', price: 12.80, cost: 9.00, stock: 0, low: 0, unitType: 'weight', plu: '1001', unit: '斤', category: '散称', shelf: 'D-01', supplier: '汇丰食品', quick: true },
    { barcode: '2002', name: '香蕉', price: 5.80, cost: 4.20, stock: 0, low: 0, unitType: 'weight', plu: '1002', unit: '斤', category: '散称', shelf: 'D-01', supplier: '汇丰食品', quick: false, expireInDays: 3 }
  ]
}

/**
 * 近 7 日订单：每天 3~5 单（含今天），确定性伪随机分布商品/数量/时段
 * 刻意包含：1 单作废（d=4,k=0）、1 单整单优惠（d=1,k=0）、1 单赊账（d=3,k=1）
 */
function genOrders(now) {
  const products = makeProducts(now)
  const orders = []
  let seq = 0
  for (let d = 6; d >= 0; d--) {
    const count = 3 + (d % 3)
    for (let k = 0; k < count; k++) {
      seq++
      const items = []
      const nItems = 1 + (seq % 3)
      for (let j = 0; j < nItems; j++) {
        const p = products[(seq * 7 + j * 3) % products.length]
        const qty = p.unitType === 'weight'
          ? Math.round((0.5 + ((seq + j) % 5) * 0.5) * 100) / 100
          : 1 + ((seq + j) % 3)
        items.push({ barcode: p.barcode, name: p.name, price: p.price, cost: p.cost, qty })
      }
      const discount = (d === 1 && k === 0) ? 2 : 0
      const totalCents = items.reduce((s, it) => s + Math.round(toCents(it.price) * it.qty), 0) - toCents(discount)
      const costCents = items.reduce((s, it) => s + Math.round(toCents(it.cost) * it.qty), 0)
      orders.push({
        createdAt: dayAt(now, d, 9 + ((seq * 2) % 11), (seq * 17) % 60),
        payType: (d === 3 && k === 1) ? 'credit' : ['cash', 'wechat', 'wechat', 'alipay'][seq % 4],
        status: (d === 4 && k === 0) ? 'void' : 'ok',
        discount,
        total: fromCents(totalCents),
        costTotal: fromCents(costCents),
        itemCount: items.reduce((s, it) => s + it.qty, 0),
        items
      })
    }
  }
  return orders
}

/**
 * 全量模拟数据。字段契约与真实写入路径一致：
 * 订单行同 checkout.js 购物车行；赊账行同 credit.js（一次结算一行）；
 * 挂单 cart 同收银页购物车行（可正常取单结算）
 */
export function makeSeedData(now) {
  const products = makeProducts(now).map(p => ({
    ...p,
    expireDate: p.expireInDays != null ? dateAfter(now, p.expireInDays) : null
  }))
  const orders = genOrders(now)
  // 赊账：每笔赊账订单一条 open 记录（金额=订单总额），外加 1 条已结清的手工登记
  const creditCustomers = ['张阿姨', '李叔', '王姐']
  const credits = orders
    .filter(o => o.payType === 'credit' && o.status === 'ok')
    .map((o, i) => ({
      customer: creditCustomers[i % creditCustomers.length],
      amount: o.total, note: '先记账，下次一起结',
      orderCreatedAt: o.createdAt, status: 'open',
      createdAt: o.createdAt, settledAt: null
    }))
  credits.push({
    customer: '赵姐', amount: 36.00, note: '手工登记',
    orderCreatedAt: null, status: 'settled',
    createdAt: dayAt(now, 2, 15, 30), settledAt: dayAt(now, 1, 10, 20)
  })
  // 预约订货：2 条待备货 + 1 条已完成
  const reservations = [
    { customer: '王姐', phone: '13800001234', productName: '王老吉 310ml', qty: 2, note: '周五来取', status: 'open', createdAt: dayAt(now, 0, 8, 30), doneAt: null },
    { customer: '刘哥', phone: '13900005678', productName: '心相印抽纸', qty: 1, note: '', status: 'open', createdAt: dayAt(now, 1, 10, 15), doneAt: null },
    { customer: '张阿姨', phone: '13700004321', productName: '乐事薯片 原味', qty: 3, note: '已通知取货', status: 'done', createdAt: dayAt(now, 2, 16, 40), doneAt: dayAt(now, 1, 9, 5) }
  ]
  // 采购入库：近几日的补货流水（供应商与商品档案一致）
  const purchases = [
    { barcode: '6901234500017', qty: 24, cost: 1.20, supplier: '清源饮品', createdAt: dayAt(now, 3, 8, 10) },
    { barcode: '6901234500055', qty: 20, cost: 4.50, supplier: '汇丰食品', createdAt: dayAt(now, 3, 8, 25) },
    { barcode: '6901234500093', qty: 6, cost: 21.00, supplier: '洁美百货', createdAt: dayAt(now, 5, 9, 40) }
  ]
  // 挂单：1 单（空库首灌时商品 id 从 1 起按插入顺序递增，cart 里 id 可正确取单结算）
  const holdPicks = ['可口可乐 330ml', '乐事薯片 原味']
  const holdCart = holdPicks.map((name, i) => {
    const p = products.find(x => x.name === name)
    return {
      id: products.indexOf(p) + 1, barcode: p.barcode, name: p.name,
      price: p.price, cost: p.cost, stock: p.stock, unitType: p.unitType,
      priceOrig: p.price, spec: p.spec, unit: p.unit, image: null,
      qty: i === 0 ? 2 : 1
    }
  })
  const hold = {
    cart: holdCart,
    total: fromCents(holdCart.reduce((s, i) => s + toCents(i.price) * i.qty, 0)),
    createdAt: dayAt(now, 0, 8, 5)
  }
  // 经营配置：日目标 / 每日固定开支（analytics 页进度与保本营业额用）
  const settings = [
    { key: 'daily_target', value: '800' },
    { key: 'fixed_cost', value: '120' }
  ]
  return { now, products, orders, credits, reservations, purchases, hold, settings }
}

/** 结构化数据 → SQL 数组。商品外键一律用 barcode/created_at 子查询定位，保证事务内自洽 */
export function buildSeedSqls(data) {
  const { now, products, orders, credits, reservations, purchases, hold, settings } = data
  const sqls = []
  for (const p of products) {
    sqls.push(`INSERT INTO products (barcode, name, price, cost, stock, low_stock_threshold, unit_type, plu, spec, unit, image, expire_warn_days, is_quick, supplier, category, shelf_no, expire_date, created_at, updated_at)
      VALUES (${esc(p.barcode)}, ${esc(p.name)}, ${money(p.price)}, ${money(p.cost)}, ${p.stock}, ${p.low}, ${esc(p.unitType)}, ${nul(p.plu)}, ${nul(p.spec)}, ${esc(p.unit)}, NULL, 30, ${p.quick ? 1 : 0}, ${nul(p.supplier)}, ${nul(p.category)}, ${nul(p.shelf)}, ${nul(p.expireDate)}, ${now}, ${now})`)
  }
  for (const o of orders) {
    sqls.push(`INSERT INTO orders (total, cost_total, pay_type, item_count, discount_total, status, created_at)
      VALUES (${money(o.total)}, ${money(o.costTotal)}, ${esc(o.payType)}, ${o.itemCount}, ${money(o.discount)}, ${esc(o.status)}, ${o.createdAt})`)
    for (const it of o.items) {
      sqls.push(`INSERT INTO order_items (order_id, product_id, name, price, cost, qty, price_orig)
        VALUES ((SELECT MAX(id) FROM orders), (SELECT id FROM products WHERE barcode = ${esc(it.barcode)}), ${esc(it.name)}, ${money(it.price)}, ${money(it.cost)}, ${it.qty}, ${money(it.price)})`)
    }
  }
  for (const c of credits) {
    sqls.push(`INSERT INTO credit_ledger (customer, amount, note, order_id, status, created_at, settled_at)
      VALUES (${esc(c.customer)}, ${money(c.amount)}, ${esc(c.note)}, ${c.orderCreatedAt != null ? `(SELECT id FROM orders WHERE created_at = ${c.orderCreatedAt})` : 'NULL'}, ${esc(c.status)}, ${c.createdAt}, ${c.settledAt != null ? c.settledAt : 'NULL'})`)
  }
  for (const r of reservations) {
    sqls.push(`INSERT INTO reservations (customer, phone, product_name, qty, note, status, created_at, done_at)
      VALUES (${esc(r.customer)}, ${esc(r.phone)}, ${esc(r.productName)}, ${r.qty}, ${esc(r.note)}, ${esc(r.status)}, ${r.createdAt}, ${r.doneAt != null ? r.doneAt : 'NULL'})`)
  }
  for (const pu of purchases) {
    sqls.push(`INSERT INTO purchases (product_id, qty, cost, supplier, created_at)
      VALUES ((SELECT id FROM products WHERE barcode = ${esc(pu.barcode)}), ${pu.qty}, ${money(pu.cost)}, ${esc(pu.supplier)}, ${pu.createdAt})`)
  }
  sqls.push(`INSERT INTO holds (cart, total, created_at)
    VALUES (${esc(JSON.stringify(hold.cart))}, ${money(hold.total)}, ${hold.createdAt})`)
  for (const s of settings) {
    sqls.push(`INSERT OR REPLACE INTO settings (key, value) VALUES (${esc(s.key)}, ${esc(s.value)})`)
  }
  return sqls
}

/**
 * App 端灌入入口：products 表为空（首次启动/未建档）才灌入
 * @returns {boolean} 是否执行了灌入
 */
export async function seedDemoData() {
  const rows = await select('SELECT COUNT(*) AS c FROM products')
  if (rows.length && rows[0].c > 0) return false
  await transaction(buildSeedSqls(makeSeedData(Date.now())))
  return true
}
