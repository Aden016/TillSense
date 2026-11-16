<template>
  <view class="page">
    <view class="masthead">
      <text class="masthead-title">订单记录</text>
    </view>

    <view v-if="!orders.length" class="empty">暂无订单</view>

    <view
      v-for="(o, idx) in orders" :key="o.id"
      class="card o-card fade-up" :style="{ animationDelay: `${idx * 20}ms` }"
    >
      <view class="o-head" hover-class="row-hover" :hover-stay-time="80" @click="toggle(o)">
        <view class="o-left">
          <text class="o-no num">订单 #{{ o.id }}</text>
          <text class="o-time">{{ fmtTime(o.created_at) }} · {{ payLabel(o.pay_type) }} · {{ o.line_count }} 种</text>
        </view>
        <view class="o-right">
          <text v-if="o.status === 'void'" class="tag void">已作废</text>
          <text v-else-if="o.status === 'refunded' || isFullyRefunded(o)" class="tag refunded">已退完</text>
          <text class="o-total num">¥{{ fmt(netTotal(o)) }}</text>
        </view>
      </view>

      <!-- 展开明细 -->
      <view v-if="expandedId === o.id" class="o-detail">
        <view v-if="loadingItems" class="empty">加载中…</view>
        <view v-else-if="!items.length" class="empty">暂无商品</view>
        <view v-for="it in items" :key="it.id" class="item-row">
          <text class="i-name">{{ it.name }}</text>
          <text class="i-qty num">×{{ displayQty(it, o) }} {{ unitLabel(it) }}</text>
          <text class="i-price num">¥{{ fmt(it.price) }}</text>
          <text v-if="isItemRefunded(it, o)" class="i-refunded">已退</text>
          <text
            v-if="o.status === 'ok' && remainingQty(it) > 0"
            class="i-refund"
            @click.stop="openItemRefund(it)"
          >退</text>
        </view>

        <view v-if="o.status === 'ok' && !isFullyRefunded(o)" class="o-actions">
          <view class="act-btn" @click="voidOrder(o)">作废</view>
          <view class="act-btn" @click="refundOrder(o)">整单退货</view>
        </view>
      </view>
    </view>

    <!-- 单商品退货：底部 sheet 输数量 -->
    <view v-if="refundTarget" class="mask" @click="refundTarget = null">
      <view class="sheet" @click.stop>
        <text class="sheet-title">{{ refundTarget.name }} · 退货</text>
        <text class="sheet-sub num">剩余可退 {{ remainingQty(refundTarget) }} {{ unitLabel(refundTarget) }} · 单价 ¥{{ fmt(refundTarget.price) }}</text>
        <input class="sheet-input num" type="digit" focus v-model="refundQty" placeholder="退货数量" />
        <text class="sheet-amount num">冲减 ¥{{ fmt(refundAmount) }}</text>
        <view class="sheet-btns">
          <view class="btn-bone" @click="refundTarget = null">取消</view>
          <view class="btn-ink" @click="confirmItemRefund">确认退货</view>
        </view>
      </view>
    </view>
    <pos-feedback />
  </view>
</template>

<script>
import { showModal, showToast } from '@/utils/feedback.js'
import { select, transaction } from '@/utils/db.js'
import { buildVoidSqls, buildRefundOrderSqls, buildItemRefundSqls } from '@/utils/refund.js'
import { buildCreditRefundSqls, buildCreditReduceSqls } from '@/utils/credit.js'
import { fmt } from '@/utils/money.js'

const PAY_LABELS = { cash: '现金', wechat: '微信', alipay: '支付宝', credit: '赊账' }

export default {
  data() {
    return {
      orders: [],
      expandedId: null,
      items: [],
      loadingItems: false,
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
          `SELECT o.*,
             IFNULL((SELECT SUM(amount) FROM refunds WHERE order_id = o.id), 0) AS refund_total,
             (SELECT COUNT(*) FROM order_items WHERE order_id = o.id) AS line_count,
             (SELECT COUNT(*) FROM order_items oi
              WHERE oi.order_id = o.id
                AND oi.qty > IFNULL((
                  SELECT SUM(r.qty) FROM refunds r
                  WHERE r.order_id = oi.order_id AND r.product_id = oi.product_id
                ), 0)) AS remaining_line_count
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
      await this.loadDetail(o.id)
    },
    async loadDetail(orderId) {
      this.loadingItems = true
      this.items = []
      try {
        // 明细带单位与累计退款数量：页面按剩余数量展示，并防止重复超退
        this.items = await select(
          `SELECT oi.*, p.unit_type, p.unit,
             IFNULL((
               SELECT SUM(r.qty) FROM refunds r
               WHERE r.order_id = oi.order_id AND r.product_id = oi.product_id
             ), 0) AS refunded_qty
           FROM order_items oi
           LEFT JOIN products p ON p.id = oi.product_id
           WHERE oi.order_id = ${orderId} ORDER BY oi.id`
        )
      } catch (e) {
        console.error('加载明细失败', e)
      } finally {
        this.loadingItems = false
      }
    },
    remainingQty(it) {
      return Math.max(0, (Number(it.qty) || 0) - (Number(it.refunded_qty) || 0))
    },
    displayQty(it, order) {
      const qty = order.status === 'refunded' ? 0 : this.remainingQty(it)
      return Math.round(qty * 1000) / 1000
    },
    isItemRefunded(it, order) {
      return order.status === 'refunded' || this.remainingQty(it) <= 1e-9
    },
    unitLabel(it) {
      return it.unit_type === 'weight' ? '斤' : (it.unit || '件')
    },
    refundTotal(o) {
      return Math.max(0, Number(o.refund_total) || 0)
    },
    netTotal(o) {
      if (o.status === 'refunded') return 0
      return Math.max(0, (Number(o.total) || 0) - this.refundTotal(o))
    },
    isFullyRefunded(o) {
      return o.status === 'refunded' || Number(o.remaining_line_count) === 0
    },
    voidOrder(o) {
      showModal({
        title: '作废订单',
        content: `订单 #${o.id} 将作废，商品回库存，报表不再计入`,
        success: async r => {
          if (!r.confirm) return
          try {
            const now = Date.now()
            const amount = this.netTotal(o)
            // 赊账单退款联动：冲减 open 欠款；已结清则补 refunds 行按现金流出扣减营业额
            const creditSqls = buildCreditRefundSqls(o, amount, Math.round(((o.cost_total || 0) * (o.total ? amount / o.total : 0)) * 100) / 100, now)
            await transaction([...buildVoidSqls(o, this.items, now), ...creditSqls])
            showToast({ title: '已作废', icon: 'success' })
            this.expandedId = null
            this.items = []
            this.load()
          } catch (e) {
            console.error('作废失败', e)
            showToast({ title: '作废失败', icon: 'none' })
          }
        }
      })
    },
    refundOrder(o) {
      const amount = this.netTotal(o)
      showModal({
        title: '整单退货',
        content: `订单 #${o.id} 剩余商品回库存，报表冲减 ¥${fmt(amount)}`,
        success: async r => {
          if (!r.confirm) return
          try {
            const now = Date.now()
            // 赊账单退款联动：同上（amount 已是剩余未退金额）
            const creditSqls = buildCreditRefundSqls(o, amount, Math.round(((o.cost_total || 0) * (o.total ? amount / o.total : 0)) * 100) / 100, now)
            await transaction([...buildRefundOrderSqls({ ...o, net_total: amount }, this.items, now), ...creditSqls])
            showToast({ title: '已退货', icon: 'success' })
            this.expandedId = null
            this.items = []
            this.load()
          } catch (e) {
            console.error('退货失败', e)
            showToast({ title: '退货失败', icon: 'none' })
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
        showToast({ title: '请输入退货数量', icon: 'none' })
        return
      }
      const order = this.orders.find(x => x.id === this.expandedId)
      const target = this.refundTarget
      showModal({
        title: '确认退货',
        content: `退 ${target.name} ×${qty}，冲减 ¥${fmt(this.refundAmount)}`,
        success: async r => {
          if (!r.confirm) return
          try {
            const now = Date.now()
            const sqls = [...buildItemRefundSqls(order, target, qty, now)]
            // 赊账单退款联动：单商品退冲减 open 欠款（已结清的退款由 buildItemRefundSqls 写入的 refunds 行经统计口径扣减）
            if (order.pay_type === 'credit') {
              sqls.push(...buildCreditReduceSqls(order.id, this.refundAmount, now))
            }
            await transaction(sqls)
            showToast({ title: '已退货', icon: 'success' })
            this.refundTarget = null
            // 重载明细与列表（库存/状态/剩余数量可能变化），保持当前订单展开
            await this.load()
            await this.loadDetail(order.id)
          } catch (e) {
            console.error('单商品退货失败', e)
            showToast({ title: e.message || '退货失败', icon: 'none' })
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
.o-time { font-size: 25rpx; color: rgba(45, 45, 45, 0.5); margin-top: 8rpx; }
.o-right { display: flex; align-items: center; gap: 12rpx; }
.o-total { font-size: 30rpx; font-weight: 700; color: $color-coal; }

/* 状态标签：低调底色，不作强调色 */
.tag { font-size: 25rpx; padding: 4rpx 12rpx; border-radius: 8rpx; background: rgba(45, 45, 45, 0.08); color: rgba(45, 45, 45, 0.6); }

.o-detail { margin-top: 20rpx; padding-top: 20rpx; border-top: $line; }
.item-row {
  display: flex; align-items: center; gap: 16rpx; padding: 16rpx 0;
  font-size: 30rpx; color: $color-ink;
}
.item-row + .item-row { border-top: 1rpx solid rgba(45, 45, 45, 0.06); }
.i-name { flex: 1; }
.i-qty { color: rgba(45, 45, 45, 0.55); }
.i-price { color: rgba(45, 45, 45, 0.75); }
.i-refund {
  padding: 6rpx 20rpx; border-radius: 999rpx;
  background: $color-bone; font-size: 25rpx; color: $color-coal; font-weight: 600;
  transition: transform 120ms $ease-standard, background-color 120ms ease;
  position: relative;
}
.i-refund::after { content: ''; position: absolute; inset: -20rpx; }
.i-refund:active { transform: scale(0.94); background: $press-bg; }
.i-refunded {
  padding: 6rpx 16rpx; border-radius: 999rpx;
  background: rgba(45, 45, 45, 0.06); font-size: 25rpx;
  color: rgba(45, 45, 45, 0.48); font-weight: 600;
}

.o-actions { display: flex; gap: 20rpx; margin-top: 20rpx; }
.act-btn {
  flex: 1; height: 76rpx; line-height: 76rpx; text-align: center;
  background: $color-bone; border-radius: $radius;
  font-size: 30rpx; font-weight: 600; color: $color-coal;
  transition: transform 120ms $ease-standard, background-color 120ms ease;
}
.act-btn:active { transform: scale(0.97); background: $press-bg; }

/* 底部半屏面板：遮罩/面板骨架样式已收敛到 App.vue 全局，此处仅保留页面特有 */
.sheet-input {
  margin-top: 24rpx; height: 96rpx; background: $color-bone; border-radius: $radius;
  padding: 0 24rpx; font-size: 41rpx; color: $color-ink; text-align: center;
}
.sheet-amount { font-size: 41rpx; font-weight: 700; color: $color-coal; text-align: center; margin-top: 20rpx; }
</style>
