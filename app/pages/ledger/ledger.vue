<template>
  <view class="page">
    <view class="masthead">
      <text class="masthead-title">赊账本</text>
      <text class="masthead-sub">未还 {{ openTotal ? '共 ¥' + fmt(openTotal) : '无' }}</text>
    </view>

    <!-- 按客户聚合 -->
    <view v-if="byCustomer.length" class="section">
      <text class="sec-title">谁欠多少</text>
      <view class="card list-card">
        <view v-for="c in byCustomer" :key="c.customer" class="c-row">
          <text class="c-name">{{ c.customer }}</text>
          <text class="c-sub num">{{ c.times }} 笔</text>
          <text class="c-total num">¥{{ fmt(c.total) }}</text>
        </view>
      </view>
    </view>

    <view class="section">
      <view class="sec-head">
        <text class="sec-title">未还明细</text>
        <text class="add-link" @click="openAdd">＋ 手工登记</text>
      </view>
      <view v-if="rows.length" class="card list-card">
        <view v-for="r in rows" :key="r.id" class="r-row">
          <view class="r-left">
            <text class="r-name">{{ r.customer }}<text v-if="r.note" class="r-note">（{{ r.note }}）</text></text>
            <text class="r-time">{{ fmtTime(r.created_at) }}</text>
          </view>
          <text class="r-amount num">¥{{ fmt(r.amount) }}</text>
          <text class="r-settle" @click="settle(r)">收款</text>
        </view>
      </view>
      <text v-else class="empty">没有未还欠款</text>
    </view>

    <!-- 手工登记欠款：底部 sheet -->
    <view v-if="showAdd" class="mask" @click="showAdd = false">
      <view class="sheet" @click.stop>
        <text class="sheet-title">登记欠款</text>
        <input class="sheet-input" v-model="addName" placeholder="客户名（必填）" />
        <input class="sheet-input num" type="digit" v-model="addAmount" placeholder="金额" />
        <input class="sheet-input" v-model="addNote" placeholder="备注（选填）" />
        <view class="sheet-btns">
          <view class="btn-bone" @click="showAdd = false">取消</view>
          <view class="btn-ink" @click="confirmAdd">登记</view>
        </view>
      </view>
    </view>
    <pos-feedback />
  </view>
</template>

<script>
import { showModal, showToast } from '@/utils/feedback.js'
import { select, transaction } from '@/utils/db.js'
import { buildCreditCreateSqls, buildCreditSettleSqls } from '@/utils/credit.js'
import { fmt } from '@/utils/money.js'

export default {
  data() {
    return {
      rows: [], byCustomer: [],
      showAdd: false, addName: '', addAmount: '', addNote: ''
    }
  },
  computed: {
    openTotal() {
      return this.rows.reduce((s, r) => s + r.amount, 0)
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
        this.rows = await select(
          `SELECT id, customer, amount, note, order_id, created_at FROM credit_ledger
           WHERE status = 'open' ORDER BY id DESC`
        )
        this.byCustomer = await select(
          `SELECT customer, COUNT(*) AS times, SUM(amount) AS total FROM credit_ledger
           WHERE status = 'open' GROUP BY customer ORDER BY total DESC`
        )
      } catch (e) {
        console.error('加载赊账失败', e)
      }
    },
    openAdd() {
      this.addName = ''
      this.addAmount = ''
      this.addNote = ''
      this.showAdd = true
    },
    async confirmAdd() {
      try {
        const amount = Number(this.addAmount)
        await transaction(buildCreditCreateSqls(this.addName, amount, this.addNote, null, Date.now()))
        showToast({ title: '已登记', icon: 'success' })
        this.showAdd = false
        this.load()
      } catch (e) {
        console.error('登记失败', e)
        showToast({ title: e.message || '登记失败', icon: 'none' })
      }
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
.sec-head { display: flex; justify-content: space-between; align-items: baseline; margin-bottom: 16rpx; }
.add-link { font-size: 26rpx; color: $color-coal; font-weight: 600; padding: 8rpx 0; transition: opacity 120ms ease; }
.add-link:active { opacity: 0.5; }
.list-card { padding: 8rpx 24rpx; }

.c-row { display: flex; align-items: center; gap: 20rpx; padding: 24rpx 0; font-size: 28rpx; }
.c-row + .c-row { border-top: 1rpx solid rgba(45, 45, 45, 0.08); }
.c-name { flex: 1; color: $color-ink; font-weight: 600; }
.c-sub { color: rgba(45, 45, 45, 0.5); font-size: 24rpx; }
.c-total { font-weight: 700; color: $color-coal; }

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

/* 底部半屏面板：遮罩/面板骨架样式已收敛到 App.vue 全局，此处仅保留页面特有 */
.sheet-input {
  margin-top: 20rpx; height: 88rpx; background: $color-bone; border-radius: $radius;
  padding: 0 24rpx; font-size: 30rpx; color: $color-ink;
}
.sheet-title { margin-bottom: 8rpx; }
</style>
