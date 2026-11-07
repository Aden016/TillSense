<template>
  <view class="page">
    <view class="masthead">
      <text class="masthead-title">订单记录</text>
      <text class="masthead-sub">最近 {{ orders.length }} 单 · 点单展开明细</text>
    </view>

    <view v-if="!orders.length" class="empty">暂无订单</view>

    <view
      v-for="(o, idx) in orders" :key="o.id"
      class="card o-card fade-up" :style="{ animationDelay: `${idx * 20}ms` }"
    >
      <view class="o-head" @click="toggle(o)">
        <view class="o-left">
          <text class="o-no num">订单 #{{ o.id }}</text>
          <text class="o-time">{{ fmtTime(o.created_at) }} · {{ payLabel(o.pay_type) }} · {{ o.line_count }} 种</text>
        </view>
        <view class="o-right">
          <text v-if="o.status === 'void'" class="tag void">已作废</text>
          <text v-else-if="o.status === 'refunded'" class="tag refunded">已整单退</text>
          <text class="o-total num">¥{{ fmt(o.total) }}</text>
        </view>
      </view>

      <!-- 展开明细 -->
      <view v-if="expandedId === o.id" class="o-detail">
        <view v-if="!items.length" class="empty">加载中…</view>
        <view v-for="it in items" :key="it.id" class="item-row">
          <view class="i-main">
            <text class="i-name">{{ it.name }}</text>
            <text v-if="it.refunded_qty > 0" class="i-refunded num">
              已退 {{ fmtQty(it.refunded_qty) }} · 可退 {{ fmtQty(remainingOf(it)) }}
            </text>
          </view>
          <text class="i-qty num">×{{ it.qty }}</text>
          <text class="i-price num">¥{{ fmt(it.price) }}</text>
          <text
            v-if="o.status === 'ok' && remainingOf(it) > 0"
            class="i-refund"
            @click.stop="openItemRefund(it)"
          >退</text>
        </view>

        <view v-if="o.status === 'ok'" class="o-actions">
          <view class="act-btn" @click="voidOrder(o)">作废</view>
          <view class="act-btn" @click="refundOrder(o)">整单退货</view>
        </view>
      </view>
    </view>

    <!-- 单商品退货：底部 sheet 输数量 -->
    <view v-if="refundTarget" class="mask" @click="refundTarget = null">
      <view class="sheet" @click.stop>
        <text class="sheet-title">{{ refundTarget.name }} · 退货</text>
        <text class="sheet-sub num">购买 {{ refundTarget.qty }} {{ refundTarget.unit_type === 'weight' ? '斤' : '件' }} · 单价 ¥{{ fmt(refundTarget.price) }}</text>
        <input class="sheet-input num" type="digit" focus v-model="refundQty" placeholder="退货数量" />
        <text class="sheet-amount num">冲减 ¥{{ fmt(refundAmount) }}</text>
        <view class="sheet-btns">
          <view class="btn-bone" @click="refundTarget = null">取消</view>
          <view class="btn-ink" @click="confirmItemRefund">确认退货</view>
        </view>
      </view>
    </view>
  </view>
</template>

<script>
import { select, transaction } from '@/utils/db.js'
import { buildVoidSqls, buildRefundOrderSqls, buildItemRefundSqls } from '@/utils/refund.js'
import { fmt } from '@/utils/money.js'

const PAY_LABELS = { cash: '现金', wechat: '微信', alipay: '支付宝', credit: '赊账' }

export default {
  data() {
    return {
      orders: [],
      expandedId: null,
      items: [],
      refundTarget: null,
      refundQty: ''
    }
  },
  computed: {
    /** 单商品退货冲减金额 = 单价 × 退货数量 */
    refundAmount() {
      return (Number(this.refundTarget && this.refundTarget.price) || 0) * (Number(this.refundQty) || 0)
    }
  },
  onShow() {
    this.load()
  },
  methods: {
    fmt,
    fmtQty(v) {
      return Number(v || 0).toFixed(3).replace(/\.?0+$/, '')
    },
    remainingOf(item) {
      return Math.max(0, Math.round(((Number(item.qty) || 0) - (Number(item.refunded_qty) || 0)) * 1000) / 1000)
    },
    payLabel(t) {
      return PAY_LABELS[t] || t || '现金'
    },
    fmtTime(ts) {
      if (!ts) return ''
      const d = new Date(ts)
      const p = n => String(n).padStart(2, '0')
      return `${d.getMonth() + 1}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`
    },
    async load() {
      try {
        this.orders = await select(
          `SELECT o.*, (SELECT COUNT(*) FROM order_items WHERE order_id = o.id) AS line_count
           FROM orders o ORDER BY o.id DESC LIMIT 100`
        )
      } catch (e) {
        console.error('加载订单失败', e)
      }
    },
    async toggle(o) {
      if (this.expandedId === o.id) {
        this.expandedId = null
        this.items = []
        return
      }
      this.expandedId = o.id
      this.items = []
      try {
        this.items = await this.loadOrderItems(o.id)
      } catch (e) {
        console.error('加载明细失败', e)
      }
    },
    async loadOrderItems(orderId) {
      return select(
        `SELECT oi.*, p.unit_type,
           COALESCE((
             SELECT SUM(r.qty) FROM refunds r
             WHERE r.order_item_id = oi.id
                OR (r.order_item_id IS NULL AND r.order_id = oi.order_id AND r.product_id = oi.product_id)
           ), 0) AS refunded_qty
         FROM order_items oi
         LEFT JOIN products p ON p.id = oi.product_id
         WHERE oi.order_id = ${orderId} ORDER BY oi.id`
      )
    },
    voidOrder(o) {
      uni.showModal({
        title: '作废订单',
        content: `订单 #${o.id} 将作废，未退商品回库存，报表不再计入`,
        success: async r => {
          if (!r.confirm) return
          try {
            const freshItems = await this.loadOrderItems(o.id)
            await transaction(buildVoidSqls(o, freshItems, Date.now()))
            uni.showToast({ title: '已作废', icon: 'success' })
            this.expandedId = null
            this.items = []
            this.load()
          } catch (e) {
            console.error('作废失败', e)
            uni.showToast({ title: '作废失败', icon: 'none' })
          }
        }
      })
    },
    refundOrder(o) {
      uni.showModal({
        title: '整单退货',
        content: `订单 #${o.id} 未退商品回库存，整单冲减 ¥${fmt(o.total)}`,
        success: async r => {
          if (!r.confirm) return
          try {
            const freshItems = await this.loadOrderItems(o.id)
            await transaction(buildRefundOrderSqls(o, freshItems, Date.now()))
            uni.showToast({ title: '已退货', icon: 'success' })
            this.expandedId = null
            this.items = []
            this.load()
          } catch (e) {
            console.error('退货失败', e)
            uni.showToast({ title: '退货失败', icon: 'none' })
          }
        }
      })
    },
    openItemRefund(it) {
      this.refundQty = ''
      this.refundTarget = it
    },
    confirmItemRefund() {
      const qty = Number(this.refundQty)
      if (!(qty > 0)) {
        uni.showToast({ title: '请输入退货数量', icon: 'none' })
        return
      }
      if (qty > this.remainingOf(this.refundTarget)) {
        uni.showToast({ title: `最多还可退 ${this.fmtQty(this.remainingOf(this.refundTarget))}`, icon: 'none' })
        return
      }
      const order = this.orders.find(x => x.id === this.expandedId)
      const target = this.refundTarget
      uni.showModal({
        title: '确认退货',
        content: `退 ${target.name} ×${qty}，冲减 ¥${fmt(this.refundAmount)}`,
        success: async r => {
          if (!r.confirm) return
          if (this._refunding) return
          this._refunding = true
          try {
            const freshItems = await this.loadOrderItems(order.id)
            const freshTarget = freshItems.find(it => it.id === target.id)
            if (!freshTarget) throw new Error('订单明细不存在')
            const remaining = this.remainingOf(freshTarget)
            if (qty > remaining) {
              throw new Error(`退货数量超过可退数量（剩余 ${this.fmtQty(remaining)}）`)
            }
            const willComplete = freshItems.every(it => {
              const refunded = Number(it.refunded_qty) || 0
              const thisRefund = it.id === freshTarget.id ? qty : 0
              return refunded + thisRefund >= (Number(it.qty) || 0) - 0.0005
            })
            await transaction(buildItemRefundSqls(order, freshTarget, qty, Date.now(), {
              refundedQty: Number(freshTarget.refunded_qty) || 0,
              markOrderRefunded: willComplete
            }))
            uni.showToast({ title: '已退货', icon: 'success' })
            this.refundTarget = null
            // 重载明细与列表（库存/状态可能变化）
            await this.load()
            const updated = this.orders.find(x => x.id === order.id)
            if (updated && updated.status === 'ok') {
              this.expandedId = null
              await this.toggle(updated)
            } else {
              this.expandedId = null
              this.items = []
            }
          } catch (e) {
            console.error('单商品退货失败', e)
            uni.showToast({ title: e.message || '退货失败', icon: 'none' })
          } finally {
            this._refunding = false
          }
        }
      })
    }
  }
}
</script>

<style lang="scss" scoped>
.o-card { padding: 24rpx; }
.o-head { display: flex; justify-content: space-between; align-items: center; }
.o-left { display: flex; flex-direction: column; }
.o-no { font-size: 30rpx; font-weight: 600; color: $color-ink; }
.o-time { font-size: 24rpx; color: rgba(45, 45, 45, 0.5); margin-top: 8rpx; }
.o-right { display: flex; align-items: center; gap: 12rpx; }
.o-total { font-size: 32rpx; font-weight: 700; color: $color-coal; }

/* 状态标签：低调底色，不作强调色 */
.tag { font-size: 20rpx; padding: 4rpx 12rpx; border-radius: 8rpx; background: rgba(45, 45, 45, 0.08); color: rgba(45, 45, 45, 0.6); }

.o-detail { margin-top: 20rpx; padding-top: 20rpx; border-top: $line; }
.item-row {
  display: flex; align-items: center; gap: 16rpx; padding: 16rpx 0;
  font-size: 28rpx; color: $color-ink;
}
.item-row + .item-row { border-top: 1rpx solid rgba(45, 45, 45, 0.06); }
.i-name { flex: 1; }
.i-main { flex: 1; display: flex; flex-direction: column; gap: 4rpx; }
.i-refunded { font-size: 22rpx; color: rgba(45, 45, 45, 0.45); }
.i-qty { color: rgba(45, 45, 45, 0.55); }
.i-price { color: rgba(45, 45, 45, 0.75); }
.i-refund {
  padding: 6rpx 20rpx; border-radius: 999rpx;
  background: $color-bone; font-size: 24rpx; color: $color-coal; font-weight: 600;
}

.o-actions { display: flex; gap: 20rpx; margin-top: 20rpx; }
.act-btn {
  flex: 1; height: 76rpx; line-height: 76rpx; text-align: center;
  background: $color-bone; border-radius: $radius;
  font-size: 28rpx; font-weight: 600; color: $color-coal;
}

/* 底部半屏面板（与 cashier 同款） */
.mask {
  position: fixed; left: 0; right: 0; top: 0; bottom: 0;
  background: rgba(13, 13, 13, 0.45); z-index: 100;
  display: flex; flex-direction: column; justify-content: flex-end;
}
.sheet {
  background: #fff; border-radius: 32rpx 32rpx 0 0;
  padding: 40rpx;
  padding-bottom: calc(40rpx + env(safe-area-inset-bottom));
  display: flex; flex-direction: column;
}
.sheet-title { font-size: 34rpx; font-weight: 700; color: $color-ink; }
.sheet-sub { font-size: 24rpx; color: rgba(45, 45, 45, 0.55); margin-top: 12rpx; }
.sheet-input {
  margin-top: 24rpx; height: 96rpx; background: $color-bone; border-radius: $radius;
  padding: 0 24rpx; font-size: 40rpx; color: $color-ink; text-align: center;
}
.sheet-amount { font-size: 40rpx; font-weight: 700; color: $color-coal; text-align: center; margin-top: 20rpx; }
.sheet-btns { display: flex; gap: 20rpx; margin-top: 32rpx; }
.sheet-btns .btn-ink, .sheet-btns .btn-bone { flex: 1; height: 92rpx; line-height: 92rpx; text-align: center; font-size: 30rpx; }
</style>
