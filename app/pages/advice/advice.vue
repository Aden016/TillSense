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
import { select, exec } from '@/utils/db.js'
import { lowStockProducts, topSellers, slowMovers } from '@/utils/stats.js'
import { buildAdvice } from '@/utils/advice.js'

const DAY = 24 * 60 * 60 * 1000

export default {
  data() {
    return { lowStock: [], tips: [], restockQty: {}, today: '' }
  },
  onLoad() {
    const d = new Date()
    this.today = `${d.getMonth() + 1}月${d.getDate()}日`
  },
  onShow() {
    this.load()
  },
  methods: {
    async load() {
      try {
        const products = await select('SELECT * FROM products WHERE is_active = 1')
        this.lowStock = lowStockProducts(products)
        const since = Date.now() - 7 * DAY
        const items = await select(
          `SELECT product_id, qty FROM order_items WHERE order_id IN (SELECT id FROM orders WHERE created_at >= ${since})`
        )
        this.tips = buildAdvice({
          lowStock: this.lowStock,
          top: topSellers(items, 5),
          slow: slowMovers(items, products)
        })
      } catch (e) {
        console.error('建议页加载失败', e)
      }
    },
    async restock(p) {
      const n = Number(this.restockQty[p.id]) || 0
      if (n <= 0) {
        uni.showToast({ title: '请输入补货数量', icon: 'none' })
        return
      }
      try {
        await exec(`UPDATE products SET stock = stock + ${n}, updated_at = ${Date.now()} WHERE id = ${p.id}`)
        uni.showToast({ title: `已补货 ${n} 件`, icon: 'success' })
        this.load()
      } catch (e) {
        console.error('补货失败', e)
        uni.showToast({ title: '补货失败', icon: 'none' })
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
