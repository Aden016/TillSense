<template>
  <view class="page">
    <view class="tabs">
      <text v-for="t in tabs" :key="t" :class="{ active: range === t }" @click="range = t">{{ t }}</text>
    </view>

    <view class="cards">
      <view class="card"><text class="num">--</text><text>销售额</text></view>
      <view class="card"><text class="num">--</text><text>毛利</text></view>
      <view class="card"><text class="num">--</text><text>订单数</text></view>
      <view class="card"><text class="num">--</text><text>销售件数</text></view>
    </view>

    <view class="section">
      <text class="title">畅销榜 TOP5</text>
      <!-- TODO: select order_items 按 SUM(qty) 降序，套 stats.js 的 topSellers() -->
      <text class="empty">待实现</text>
    </view>
    <view class="section">
      <text class="title">滞销参考</text>
      <!-- TODO: 近 7 日无销量商品，见设计文档 6.4 -->
      <text class="empty">待实现</text>
    </view>
  </view>
</template>

<script>
export default {
  data() {
    return { range: '今日', tabs: ['今日', '近7日', '近30日'] }
  }
  // TODO: watch range → 按时间范围查 orders 聚合（stats.js 的 summarize()）
}
</script>

<style scoped>
.tabs { display: flex; gap: 24rpx; background: #fff; border-radius: 12rpx; padding: 20rpx; }
.tabs text.active { color: #007aff; font-weight: 700; }
.cards { display: flex; flex-wrap: wrap; gap: 16rpx; margin-top: 16rpx; }
.card { width: calc(50% - 8rpx); background: #fff; border-radius: 12rpx; padding: 30rpx 20rpx; text-align: center; display: flex; flex-direction: column; gap: 8rpx; }
.num { font-size: 40rpx; font-weight: 700; color: #e64340; }
.section { background: #fff; border-radius: 12rpx; padding: 24rpx; margin-top: 16rpx; display: flex; flex-direction: column; gap: 12rpx; }
.title { font-weight: 600; }
.empty { color: #999; }
</style>
