<template>
  <view class="page">
    <view class="masthead">
      <text class="masthead-title">经营建议</text>
      <text class="masthead-sub">{{ today }}</text>
    </view>

    <view class="section">
      <text class="sec-title">低库存补货</text>
      <!-- 每条低库存商品一张独立补货卡（核心范式：卡片式） -->
      <view v-for="(p, i) in lowStock" :key="p.id" class="card restock-card fade-up" :style="{ animationDelay: `${i * 30}ms` }">
        <view class="info">
          <text class="name">{{ p.name }}</text>
          <text class="sub num warn">库存 {{ p.stock }} · 阈值 {{ p.low_stock_threshold }}</text>
        </view>
        <view class="restock">
          <input class="qty num" type="number" v-model="restockQty[p.id]" placeholder="0" placeholder-class="ph" />
          <view class="btn-ink go" @click="restock(p)">补货</view>
        </view>
      </view>
      <text v-if="!lowStock.length" class="empty">暂无低库存商品</text>
    </view>

    <view class="section">
      <text class="sec-title">经营建议</text>
      <view v-if="tips.length" class="card tip-card">
        <view v-for="(t, i) in tips" :key="t" class="tip fade-up" :style="{ animationDelay: `${i * 30}ms` }">
          <text class="tip-dot">·</text>
          <text class="tip-text">{{ t }}</text>
        </view>
      </view>
      <text v-if="!tips.length" class="empty">一切正常，暂无建议</text>
    </view>
  </view>
</template>

<script>
import { select, transaction } from '@/utils/db.js'
import { lowStockProducts, topSellers, slowMovers, rangeSince, summarize, profitRanking, pickLossMakers, breakEvenSales, netOrderItems } from '@/utils/stats.js'
import { buildAdvice } from '@/utils/advice.js'
import { shelfStatus } from '@/utils/shelflife.js'
import { buildStockAdjustmentSqls } from '@/utils/stocktake.js'

export default {
  data() {
    return { lowStock: [], tips: [], restockQty: {}, today: '' }
  },
  onShow() {
    const d = new Date()
    this.today = `${d.getMonth() + 1}月${d.getDate()}日`
    this.load()
  },
  methods: {
    async load() {
      try {
        const products = await select('SELECT * FROM products WHERE is_active = 1')
        this.lowStock = lowStockProducts(products)
        const since = rangeSince('近7日')
        const items = await select(
          `SELECT order_id, product_id, qty FROM order_items
           WHERE order_id IN (SELECT id FROM orders WHERE created_at >= ${since} AND status = 'ok')`
        )
        // 批次 C（功能 22）：保本提醒 + 亏本畅销提醒
        const [fixedRows, todayOrders, refunds, detailItems] = await Promise.all([
          select(`SELECT value FROM settings WHERE key = 'fixed_cost'`),
          select(`SELECT total, cost_total, item_count FROM orders WHERE created_at >= ${rangeSince('今日')} AND status = 'ok'`),
          select(
            `SELECT r.order_id, r.order_item_id, r.product_id, r.qty, r.amount, r.cost, r.created_at
             FROM refunds r JOIN orders o ON o.id = r.order_id
             WHERE r.created_at >= ${since} AND o.status = 'ok'`
          ),
          select(
            `SELECT oi.order_id, oi.product_id, oi.name, oi.price, oi.cost, oi.qty
             FROM order_items oi JOIN orders o ON o.id = oi.order_id
             WHERE o.created_at >= ${since} AND o.status = 'ok'`
          )
        ])
        const fc = Number(fixedRows.length && fixedRows[0].value)
        const fixedCost = Number.isFinite(fc) && fc > 0 ? fc : 0
        const todayRefunds = refunds.filter(r => r.created_at >= rangeSince('今日'))
        const todaySummary = summarize(todayOrders, todayRefunds)
        const required = breakEvenSales(fixedCost, todaySummary.sales, todaySummary.profit)
        const netItems = netOrderItems(items, refunds)
        const netDetailItems = netOrderItems(detailItems, refunds)
        this.tips = buildAdvice({
          lowStock: this.lowStock,
          top: topSellers(netItems, 5),
          slow: slowMovers(netItems, products),
          breakEven: required != null ? { required, sales: todaySummary.sales } : null,
          lossMakers: pickLossMakers(profitRanking(netDetailItems)),
          // 临期/过期提醒（功能 13）：全量在售商品按到期日过滤
          expiring: (() => {
            const expired = products.filter(p => shelfStatus(p) === 'expired').length
            const soon = products.filter(p => shelfStatus(p) === 'soon').length
            return { expired, soon }
          })()
        })
      } catch (e) {
        console.error('建议页加载失败', e)
      }
    },
    async restock(p) {
      // 防连点：进行中直接忽略后续点击
      if (this._restocking) return
      // 取整：Math.floor 防止 1.5 件库存；非有限数（NaN/Infinity）归 0
      const raw = Number(this.restockQty[p.id])
      const n = Number.isFinite(raw) ? Math.floor(raw) : 0
      if (n <= 0) {
        uni.showToast({ title: '请输入补货数量', icon: 'none' })
        return
      }
      this._restocking = true
      try {
        const nextStock = (Number(p.stock) || 0) + n
        await transaction(buildStockAdjustmentSqls(
          p,
          p.stock,
          nextStock,
          Date.now(),
          { reason: '建议页快捷补货' }
        ))
        uni.showToast({ title: `已补货 ${n} 件`, icon: 'success' })
        // 成功后清零该商品输入框
        this.restockQty = { ...this.restockQty, [p.id]: '' }
        this.load()
      } catch (e) {
        console.error('补货失败', e)
        uni.showToast({ title: '补货失败', icon: 'none' })
      } finally {
        this._restocking = false
      }
    }
  }
}
</script>

<style lang="scss" scoped>
.section { margin-top: 40rpx; }
.sec-title { display: block; margin-bottom: 16rpx; font-size: 28rpx; font-weight: 600; color: $color-ink; }

/* 补货卡：左信息右操作，垂直居中 */
.restock-card { display: flex; justify-content: space-between; align-items: center; }
.info { display: flex; flex-direction: column; gap: 8rpx; }
.name { font-size: 30rpx; font-weight: 600; color: $color-ink; }
.sub { font-size: 24rpx; color: rgba(45, 45, 45, 0.6); }
/* 低库存警示：加粗 + 下划线强调，不引入红色（spec 4.0 配色规则） */
.warn { font-weight: 600; text-decoration: underline; color: $color-ink; }
.restock { display: flex; align-items: center; gap: 16rpx; }
.qty {
  width: 120rpx; height: 64rpx; background: $color-bone; border-radius: 8rpx;
  text-align: center; font-size: 28rpx; color: $color-ink;
}
.ph { color: rgba(45, 45, 45, 0.4); }
.go { width: 120rpx; height: 64rpx; line-height: 64rpx; text-align: center; font-size: 26rpx; }

/* 建议卡：卡内条目用极淡分隔线 */
.tip-card { padding: 8rpx 24rpx; }
.tip { display: flex; gap: 16rpx; padding: 24rpx 0; align-items: baseline; font-size: 28rpx; }
.tip + .tip { border-top: 1rpx solid rgba(45, 45, 45, 0.08); }
.tip-dot { color: $color-coal; font-weight: 700; }
.tip-text { color: $color-ink; line-height: 1.6; }
</style>
