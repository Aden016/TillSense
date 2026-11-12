<template>
  <view class="page">
    <view class="masthead">
      <text class="masthead-title">赊账本</text>
    </view>

    <!-- 欠款总览：按客户分组，一级行=汇总，展开=未还明细+还款记录 -->
    <view class="section">
      <view class="sec-head">
        <text class="sec-title">欠款总览</text>
      </view>
      <view v-if="groups.length" class="card list-card">
        <view v-for="g in groups" :key="g.customer" class="g-block">
          <view class="c-row" @click="toggle(g.customer)">
            <text class="c-arrow">{{ expanded[g.customer] ? '▾' : '▸' }}</text>
            <text class="c-name">{{ g.customer }}</text>
            <text class="c-sub num">{{ g.openTimes }} 笔</text>
            <text class="c-total num">¥{{ fmt(g.openTotal) }}</text>
          </view>
          <view v-if="expanded[g.customer]" class="g-detail">
            <view v-for="r in g.openRows" :key="r.id" class="r-row">
              <view class="r-left">
                <text class="r-name">未还<text v-if="r.note" class="r-note">（{{ r.note }}）</text></text>
                <text class="r-time">{{ fmtTime(r.created_at) }}</text>
              </view>
              <text class="r-amount num">¥{{ fmt(r.amount) }}</text>
              <text class="r-settle" @click.stop="settle(r)">收款</text>
            </view>
            <view v-if="g.settledRows.length" class="settled-block">
              <text class="settled-title">已还清</text>
              <view v-for="r in g.settledRows" :key="'s' + r.id" class="r-row">
                <view class="r-left">
                  <text class="r-name">还款</text>
                  <text class="r-time">{{ fmtTime(r.settled_at) }}</text>
                </view>
                <text class="r-amount num">¥{{ fmt(r.amount) }}</text>
              </view>
            </view>
          </view>
        </view>
      </view>
      <text v-else class="empty">没有未还欠款</text>
    </view>
    <pos-feedback />
  </view>
</template>

<script>
import { showModal, showToast } from '@/utils/feedback.js'
import { select, transaction } from '@/utils/db.js'
import { buildCreditSettleSqls, groupCreditByCustomer } from '@/utils/credit.js'
import { fmt } from '@/utils/money.js'

export default {
  data() {
    return {
      groups: [],
      expanded: {}
    }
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
        // 单条 SQL：未还明细 + 有欠款客户的全部还款历史，前端 O(n) 分组
        const rows = await select(
          `SELECT id, customer, amount, note, order_id, status, created_at, settled_at FROM credit_ledger
           WHERE status = 'open'
              OR customer IN (SELECT DISTINCT customer FROM credit_ledger WHERE status = 'open')
           ORDER BY id DESC`
        )
        this.groups = groupCreditByCustomer(rows)
      } catch (e) {
        console.error('加载赊账失败', e)
      }
    },
    toggle(name) {
      this.expanded = { ...this.expanded, [name]: !this.expanded[name] }
    },
    settle(r) {
      showModal({
        title: '确认收款',
        content: `${r.customer} 还款 ¥${fmt(r.amount)}`,
        success: async m => {
          if (!m.confirm) return
          try {
            await transaction(buildCreditSettleSqls(r.id, r.amount, Date.now()))
            showToast({ title: '已收款', icon: 'success' })
            this.load()
          } catch (e) {
            console.error('收款失败', e)
            showToast({ title: e.message || '收款失败', icon: 'none' })
          }
        }
      })
    }
  }
}
</script>

<style lang="scss" scoped>
.section { margin-top: 32rpx; }
.sec-title { font-size: 28rpx; font-weight: 600; color: $color-ink; }
.sec-head { margin-bottom: 16rpx; }
.list-card { padding: 8rpx 24rpx; }

.g-block + .g-block { border-top: 1rpx solid rgba(45, 45, 45, 0.08); }
.c-row { display: flex; align-items: center; gap: 20rpx; padding: 24rpx 0; font-size: 28rpx; }
.c-arrow { color: rgba(45, 45, 45, 0.4); font-size: 24rpx; }
.c-name { flex: 1; color: $color-ink; font-weight: 600; }
.c-sub { color: rgba(45, 45, 45, 0.5); font-size: 24rpx; }
.c-total { font-weight: 700; color: $color-coal; }

.g-detail { padding-bottom: 12rpx; }
.r-row { display: flex; align-items: center; gap: 16rpx; padding: 20rpx 0; }
.r-row + .r-row { border-top: 1rpx solid rgba(45, 45, 45, 0.06); }
.r-left { flex: 1; display: flex; flex-direction: column; }
.r-name { font-size: 28rpx; color: $color-ink; }
.r-note { font-size: 24rpx; color: rgba(45, 45, 45, 0.5); font-weight: 400; }
.r-time { font-size: 22rpx; color: rgba(45, 45, 45, 0.4); margin-top: 4rpx; }
.r-amount { font-weight: 700; color: $color-coal; }
.r-settle {
  padding: 8rpx 24rpx; border-radius: 999rpx;
  background: $color-bone; font-size: 24rpx; color: $color-coal; font-weight: 600;
  transition: transform 120ms $ease-standard, background-color 120ms ease;
}
.r-settle:active { transform: scale(0.94); background: $press-bg; }

.settled-block { margin-top: 8rpx; padding-top: 4rpx; }
.settled-title { font-size: 22rpx; color: rgba(45, 45, 45, 0.4); font-weight: 600; }
.settled-block .r-name { color: rgba(45, 45, 45, 0.6); }
</style>
