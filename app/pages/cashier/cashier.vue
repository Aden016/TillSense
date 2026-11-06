<template>
  <view class="page">
    <view class="masthead">
      <text class="masthead-title">收 银</text>
      <text class="masthead-sub">{{ today }}</text>
    </view>

    <button class="btn-ink scan-btn" @click="scan">扫 条 码</button>

    <view v-if="!cart.length" class="empty">扫条码加入商品</view>

    <view v-if="cart.length" class="cart-list">
      <view
        v-for="(item, idx) in cart" :key="item.barcode"
        class="cart-row fade-up" :class="{ over: item.qty > item.stock }"
        :style="{ animationDelay: `${idx * 30}ms` }"
      >
        <view class="info">
          <text class="name">{{ item.name }}</text>
          <text class="sub num">¥{{ fmt(item.price) }} × {{ item.qty }} = ¥{{ fmt(lineTotal(item)) }}</text>
          <text v-if="item.qty > item.stock" class="warn">库存仅 {{ item.stock }}</text>
        </view>
        <view class="ops">
          <view class="op btn-bone" @click="changeQty(item, -1)">−</view>
          <view class="op btn-bone" @click="changeQty(item, 1)">＋</view>
          <view class="op del" @click="removeItem(item)">删</view>
        </view>
      </view>
    </view>

    <view class="ledger">
      <text class="ledger-label">合计</text>
      <text class="ledger-num num">¥{{ fmt(totalYuan) }}</text>
    </view>

    <view class="footer-btns">
      <view class="btn-bone clear" @click="clearCart">清空</view>
      <view class="btn-ink settle" @click="settle">去 结 算</view>
    </view>
  </view>
</template>

<script>
import { select, esc, transaction } from '@/utils/db.js'
import { fmt, toCents, fromCents } from '@/utils/money.js'
import { findShortage, buildSettleSqls } from '@/utils/checkout.js'

export default {
  data() {
    return { cart: [], settling: false, today: '' }
  },
  onShow() {
    const d = new Date()
    this.today = `${d.getMonth() + 1}月${d.getDate()}日`
  },
  computed: {
    totalYuan() {
      return fromCents(this.cart.reduce((s, i) => s + toCents(i.price) * i.qty, 0))
    }
  },
  methods: {
    fmt,
    lineTotal(item) {
      return fromCents(toCents(item.price) * item.qty)
    },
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
          else this.cart.push({ id: p.id, barcode: p.barcode, name: p.name, price: p.price, cost: p.cost, stock: p.stock, qty: 1 })
        } else {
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
    async settle() {
      if (!this.cart.length) return
      // 结算时刻重查实时库存，刷新扫码时的快照（spec 6.2 第 1 步闭环）
      const ids = this.cart.map(i => i.id).join(',')
      try {
        const fresh = await select(`SELECT id, stock FROM products WHERE id IN (${ids})`)
        const stockOf = Object.fromEntries(fresh.map(r => [r.id, r.stock]))
        this.cart.forEach(i => { i.stock = stockOf[i.id] ?? 0 })
      } catch (e) {
        console.error('重查库存失败', e)
        uni.showToast({ title: '库存查询失败', icon: 'none' })
        return
      }
      // 库存二次校验（spec 6.2 第 1 步）——此时用的是实时值
      const shortage = findShortage(this.cart)
      if (shortage.length) {
        uni.showModal({
          title: '库存不足',
          content: shortage.map(i => `${i.name} 需${i.qty} 仅${i.stock}`).join('；'),
          showCancel: false
        })
        return
      }
      // 收款方式记账标记（spec：只记账不接支付）
      uni.showActionSheet({
        itemList: ['现金记账', '收款码记账'],
        success: res => this.doSettle(res.tapIndex === 0 ? 'cash' : 'qrcode')
      })
    },
    async doSettle(payType) {
      if (this.settling) return
      this.settling = true
      uni.showLoading({ title: '结算中', mask: true })
      try {
        const sqls = buildSettleSqls(this.cart, payType, Date.now())
        await transaction(sqls) // 失败整体回滚，购物车保留
        this.cart = []
        uni.showToast({ title: '已结算', icon: 'success' })
      } catch (e) {
        console.error('结算失败', e)
        uni.showToast({ title: '结算失败，已回滚', icon: 'none' })
      } finally {
        this.settling = false
        uni.hideLoading()
      }
    }
  }
}
</script>

<style lang="scss" scoped>
.scan-btn {
  width: 100%; height: 104rpx; line-height: 104rpx;
  font-size: 32rpx; margin-top: 24rpx; border-radius: 24rpx;
}
.cart-list {
  background: #fff; border-radius: $radius; box-shadow: $shadow;
  padding: 8rpx 24rpx; margin-top: 24rpx;
}
.cart-row {
  display: flex; justify-content: space-between; align-items: center;
  padding: 24rpx 0; border-bottom: $line;
}
.cart-row:last-child { border-bottom: none; }
.cart-row.over .name { text-decoration: underline; text-underline-offset: 6rpx; }
.info { display: flex; flex-direction: column; gap: 8rpx; }
.name { font-size: 30rpx; font-weight: 600; color: $color-ink; }
.sub { font-size: 24rpx; color: rgba(45, 45, 45, 0.55); }
.warn { font-size: 24rpx; color: $color-ink; text-decoration: underline; }
.ops { display: flex; gap: 12rpx; }
.op {
  width: 64rpx; height: 64rpx; line-height: 64rpx; text-align: center;
  font-size: 32rpx; border-radius: $radius;
}
.op.del { background: transparent; border: $line; color: rgba(45, 45, 45, 0.5); }
/* 合计条：白色卡片 */
.ledger {
  margin-top: 24rpx; background: #fff; border-radius: $radius; box-shadow: $shadow;
  padding: 28rpx 24rpx;
  display: flex; justify-content: space-between; align-items: center;
}
.ledger-label { font-size: 28rpx; color: rgba(45, 45, 45, 0.55); }
.ledger-num { font-size: 48rpx; font-weight: 700; color: $color-coal; }
.footer-btns { display: flex; gap: 20rpx; margin-top: 24rpx; }
.clear { flex: 1; height: 92rpx; line-height: 92rpx; text-align: center; font-size: 30rpx; }
.settle { flex: 2; height: 92rpx; line-height: 92rpx; text-align: center; font-size: 32rpx; }
.op, .clear, .settle { transition: transform 120ms ease; }
.op:active, .clear:active, .settle:active { transform: scale(0.97); }
</style>
