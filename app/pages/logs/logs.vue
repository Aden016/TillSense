<template>
  <view class="page">
    <view class="masthead">
      <text class="masthead-title">操作日志</text>
      <text class="masthead-sub">最近 {{ rows.length }} 条敏感操作记录</text>
    </view>

    <scroll-view scroll-x class="filters">
      <view
        v-for="a in actions"
        :key="a.value"
        class="filter"
        :class="{ on: action === a.value }"
        @click="selectAction(a.value)"
      >{{ a.label }}</view>
    </scroll-view>

    <view v-if="!rows.length" class="empty">暂无操作日志</view>
    <view v-else class="card list-card">
      <view v-for="r in rows" :key="r.id" class="log-row">
        <view class="log-head">
          <text class="action">{{ r.action }}</text>
          <text class="time num">{{ fmtTime(r.created_at) }}</text>
        </view>
        <text v-if="r.target" class="target">{{ r.target }}</text>
        <text class="detail">{{ r.detail || '—' }}</text>
      </view>
    </view>

    <pos-feedback />
  </view>
</template>

<script>
import { select, esc } from '@/utils/db.js'
import { showToast } from '@/utils/feedback.js'

const ACTIONS = [
  { label: '全部', value: '' },
  { label: '盘点', value: '盘点' },
  { label: '库存调整', value: '库存调整' },
  { label: '退货', value: '退货' },
  { label: '作废', value: '作废' },
  { label: '改价', value: '改价' },
  { label: '入库', value: '入库' },
  { label: '导入', value: '导入' }
]

export default {
  data() {
    return {
      action: '',
      actions: ACTIONS,
      rows: []
    }
  },
  onShow() {
    this.load()
  },
  methods: {
    fmtTime(ts) {
      if (!ts) return ''
      const d = new Date(ts)
      const p = n => String(n).padStart(2, '0')
      return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`
    },
    selectAction(value) {
      if (this.action === value) return
      this.action = value
      this.load()
    },
    async load() {
      try {
        const where = this.action ? `WHERE action = ${esc(this.action)}` : ''
        this.rows = await select(`SELECT * FROM op_logs ${where} ORDER BY id DESC LIMIT 300`)
      } catch (e) {
        console.error('加载操作日志失败', e)
        showToast({ title: '加载日志失败', icon: 'none' })
      }
    }
  }
}
</script>

<style lang="scss" scoped>
.filters { white-space: nowrap; margin-top: 20rpx; }
.filter {
  display: inline-block;
  padding: 14rpx 28rpx;
  margin-right: 14rpx;
  border-radius: 999rpx;
  background: #fff;
  box-shadow: $shadow;
  font-size: 25rpx;
  color: rgba(45, 45, 45, 0.6);
}
.filter.on { background: $color-coal; color: #fff; font-weight: 600; }
.list-card { padding: 8rpx 24rpx; }
.log-row { padding: 24rpx 0; border-bottom: $line; }
.log-row:last-child { border-bottom: none; }
.log-head { display: flex; justify-content: space-between; align-items: center; gap: 16rpx; }
.action {
  padding: 4rpx 14rpx;
  border-radius: 8rpx;
  background: $color-bone;
  font-size: 23rpx;
  font-weight: 600;
  color: $color-coal;
}
.time { font-size: 22rpx; color: rgba(45, 45, 45, 0.42); }
.target { display: block; margin-top: 14rpx; font-size: 28rpx; font-weight: 600; color: $color-ink; }
.detail { display: block; margin-top: 8rpx; font-size: 25rpx; line-height: 1.55; color: rgba(45, 45, 45, 0.62); }
</style>
