<template>
  <view class="page">
    <view class="masthead">
      <text class="masthead-title">统 计</text>
      <text class="masthead-sub">{{ range }} · 数据截至 {{ today }}</text>
    </view>

    <view class="tabs">
      <text
        v-for="t in tabs" :key="t"
        class="tab" :class="{ active: range === t }"
        @click="range = t"
      >{{ t }}</text>
    </view>

    <!-- 指标卡片网格：2 列 -->
    <view class="metric-grid">
      <view class="card metric">
        <text class="m-label">销售额</text>
        <text class="m-num num">¥{{ fmt(summary.sales) }}</text>
      </view>
      <view class="card metric">
        <text class="m-label">毛利</text>
        <text class="m-num num">¥{{ fmt(summary.profit) }}</text>
      </view>
      <view class="card metric">
        <text class="m-label">订单数</text>
        <text class="m-sub num">{{ summary.orderCount }}</text>
      </view>
      <view class="card metric">
        <text class="m-label">销售件数</text>
        <text class="m-sub num">{{ summary.itemCount }}</text>
      </view>
    </view>

    <view class="section">
      <text class="sec-title">畅销榜 TOP5</text>
      <view v-if="top.length" class="card list-card">
        <view v-for="(t, i) in top" :key="t[0]" class="rank fade-up" :style="{ animationDelay: `${i * 30}ms` }">
          <text class="rank-no num">{{ i + 1 }}</text>
          <text class="rank-name">{{ nameOf(t[0]) }}</text>
          <text class="rank-qty num">{{ t[1] }} 件</text>
        </view>
      </view>
      <text v-if="!top.length" class="empty">暂无销售数据</text>
    </view>

    <view class="section">
      <text class="sec-title">滞销参考（{{ range }}无销量）</text>
      <view v-if="slow.length" class="card list-card">
        <text v-for="p in slow" :key="p.id" class="slow">{{ p.name }}</text>
      </view>
      <text v-if="!slow.length" class="empty">全部商品近期都有销量</text>
    </view>
  </view>
</template>

<script>
import { select } from '@/utils/db.js'
import { summarize, topSellers, slowMovers } from '@/utils/stats.js'
import { fmt } from '@/utils/money.js'

const DAY = 24 * 60 * 60 * 1000
const RANGES = { '今日': 1, '近7日': 7, '近30日': 30 }

export default {
  data() {
    return {
      range: '今日',
      tabs: ['今日', '近7日', '近30日'],
      orders: [], items: [], top: [], slow: [], productNames: {},
      today: ''
    }
  },
  computed: {
    summary() {
      return summarize(this.orders)
    }
  },
  watch: {
    range() { this.load() }
  },
  onLoad() {
    const d = new Date()
    this.today = `${d.getMonth() + 1}月${d.getDate()}日`
  },
  onShow() {
    this.load()
  },
  methods: {
    fmt,
    nameOf(id) {
      return this.productNames[id] || `#${id}`
    },
    sinceTs() {
      return Date.now() - RANGES[this.range] * DAY
    },
    async load() {
      try {
        const since = this.sinceTs()
        // 窗口内订单 + 明细
        this.orders = await select(`SELECT * FROM orders WHERE created_at >= ${since} ORDER BY id DESC`)
        this.items = await select(`SELECT * FROM order_items WHERE order_id IN (SELECT id FROM orders WHERE created_at >= ${since})`)
        // 明细行补 product_id→name 映射用全量商品
        const products = await select('SELECT id, name, is_active FROM products')
        this.productNames = Object.fromEntries(products.map(p => [p.id, p.name]))
        this.top = topSellers(this.items, 5)
        this.slow = slowMovers(this.items, products)
      } catch (e) {
        console.error('统计加载失败', e)
      }
    }
  }
}
</script>

<style lang="scss" scoped>
/* 时间范围切换：白卡胶囊按钮组（按压反馈见 spec 4.0 触控规则） */
.tabs {
  display: flex; gap: 16rpx; margin-top: 24rpx;
}
.tab {
  padding: 16rpx 32rpx; border-radius: 999rpx;
  background: #FFFFFF; box-shadow: $shadow;
  font-size: 28rpx; color: rgba(45, 45, 45, 0.6);
  transition: transform 120ms ease;

  &:active { transform: scale(0.97); }
}
.tab.active { background: $color-coal; color: #FFFFFF; font-weight: 600; }

/* 指标卡网格：2 列独立小卡 */
.metric-grid {
  display: flex; flex-wrap: wrap; gap: 20rpx; margin-top: 32rpx;
}
.metric { flex: 1 1 calc(50% - 20rpx); box-sizing: border-box; }
.m-label { display: block; font-size: 26rpx; color: rgba(45, 45, 45, 0.55); }
.m-num { display: block; margin-top: 12rpx; font-size: 40rpx; font-weight: 700; color: $color-coal; }
.m-sub { display: block; margin-top: 12rpx; font-size: 36rpx; font-weight: 600; color: $color-ink; }

.section { margin-top: 40rpx; }
.sec-title { display: block; margin-bottom: 16rpx; font-size: 28rpx; font-weight: 600; color: $color-ink; }

/* 榜单卡：卡内行间用极淡分隔线 */
.list-card { padding: 8rpx 24rpx; }
.rank { display: flex; align-items: center; gap: 20rpx; padding: 24rpx 0; font-size: 28rpx; }
.rank + .rank { border-top: 1rpx solid rgba(45, 45, 45, 0.08); }
.rank-no { width: 48rpx; font-weight: 700; color: $color-coal; }
.rank-name { flex: 1; color: $color-ink; }
.rank-qty { color: rgba(45, 45, 45, 0.6); }
.slow { display: block; padding: 24rpx 0; font-size: 28rpx; color: rgba(45, 45, 45, 0.7); }
.slow + .slow { border-top: 1rpx solid rgba(45, 45, 45, 0.08); }
</style>
