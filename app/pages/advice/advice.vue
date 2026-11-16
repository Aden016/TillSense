<template>
  <view class="page advice-page">
    <view class="head">
      <view class="page-title">经营建议</view>
    </view>

    <view class="ui-sect advice-sect">
      <text class="ui-sect-title">低库存补货</text>
      <text class="ui-sect-meta">{{ lowStock.length }} 个</text>
    </view>
    <!-- 每条低库存商品一张独立补货卡（核心范式：卡片式） -->
    <view v-for="(p, i) in lowStock" :key="p.id" class="ui-card restock-card fade-up" :style="{ animationDelay: `${i * 30}ms` }">
      <view class="ui-grow info">
        <text class="name ui-truncate">{{ p.name }}</text>
        <text class="sub ui-num">库存 {{ p.stock }} · 阈值 {{ p.low_stock_threshold != null ? p.low_stock_threshold : 5 }}</text>
      </view>
      <view class="restock">
        <input class="qty ui-num" type="number" v-model="restockQty[p.id]" placeholder="0" placeholder-class="ui-ph" />
        <view class="ui-btn ui-btn--sm go" @click="restock(p)">补货</view>
      </view>
    </view>
    <view v-if="!lowStock.length" class="empty">暂无低库存商品</view>

    <view class="ui-sect advice-sect">
      <text class="ui-sect-title">经营建议</text>
      <text class="ui-sect-meta">{{ tips.length }} 条</text>
    </view>
    <view v-if="tips.length" class="ui-card tip-card">
      <view v-for="(t, i) in tips" :key="t" class="tip fade-up" :style="{ animationDelay: `${i * 30}ms` }">
        <view class="tip-icon"><uni-icons type="flag" size="13" color="#1D4ED8" /></view>
        <text class="ui-grow tip-text">{{ t }}</text>
      </view>
    </view>
    <view v-else class="empty">一切正常，暂无建议</view>
    <pos-feedback />
  </view>
</template>

<script>
import { showToast } from '@/utils/feedback.js'
import { select, exec } from '@/utils/db.js'
import { lowStockProducts, topSellers, slowMovers, rangeSince, summarize, profitRanking, pickLossMakers, breakEvenSales } from '@/utils/stats.js'
import { buildAdvice } from '@/utils/advice.js'
import { shelfStatus } from '@/utils/shelflife.js'

export default {
  data() {
    return { lowStock: [], tips: [], restockQty: {} }
  },
  onShow() {
    this.load()
  },
  methods: {
    async load() {
      try {
        const products = await select('SELECT * FROM products WHERE is_active = 1')
        this.lowStock = lowStockProducts(products)
        const since = rangeSince('近7日')
        const items = (await select(
          `SELECT oi.product_id, oi.qty,
             IFNULL((
               SELECT SUM(r.qty) FROM refunds r
               WHERE r.order_id = oi.order_id AND r.product_id = oi.product_id
             ), 0) AS refunded_qty
           FROM order_items oi JOIN orders o ON o.id = oi.order_id
           WHERE o.created_at >= ${since} AND o.status = 'ok'`
        )).map(it => ({ ...it, qty: Math.max(0, Number(it.qty) - Number(it.refunded_qty || 0)) }))
          .filter(it => it.qty > 0)
        // 批次 C（功能 22）：保本提醒 + 亏本畅销提醒
        const [fixedRows, todayOrders, todayRefunds, todayCredits, detailItems] = await Promise.all([
          select(`SELECT value FROM settings WHERE key = 'fixed_cost'`),
          select(`SELECT total, cost_total, item_count FROM orders WHERE created_at >= ${rangeSince('今日')} AND status = 'ok' AND pay_type != 'credit'`),
          select(`SELECT r.amount, r.cost FROM refunds r
                  JOIN orders o ON o.id = r.order_id
                  LEFT JOIN credit_ledger cl ON cl.order_id = o.id
                  WHERE r.created_at >= ${rangeSince('今日')} AND o.status = 'ok'
                    AND (o.pay_type != 'credit' OR (cl.status = 'settled' AND r.created_at > cl.settled_at))`),
          select(`SELECT cl.amount, IFNULL(o.cost_total, 0) AS cost
                  FROM credit_ledger cl
                  LEFT JOIN orders o ON cl.order_id = o.id
                  WHERE cl.status = 'settled' AND cl.settled_at >= ${rangeSince('今日')}`),
          select(`SELECT oi.product_id, oi.name, oi.price, oi.cost, oi.qty,
                    IFNULL((
                      SELECT SUM(r.qty) FROM refunds r
                      WHERE r.order_id = oi.order_id AND r.product_id = oi.product_id
                    ), 0) AS refunded_qty
                  FROM order_items oi JOIN orders o ON o.id = oi.order_id
                  WHERE o.created_at >= ${since} AND o.status = 'ok' AND o.pay_type != 'credit'`)
        ])
        const netDetails = detailItems
          .map(it => ({ ...it, qty: Math.max(0, Number(it.qty) - Number(it.refunded_qty || 0)) }))
          .filter(it => it.qty > 0)
        const fc = Number(fixedRows.length && fixedRows[0].value)
        const fixedCost = Number.isFinite(fc) && fc > 0 ? fc : 0
        const todaySummary = summarize(todayOrders, todayRefunds, todayCredits)
        const required = breakEvenSales(fixedCost, todaySummary.sales, todaySummary.profit)
        this.tips = buildAdvice({
          lowStock: this.lowStock,
          top: topSellers(items, 5),
          slow: slowMovers(items, products),
          breakEven: required != null ? { required, sales: todaySummary.sales } : null,
          lossMakers: pickLossMakers(profitRanking(netDetails)),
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
        showToast({ title: '请输入补货数量', icon: 'none' })
        return
      }
      this._restocking = true
      try {
        await exec(`UPDATE products SET stock = stock + ${n}, updated_at = ${Date.now()} WHERE id = ${p.id}`)
        showToast({ title: `已补货 ${n} 件`, icon: 'success' })
        // 成功后清零该商品输入框
        this.restockQty = { ...this.restockQty, [p.id]: '' }
        this.load()
      } catch (e) {
        console.error('补货失败', e)
        showToast({ title: '补货失败', icon: 'none' })
      } finally {
        this._restocking = false
      }
    }
  }
}
</script>

<style lang="scss" scoped>
.advice-page { padding: 28rpx; }
.head { margin-bottom: 8rpx; }
.advice-sect { margin: 28rpx 4rpx 12rpx; }

/* 补货卡：左信息右操作，垂直居中 */
.restock-card { display: flex; align-items: center; gap: 16rpx; padding: 22rpx 24rpx; margin-bottom: 16rpx; }
.info { display: flex; flex-direction: column; gap: 6rpx; }
.name { font-size: 33rpx; font-weight: 600; color: $c-ink-900; }
.sub { font-size: 27rpx; color: $c-ink-500; }
.restock { display: flex; align-items: center; gap: 12rpx; flex-shrink: 0; }
.qty {
  width: 108rpx; height: 64rpx; background: $c-paper-soft; border: 1rpx solid $c-line;
  border-radius: $r-sm; text-align: center; font-size: 31rpx; color: $c-ink-900;
}
.go { height: 64rpx; padding: 0 24rpx; }

/* 建议卡 */
.tip-card { padding: 6rpx 24rpx; }
.tip { display: flex; align-items: center; gap: 16rpx; padding: 20rpx 0; }
.tip + .tip { border-top: 1rpx solid rgba(22, 24, 29, 0.14); }
.tip-icon {
  width: 44rpx; height: 44rpx; flex-shrink: 0; border-radius: $r-sm;
  background: $c-primary-50; display: flex; align-items: center; justify-content: center;
}
.tip-text { font-size: 27rpx; color: $c-ink-700; line-height: 1.55; }
</style>
