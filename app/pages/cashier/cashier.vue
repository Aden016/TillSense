<template>
  <view class="page">
    <button type="primary" size="default" @click="scan">扫 码</button>

    <view v-if="!cart.length" class="empty">扫条码加入商品</view>

    <view v-for="item in cart" :key="item.barcode" class="row" :class="{ over: item.qty > item.stock }">
      <view class="info">
        <text class="name">{{ item.name }}</text>
        <text class="sub">¥{{ fmt(item.price) }} × {{ item.qty }} = ¥{{ fmt(item.price * item.qty) }}</text>
        <text v-if="item.qty > item.stock" class="warn">库存仅 {{ item.stock }}</text>
      </view>
      <view class="ops">
        <button size="mini" @click="changeQty(item, -1)">−</button>
        <button size="mini" @click="changeQty(item, 1)">＋</button>
        <button size="mini" type="warn" @click="removeItem(item)">删</button>
      </view>
    </view>

    <view class="footer">
      <text class="total">合计 ¥{{ fmt(totalYuan) }}</text>
      <view class="footer-btns">
        <button size="mini" @click="clearCart">清空</button>
        <button type="primary" size="mini" @click="settle">去结算</button>
      </view>
    </view>
  </view>
</template>

<script>
import { select, esc } from '@/utils/db.js'
import { fmt, toCents } from '@/utils/money.js'

export default {
  data() {
    return { cart: [] }
  },
  computed: {
    // 分为单位累加，避免浮点误差
    totalYuan() {
      return fromCents(this.cart.reduce((s, i) => s + toCents(i.price) * i.qty, 0))
    }
  },
  methods: {
    fmt,
    scan() {
      uni.scanCode({
        success: res => this.handleBarcode(res.result),
        fail: () => {} // 用户取消/识别失败：静默返回
      })
    },
    async handleBarcode(barcode) {
      try {
        const rows = await select(
          `SELECT * FROM products WHERE barcode = ${esc(barcode)} AND is_active = 1`
        )
        if (rows.length) {
          const p = rows[0]
          const item = this.cart.find(i => i.barcode === p.barcode)
          if (item) item.qty++
          else this.cart.push({ id: p.id, barcode: p.barcode, name: p.name, price: p.price, stock: p.stock, qty: 1 })
        } else {
          // 未知条码：现场建档，预填条码号
          uni.navigateTo({ url: `/pages/products/edit?barcode=${encodeURIComponent(barcode)}` })
        }
      } catch (e) {
        console.error('查商品失败', e)
        uni.showToast({ title: '查询失败', icon: 'none' })
      }
    },
    changeQty(item, d) {
      item.qty += d
      if (item.qty <= 0) this.removeItem(item)
    },
    removeItem(item) {
      this.cart = this.cart.filter(i => i.barcode !== item.barcode)
    },
    clearCart() {
      this.cart = []
    },
    settle() {
      // TODO 结算事务：校验库存 → 写 orders/order_items → 批量扣库存 → 清空购物车
      // 参考设计文档 6.2，建议包在 db.js 的事务封装里
      uni.showToast({ title: '结算逻辑待实现', icon: 'none' })
    }
  }
}
</script>

<style scoped>
.empty { color: #999; text-align: center; padding: 60rpx 0; }
.row { background: #fff; border-radius: 12rpx; padding: 20rpx; margin-top: 16rpx; display: flex; justify-content: space-between; align-items: center; }
.row.over { border: 1rpx solid #e64340; }
.info { display: flex; flex-direction: column; gap: 6rpx; }
.name { font-size: 30rpx; font-weight: 600; }
.sub { font-size: 24rpx; color: #666; }
.warn { font-size: 24rpx; color: #e64340; }
.ops { display: flex; gap: 10rpx; }
.footer { margin-top: 32rpx; display: flex; justify-content: space-between; align-items: center; background: #fff; border-radius: 12rpx; padding: 20rpx; }
.total { font-size: 34rpx; font-weight: 700; color: #e64340; }
.footer-btns { display: flex; gap: 16rpx; align-items: center; }
</style>
