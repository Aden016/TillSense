<template>
  <view class="page">
    <view class="masthead">
      <text class="masthead-title">挂 单</text>
      <text class="masthead-sub">暂存未结账的购物车 · 点击取回结算</text>
    </view>

    <view v-if="!holds.length" class="empty card">
      暂无挂单。结算页点“挂单”可把当前购物车暂存到这里。
    </view>

    <view v-else class="card list">
      <view
        v-for="(h, i) in holds" :key="h.id"
        class="hold-row"
        hover-class="row-hover" :hover-stay-time="80"
        @click="resume(h)"
        @longpress="remove(h)"
      >
        <view class="hold-icon"><uni-icons type="cart" size="20" color="#1D4ED8" /></view>
        <view class="hold-main">
          <view class="hold-title">{{ summaryOf(h) }}</view>
          <view class="hold-sub">{{ fmtTime(h.created_at) }} · 长按删除</view>
        </view>
        <text class="hold-amount">¥{{ fmt(h.total) }}</text>
      </view>
    </view>
    <pos-feedback />
  </view>
</template>

<script>
import { showModal, showToast } from '@/utils/feedback.js'
import { select, exec } from '@/utils/db.js'
import { fmt } from '@/utils/money.js'

export default {
  data() {
    return { holds: [] }
  },
  onShow() {
    this.load()
  },
  methods: {
    fmt,
    async load() {
      try {
        this.holds = await select('SELECT * FROM holds ORDER BY id DESC')
      } catch (e) {
        console.error('加载挂单失败', e)
      }
    },
    cartOf(h) {
      try {
        const arr = JSON.parse(h.cart)
        return Array.isArray(arr) ? arr : []
      } catch (e) {
        return []
      }
    },
    summaryOf(h) {
      const cart = this.cartOf(h)
      const qty = cart.reduce((s, i) => s + (Number(i.qty) || 0), 0)
      const names = cart.slice(0, 3).map(i => i.name).join('、')
      return `${qty} 件 · ${names}${cart.length > 3 ? ' 等' : ''}`
    },
    fmtTime(ts) {
      if (!ts) return ''
      const d = new Date(ts)
      const p = n => String(n).padStart(2, '0')
      return `${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`
    },
    /** 取单：写回购物车存储并直达结算页，同时删除该挂单避免重复取 */
    async resume(h) {
      const cart = this.cartOf(h)
      if (!cart.length) {
        showToast({ title: '挂单数据已损坏', icon: 'none' })
        return
      }
      try {
        await exec(`DELETE FROM holds WHERE id = ${h.id}`)
        uni.setStorageSync('ts_checkout_cart', JSON.stringify({ cart, createdAt: Date.now() }))
        uni.redirectTo({ url: '/pages/checkout/checkout' })
      } catch (e) {
        console.error('取单失败', e)
        showToast({ title: '取单失败', icon: 'none' })
      }
    },
    remove(h) {
      showModal({
        title: '删除挂单',
        content: '删除后购物车无法恢复，确认？',
        success: async r => {
          if (!r.confirm) return
          try {
            await exec(`DELETE FROM holds WHERE id = ${h.id}`)
            this.load()
          } catch (e) {
            console.error('删除挂单失败', e)
          }
        }
      })
    }
  }
}
</script>

<style lang="scss" scoped>
.empty { padding: 60rpx 30rpx; text-align: center; font-size: 26rpx; color: $c-ink-400; line-height: 1.6; }
.list { padding: 8rpx 24rpx; }
.hold-row { display: flex; align-items: center; gap: 20rpx; padding: 24rpx 0; border-bottom: $line; }
.hold-row:last-child { border-bottom: none; }
.hold-icon { width: 72rpx; height: 72rpx; border-radius: $radius; background: $c-primary-50; display: flex; align-items: center; justify-content: center; flex-shrink: 0; }
.hold-main { flex: 1; min-width: 0; }
.hold-title { font-size: 28rpx; font-weight: 600; color: $c-ink-900; }
.hold-sub { font-size: 22rpx; color: $c-ink-400; margin-top: 4rpx; }
.hold-amount { font-size: 30rpx; font-weight: 700; color: $c-ink-900; flex-shrink: 0; }
</style>
