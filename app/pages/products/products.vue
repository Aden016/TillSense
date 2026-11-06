<template>
  <view class="page">
    <view class="masthead">
      <text class="masthead-title">商 品</text>
      <text class="masthead-sub">共 {{ products.length }} 件在售</text>
    </view>

    <input class="search" v-model="keyword" placeholder="搜索名称" placeholder-class="ph" />

    <view class="card add" @click="addNew">＋ 新建商品</view>

    <view v-if="!filtered.length" class="empty">还没有商品，点上面按钮或直接扫码建档</view>

    <view
      v-for="(p, idx) in filtered" :key="p.id"
      class="card p-card fade-up" :style="{ animationDelay: `${idx * 30}ms` }"
      @click="edit(p)"
    >
      <view class="p-head">
        <text class="name">{{ p.name }}</text>
        <text class="price num">¥{{ fmt(p.price) }}</text>
      </view>
      <view class="p-foot">
        <text class="sub num">{{ p.barcode }}</text>
        <text class="sub num" :class="{ low: p.stock <= p.low_stock_threshold }">库存 {{ p.stock }}</text>
      </view>
    </view>
  </view>
</template>

<script>
import { select } from '@/utils/db.js'
import { fmt } from '@/utils/money.js'

export default {
  data() {
    return { products: [], keyword: '' }
  },
  computed: {
    filtered() {
      const k = this.keyword.trim()
      if (!k) return this.products
      return this.products.filter(p => p.name.includes(k))
    }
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

<style lang="scss" scoped>
.search {
  background: #fff; border-radius: $radius; box-shadow: $shadow;
  height: 80rpx; padding: 0 24rpx; font-size: 28rpx; color: $color-ink; margin-top: 20rpx;
}
.ph { color: rgba(45, 45, 45, 0.35); }
.add {
  text-align: center; height: 88rpx; line-height: 88rpx;
  font-size: 30rpx; font-weight: 600; color: $color-coal;
}
.p-card { padding: 24rpx; }
.p-head { display: flex; justify-content: space-between; align-items: baseline; }
.name { font-size: 30rpx; font-weight: 600; color: $color-ink; }
.price { font-size: 32rpx; font-weight: 700; color: $color-coal; }
.p-foot {
  display: flex; justify-content: space-between; margin-top: 16rpx;
  padding-top: 16rpx; border-top: $line;
}
.sub { font-size: 24rpx; color: rgba(45, 45, 45, 0.55); }
.sub.low { color: $color-coal; font-weight: 600; }
</style>
