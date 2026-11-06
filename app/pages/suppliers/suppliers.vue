<template>
  <view class="page">
    <view class="masthead">
      <text class="masthead-title">供应商</text>
      <text class="masthead-sub">按进货记录自动汇总</text>
    </view>

    <view v-if="rows.length" class="card list-card">
      <view v-for="(s, i) in rows" :key="s.supplier" class="s-row fade-up" :style="{ animationDelay: `${i * 30}ms` }" hover-class="row-hover" :hover-stay-time="80" @click="toggle(s)">
        <view class="s-left">
          <text class="s-name">{{ s.supplier }}</text>
          <text class="s-sub num">{{ s.times }} 次进货</text>
        </view>
        <text class="s-total num">¥{{ fmt(s.total) }}</text>
      </view>
      <!-- 展开：该供应商最近进货明细 -->
      <view v-if="detail && detail.length" class="s-detail">
        <view v-for="p in detail" :key="p.id" class="d-row">
          <text class="d-name">{{ p.name }}</text>
          <text class="d-sub num">×{{ p.qty }} @ ¥{{ fmt(p.cost) }}</text>
          <text class="d-time">{{ fmtTime(p.created_at) }}</text>
        </view>
      </view>
    </view>
    <text v-else class="empty">还没有进货记录，在商品卡「入库」时填供应商即可</text>
  </view>
</template>

<script>
import { select } from '@/utils/db.js'
import { fmt } from '@/utils/money.js'

export default {
  data() {
    return { rows: [], detail: [], expanded: null }
  },
  onShow() {
    this.load()
  },
  methods: {
    fmt,
    fmtTime(ts) {
      if (!ts) return ''
      const d = new Date(ts)
      const p = n => String(n).padStart(2, '0')
      return `${d.getMonth() + 1}-${p(d.getDate())}`
    },
    async load() {
      try {
        this.rows = await select(
          `SELECT supplier, COUNT(*) AS times, SUM(qty * cost) AS total FROM purchases
           WHERE supplier IS NOT NULL AND supplier != ''
           GROUP BY supplier ORDER BY total DESC`
        )
      } catch (e) {
        console.error('加载供应商失败', e)
      }
    },
    async toggle(s) {
      if (this.expanded === s.supplier) {
        this.expanded = null
        this.detail = []
        return
      }
      this.expanded = s.supplier
      try {
        this.detail = await select(
          `SELECT pu.id, pu.qty, pu.cost, pu.created_at, p.name FROM purchases pu
           LEFT JOIN products p ON p.id = pu.product_id
           WHERE pu.supplier = '${s.supplier.replace(/'/g, "''")}'
           ORDER BY pu.id DESC LIMIT 20`
        )
      } catch (e) {
        console.error('加载进货明细失败', e)
      }
    }
  }
}
</script>

<style lang="scss" scoped>
.list-card { padding: 8rpx 24rpx; }
.s-row { display: flex; align-items: center; gap: 20rpx; padding: 24rpx 0; }
.s-row + .s-row { border-top: 1rpx solid rgba(45, 45, 45, 0.08); }
.s-left { flex: 1; display: flex; flex-direction: column; }
.s-name { font-size: 30rpx; font-weight: 600; color: $color-ink; }
.s-sub { font-size: 24rpx; color: rgba(45, 45, 45, 0.5); margin-top: 4rpx; }
.s-total { font-size: 32rpx; font-weight: 700; color: $color-coal; }

.s-detail { border-top: $line; padding: 8rpx 0 16rpx; }
.d-row { display: flex; align-items: center; gap: 16rpx; padding: 14rpx 0; font-size: 26rpx; }
.d-name { flex: 1; color: $color-ink; }
.d-sub { color: rgba(45, 45, 45, 0.65); }
.d-time { font-size: 22rpx; color: rgba(45, 45, 45, 0.4); }
</style>
