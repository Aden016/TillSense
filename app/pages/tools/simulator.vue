<template>
  <view class="page">
    <view class="masthead">
      <text class="masthead-title">利润计算器</text>
      <text class="masthead-sub">输入售价与进价，算毛利率和保本销量</text>
    </view>

    <view class="card form">
      <view class="f-row">
        <text class="f-label">售价（元）</text>
        <input class="f-input num" type="digit" v-model="price" placeholder="0.00" />
      </view>
      <view class="f-row">
        <text class="f-label">进价（元）</text>
        <input class="f-input num" type="digit" v-model="cost" placeholder="0.00" />
      </view>
      <view class="f-row">
        <text class="f-label">每月固定开支（元）</text>
        <input class="f-input num" type="digit" v-model="fixed" placeholder="如房租水电分摊到该商品" />
      </view>
      <text class="f-hint">固定开支填“每月摊到这个商品多少钱”，例如主推商品可多摊一些</text>
    </view>

    <view v-if="result" class="card result">
      <view class="r-row">
        <text class="r-label">每件毛利</text>
        <text class="r-num num">¥{{ fmt(result.marginPerUnit) }}</text>
      </view>
      <view class="r-row">
        <text class="r-label">毛利率</text>
        <text class="r-num num">{{ (result.margin * 100).toFixed(1) }}%</text>
      </view>
      <view class="r-row">
        <text class="r-label">保本销量（件/月）</text>
        <text class="r-num num">{{ result.breakEvenQty }}</text>
      </view>
      <text class="r-hint">每月卖够 {{ result.breakEvenQty }} 件，这个商品才覆盖分摊的固定开支</text>
    </view>

    <view v-if="error" class="card"><text class="err">{{ error }}</text></view>
  </view>
</template>

<script>
import { profitSim } from '@/utils/stats.js'
import { fmt } from '@/utils/money.js'

export default {
  data() {
    return { price: '', cost: '', fixed: '' }
  },
  computed: {
    /** 输入齐全且合法时给出模拟结果，非法输入显示错误提示 */
    sim() {
      const p = Number(this.price)
      const c = Number(this.cost)
      const f = this.fixed === '' ? 0 : Number(this.fixed)
      if (!this.price || !this.cost) return { result: null, error: '' }
      try {
        return { result: profitSim(p, c, f), error: '' }
      } catch (e) {
        return { result: null, error: e.message }
      }
    },
    result() {
      return this.sim.result
    },
    error() {
      return this.sim.error
    }
  },
  methods: {
    fmt
  }
}
</script>

<style lang="scss" scoped>
.form { padding: 32rpx 24rpx; }
.f-row { display: flex; align-items: center; gap: 24rpx; }
.f-row + .f-row { margin-top: 24rpx; }
.f-label { width: 240rpx; font-size: 28rpx; color: $color-ink; }
.f-input {
  flex: 1; height: 88rpx; background: $color-bone; border-radius: $radius;
  padding: 0 24rpx; font-size: 32rpx; color: $color-ink; text-align: right;
}
.f-hint { display: block; margin-top: 20rpx; font-size: 24rpx; color: rgba(45, 45, 45, 0.45); }

.result { padding: 32rpx 24rpx; }
.r-row { display: flex; justify-content: space-between; align-items: baseline; }
.r-row + .r-row { margin-top: 20rpx; padding-top: 20rpx; border-top: $line; }
.r-label { font-size: 28rpx; color: rgba(45, 45, 45, 0.6); }
.r-num { font-size: 36rpx; font-weight: 700; color: $color-coal; }
.r-hint { display: block; margin-top: 20rpx; font-size: 24rpx; color: rgba(45, 45, 45, 0.45); }
.err { font-size: 28rpx; color: rgba(45, 45, 45, 0.7); }
</style>
