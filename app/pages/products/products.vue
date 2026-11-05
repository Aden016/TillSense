<template>
  <view class="page">
    <button type="primary" @click="addNew">＋ 新建商品</button>

    <view v-if="!products.length" class="empty">还没有商品，点上面按钮或直接扫码建档</view>

    <view v-for="p in products" :key="p.id" class="row" @click="edit(p)">
      <view class="info">
        <text class="name">{{ p.name }}</text>
        <text class="sub">{{ p.barcode }}</text>
      </view>
      <view class="info right">
        <text class="price">¥{{ fmt(p.price) }}</text>
        <text class="sub" :class="{ warn: p.stock <= p.low_stock_threshold }">库存 {{ p.stock }}</text>
      </view>
    </view>
  </view>
</template>

<script>
import { select } from '@/utils/db.js'
import { fmt } from '@/utils/money.js'

export default {
  data() {
    return { products: [] }
  },
  onShow() {
    this.load()
  },
  methods: {
    fmt,
    async load() {
      try {
        this.products = await select('SELECT * FROM products WHERE is_active = 1 ORDER BY id DESC')
      } catch (e) {
        console.error('加载商品失败', e)
      }
    },
    addNew() {
      uni.navigateTo({ url: '/pages/products/edit' })
    },
    edit(p) {
      uni.navigateTo({ url: `/pages/products/edit?id=${p.id}` })
    }
  }
}
</script>

<style scoped>
.empty { color: #999; text-align: center; padding: 60rpx 0; }
.row { background: #fff; border-radius: 12rpx; padding: 20rpx; margin-top: 16rpx; display: flex; justify-content: space-between; }
.info { display: flex; flex-direction: column; gap: 6rpx; }
.right { align-items: flex-end; }
.name { font-size: 30rpx; font-weight: 600; }
.sub { font-size: 24rpx; color: #666; }
.warn { color: #e64340; }
.price { font-size: 30rpx; color: #e64340; font-weight: 600; }
</style>
