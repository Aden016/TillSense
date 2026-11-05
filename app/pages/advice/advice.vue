<template>
  <view class="page">
    <view class="section">
      <text class="title">低库存提醒</text>
      <view v-for="p in lowStock" :key="p.id" class="row">
        <text>{{ p.name }}（库存 {{ p.stock }}，阈值 {{ p.low_stock_threshold }}）</text>
      </view>
      <text v-if="!lowStock.length" class="empty">暂无低库存商品</text>
    </view>

    <view class="section">
      <text class="title">经营建议</text>
      <!-- TODO: 规则文案拼接（畅销/滞销/补货建议），见设计文档 6.4 -->
      <text class="empty">待实现</text>
    </view>
  </view>
</template>

<script>
import { select } from '@/utils/db.js'
import { lowStockProducts } from '@/utils/stats.js'

export default {
  data() {
    return { lowStock: [] }
  },
  onShow() {
    this.load()
  },
  methods: {
    async load() {
      try {
        const rows = await select('SELECT * FROM products WHERE is_active = 1')
        this.lowStock = lowStockProducts(rows)
      } catch (e) {
        console.error('加载低库存失败', e)
      }
    }
  }
}
</script>

<style scoped>
.section { background: #fff; border-radius: 12rpx; padding: 24rpx; margin-top: 16rpx; display: flex; flex-direction: column; gap: 12rpx; }
.title { font-weight: 600; }
.row { font-size: 28rpx; color: #e64340; }
.empty { color: #999; }
</style>
