<template>
  <view class="page">
    <view class="masthead">
      <text class="masthead-title">预约订货</text>
      <text class="masthead-sub">顾客要的商品没货，登记到货提醒</text>
    </view>

    <!-- 登记 -->
    <view class="card form">
      <view class="f-row">
        <text class="f-label">商品 *</text>
        <input class="f-input" v-model="form.productName" placeholder="商品名称（必填）" />
      </view>
      <view class="f-row">
        <text class="f-label">客户</text>
        <input class="f-input" v-model="form.customer" placeholder="选填" />
      </view>
      <view class="f-row">
        <text class="f-label">电话</text>
        <input class="f-input num" type="number" v-model="form.phone" placeholder="选填" />
      </view>
      <view class="f-row">
        <text class="f-label">数量</text>
        <input class="f-input num" type="digit" v-model="form.qty" placeholder="1" />
      </view>
      <view class="f-row">
        <text class="f-label">备注</text>
        <input class="f-input" v-model="form.note" placeholder="如：周五来拿" />
      </view>
      <view class="btn-ink f-submit" @click="submit">登记预约</view>
    </view>

    <!-- 待到货列表 -->
    <view class="section">
      <text class="sec-title">待到货（{{ rows.length }}）</text>
      <view v-if="rows.length" class="card list-card">
        <view v-for="r in rows" :key="r.id" class="r-row">
          <view class="r-left">
            <text class="r-name">{{ r.product_name }} ×{{ r.qty }}</text>
            <text class="r-sub">
              {{ r.customer || '未留名' }}<text v-if="r.phone" class="num"> · {{ r.phone }}</text><text v-if="r.note"> · {{ r.note }}</text>
            </text>
            <text class="r-time">{{ fmtTime(r.created_at) }}</text>
          </view>
          <text class="r-done" @click="markDone(r)">已到货</text>
        </view>
      </view>
      <text v-else class="empty">暂无预约</text>
    </view>
    <pos-feedback />
  </view>
</template>

<script>
import { showModal, showToast } from '@/utils/feedback.js'
import { select, transaction } from '@/utils/db.js'
import { buildReservationCreateSqls, buildReservationDoneSqls } from '@/utils/reservation.js'

export default {
  data() {
    return {
      rows: [],
      form: { productName: '', customer: '', phone: '', qty: '', note: '' }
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
      return `${d.getMonth() + 1}-${p(d.getDate())}`
    },
    async load() {
      try {
        this.rows = await select(
          `SELECT id, customer, phone, product_name, qty, note, created_at FROM reservations
           WHERE status = 'open' ORDER BY id DESC`
        )
      } catch (e) {
        console.error('加载预约失败', e)
      }
    },
    async submit() {
      try {
        await transaction(buildReservationCreateSqls(this.form, Date.now()))
        showToast({ title: '已登记', icon: 'success' })
        this.form = { productName: '', customer: '', phone: '', qty: '', note: '' }
        this.load()
      } catch (e) {
        console.error('登记预约失败', e)
        showToast({ title: e.message || '登记失败', icon: 'none' })
      }
    },
    markDone(r) {
      showModal({
        title: '到货确认',
        content: `${r.product_name} ×${r.qty} 已到货？`,
        success: async m => {
          if (!m.confirm) return
          try {
            await transaction(buildReservationDoneSqls(r.id, Date.now()))
            showToast({ title: '已完成', icon: 'success' })
            this.load()
          } catch (e) {
            console.error('到货标记失败', e)
            showToast({ title: '操作失败', icon: 'none' })
          }
        }
      })
    }
  }
}
</script>

<style lang="scss" scoped>
.section { margin-top: 32rpx; }
.sec-title { display: block; margin-bottom: 16rpx; font-size: 28rpx; font-weight: 600; color: $color-ink; }
.list-card { padding: 8rpx 24rpx; }

.form { padding: 28rpx 24rpx; }
.f-row { display: flex; align-items: center; gap: 24rpx; }
.f-row + .f-row { margin-top: 20rpx; }
.f-label { width: 120rpx; font-size: 26rpx; color: rgba(45, 45, 45, 0.6); }
.f-input {
  flex: 1; height: 80rpx; background: $color-bone; border-radius: $radius;
  padding: 0 20rpx; font-size: 28rpx; color: $color-ink;
}
.f-submit { margin-top: 28rpx; height: 88rpx; line-height: 88rpx; text-align: center; font-size: 30rpx; }

.r-row { display: flex; align-items: center; gap: 16rpx; padding: 20rpx 0; }
.r-row + .r-row { border-top: 1rpx solid rgba(45, 45, 45, 0.06); }
.r-left { flex: 1; display: flex; flex-direction: column; }
.r-name { font-size: 28rpx; color: $color-ink; font-weight: 600; }
.r-sub { font-size: 24rpx; color: rgba(45, 45, 45, 0.55); margin-top: 4rpx; }
.r-time { font-size: 22rpx; color: rgba(45, 45, 45, 0.4); margin-top: 4rpx; }
.r-done {
  padding: 8rpx 24rpx; border-radius: 999rpx;
  background: $color-bone; font-size: 24rpx; color: $color-coal; font-weight: 600;
  transition: transform 120ms $ease-standard, background-color 120ms ease;
}
.r-done:active { transform: scale(0.94); background: $press-bg; }
</style>
