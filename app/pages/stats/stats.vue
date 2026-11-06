<template>
  <view class="page">
    <view class="masthead">
      <text class="masthead-title">统 计</text>
      <text class="masthead-sub">{{ range }} · 数据截至 {{ today }}</text>
    </view>

    <!-- 订单记录入口（批次 B：退货/作废） -->
    <view class="card orders-entry" @click="goOrders">
      <text class="oe-text">订单记录 · 退货 / 作废</text>
      <text class="oe-arrow">›</text>
    </view>

    <view class="tabs">
      <text
        v-for="t in tabs" :key="t"
        class="tab" :class="{ active: range === t }"
        @click="range = t"
      >{{ t }}</text>
    </view>

    <!-- 指标卡片网格：2 列 -->
    <view class="metric-grid">
      <view class="card metric">
        <text class="m-label">销售额</text>
        <text class="m-num num">¥{{ fmt(summary.sales) }}</text>
      </view>
      <view class="card metric">
        <text class="m-label">毛利</text>
        <text class="m-num num" :class="{ neg: summary.profit < 0 }">¥{{ fmt(summary.profit) }}</text>
      </view>
      <view class="card metric">
        <text class="m-label">订单数</text>
        <text class="m-sub num">{{ summary.orderCount }}</text>
      </view>
      <view class="card metric">
        <text class="m-label">销售件数</text>
        <text class="m-sub num">{{ summary.itemCount }}</text>
      </view>
      <view class="card metric">
        <text class="m-label">客单价</text>
        <text class="m-sub num">¥{{ fmt(ticket.avgPrice) }}</text>
      </view>
      <view class="card metric">
        <text class="m-label">连带率（件/单）</text>
        <text class="m-sub num">{{ ticket.itemsPerOrder }}</text>
      </view>
    </view>

    <!-- 支付方式汇总（窗口内有订单才显示） -->
    <view v-if="payRows.length" class="section">
      <text class="sec-title">支付方式</text>
      <view class="card list-card">
        <view v-for="p in payRows" :key="p.payType" class="pay-row">
          <text class="pay-name">{{ payLabel(p.payType) }}</text>
          <text class="pay-sub num">{{ p.count }} 单</text>
          <text class="pay-total num">¥{{ fmt(p.total) }}</text>
        </view>
      </view>
    </view>

    <view class="section">
      <text class="sec-title">畅销榜 TOP5</text>
      <view v-if="top.length" class="card list-card">
        <view v-for="(t, i) in top" :key="t[0]" class="rank fade-up" :style="{ animationDelay: `${i * 30}ms` }">
          <text class="rank-no num">{{ i + 1 }}</text>
          <text class="rank-name">{{ nameOf(t[0]) }}</text>
          <text class="rank-qty num">{{ t[1] }} 件</text>
        </view>
      </view>
      <text v-if="!top.length" class="empty">暂无销售数据</text>
    </view>

    <view class="section">
      <text class="sec-title">商品毛利排行</text>
      <view v-if="profitRank.length" class="card list-card">
        <view v-for="(r, i) in profitRank" :key="r.productId" class="rank fade-up" :style="{ animationDelay: `${i * 30}ms` }">
          <text class="rank-no num">{{ i + 1 }}</text>
          <text class="rank-name">{{ r.name }}</text>
          <text class="rank-qty num">{{ r.qty }} 件 · 毛利 ¥{{ fmt(r.profit) }} · {{ (r.margin * 100).toFixed(1) }}%</text>
        </view>
      </view>
      <text v-if="!profitRank.length" class="empty">暂无销售数据</text>
    </view>

    <!-- 卖得多但不赚钱（有才显示，避免噪音） -->
    <view v-if="lossMakers.length" class="section">
      <text class="sec-title">卖得多但不赚钱（检查进价/定价）</text>
      <view class="card list-card">
        <text v-for="r in lossMakers" :key="r.productId" class="slow">{{ r.name }} · {{ r.qty }} 件毛利 ¥{{ fmt(r.profit) }}</text>
      </view>
    </view>

    <!-- 保本营业额参考（功能 20）：需在设置里填每日固定开支 -->
    <view class="section">
      <text class="sec-title">保本参考</text>
      <view class="card" @click="editFixedCost">
        <view v-if="fixedCost > 0 && breakEven != null" class="be-row">
          <text class="be-text">按平均毛利率，今日需营业额 <text class="num be-num">¥{{ fmt(breakEven) }}</text> 才保本</text>
          <text v-if="summary.sales >= breakEven" class="be-ok">已达保本 ✓</text>
          <text v-else class="be-hint num">还差 ¥{{ fmt(breakEven - summary.sales) }}</text>
        </view>
        <view v-else-if="fixedCost > 0" class="be-row">
          <text class="be-text">固定开支 ¥{{ fmt(fixedCost) }}/日 · 当前窗口暂无毛利数据，暂不能估算保本额</text>
        </view>
        <view v-else class="be-row">
          <text class="be-text">设置每日固定开支（房租/水电摊到每天），估算每天卖多少才保本</text>
          <text class="be-arrow">›</text>
        </view>
      </view>
      <view class="card sim-entry" @click="goSimulator">
        <text class="se-text">利润计算器 · 算毛利率和保本销量</text>
        <text class="be-arrow">›</text>
      </view>
    </view>

    <view class="section">
      <text class="sec-title">滞销参考（{{ range }}无销量）</text>
      <view v-if="slow.length" class="card list-card">
        <text v-for="p in slow" :key="p.id" class="slow">{{ p.name }}</text>
      </view>
      <text v-if="!slow.length" class="empty">全部商品近期都有销量</text>
    </view>
  </view>
</template>

<script>
import { select, esc, transaction } from '@/utils/db.js'
import { summarize, topSellers, slowMovers, rangeSince, avgTicket, payBreakdown, profitRanking, pickLossMakers, breakEvenSales } from '@/utils/stats.js'
import { fmt } from '@/utils/money.js'

const PAY_LABELS = { cash: '现金', wechat: '微信', alipay: '支付宝', credit: '赊账' }

export default {
  data() {
    return {
      range: '今日',
      tabs: ['今日', '本周', '本月', '近7日', '近30日'],
      orders: [], items: [], refunds: [], top: [], slow: [], productNames: {},
      fixedCost: 0,
      today: ''
    }
  },
  computed: {
    summary() {
      return summarize(this.orders, this.refunds)
    },
    ticket() {
      return avgTicket(this.orders)
    },
    payRows() {
      return payBreakdown(this.orders)
    },
    profitRank() {
      return profitRanking(this.items).slice(0, 5)
    },
    lossMakers() {
      return pickLossMakers(profitRanking(this.items))
    },
    breakEven() {
      return breakEvenSales(this.fixedCost, this.summary.sales, this.summary.profit)
    }
  },
  watch: {
    range() { this.load() }
  },
  onShow() {
    const d = new Date()
    this.today = `${d.getMonth() + 1}月${d.getDate()}日`
    this.load()
  },
  methods: {
    fmt,
    payLabel(t) {
      return PAY_LABELS[t] || t || '现金'
    },
    goOrders() {
      uni.navigateTo({ url: '/pages/orders/orders' })
    },
    goSimulator() {
      uni.navigateTo({ url: '/pages/tools/simulator' })
    },
    editFixedCost() {
      uni.showModal({
        title: '每日固定开支',
        content: '房租/水电等摊到每天的总和（元）',
        editable: true,
        placeholderText: String(this.fixedCost || ''),
        success: async r => {
          if (!r.confirm) return
          const v = Number(r.content)
          if (!(v >= 0)) {
            uni.showToast({ title: '请输入有效金额', icon: 'none' })
            return
          }
          try {
            await transaction([
              `INSERT OR REPLACE INTO settings (key, value) VALUES ('fixed_cost', ${esc(String(v))})`
            ])
            this.fixedCost = v
            uni.showToast({ title: '已保存', icon: 'success' })
          } catch (e) {
            console.error('保存固定开支失败', e)
            uni.showToast({ title: '保存失败', icon: 'none' })
          }
        }
      })
    },
    nameOf(id) {
      return this.productNames[id] || `#${id}`
    },
    async load() {
      const seq = (this._loadSeq = (this._loadSeq + 1) || 1)
      try {
        // 每日固定开支设置（功能 20）
        const settingRows = await select(`SELECT value FROM settings WHERE key = 'fixed_cost'`)
        const fc = Number(settingRows.length && settingRows[0].value)
        this.fixedCost = Number.isFinite(fc) && fc > 0 ? fc : 0
        const since = rangeSince(this.range)
        // 窗口内订单 + 明细（批次 B：作废/整单退订单不计入统计）
        const orders = await select(`SELECT * FROM orders WHERE created_at >= ${since} AND status = 'ok' ORDER BY id DESC`)
        const items = await select(`SELECT * FROM order_items WHERE order_id IN (SELECT id FROM orders WHERE created_at >= ${since} AND status = 'ok')`)
        // 单商品退货冲减（refunds 表）
        const refunds = await select(`SELECT amount, cost FROM refunds WHERE created_at >= ${since}`)
        // 明细行补 product_id→name 映射用全量商品
        const products = await select('SELECT id, name, is_active FROM products')
        if (seq !== this._loadSeq) return   // 已被更新的切换作废
        this.orders = orders
        this.items = items
        this.refunds = refunds
        const nameMap = {}
        products.forEach(p => { nameMap[p.id] = p.name })
        this.productNames = nameMap
        this.top = topSellers(items, 5)
        this.slow = slowMovers(items, products)
      } catch (e) {
        console.error('统计加载失败', e)
      }
    }
  }
}
</script>

<style lang="scss" scoped>
/* 订单记录入口卡 */
.orders-entry { display: flex; justify-content: space-between; align-items: center; }
.oe-text { font-size: 28rpx; font-weight: 600; color: $color-ink; }
.oe-arrow { font-size: 36rpx; color: rgba(45, 45, 45, 0.35); }

/* 时间范围切换：白卡胶囊按钮组（按压反馈见 spec 4.0 触控规则） */
.tabs {
  display: flex; gap: 16rpx; margin-top: 24rpx;
}
.tab {
  padding: 16rpx 32rpx; border-radius: 999rpx;
  background: #FFFFFF; box-shadow: $shadow;
  font-size: 28rpx; color: rgba(45, 45, 45, 0.6);
  transition: transform 120ms ease;

  &:active { transform: scale(0.97); }
}
.tab.active { background: $color-coal; color: #FFFFFF; font-weight: 600; }

/* 指标卡网格：2 列独立小卡 */
.metric-grid {
  display: flex; flex-wrap: wrap; gap: 20rpx; margin-top: 32rpx;
}
.metric { flex: 1 1 calc(50% - 20rpx); box-sizing: border-box; }
.m-label { display: block; font-size: 26rpx; color: rgba(45, 45, 45, 0.55); }
.m-num { display: block; margin-top: 12rpx; font-size: 40rpx; font-weight: 700; color: $color-coal; }
.m-num.neg { text-decoration: underline; } /* 负毛利强调（spec 4.0）：加粗已有，叠加下划线，不引入红色 */
.m-sub { display: block; margin-top: 12rpx; font-size: 36rpx; font-weight: 600; color: $color-ink; }

.section { margin-top: 40rpx; }
.sec-title { display: block; margin-bottom: 16rpx; font-size: 28rpx; font-weight: 600; color: $color-ink; }

/* 榜单卡：卡内行间用极淡分隔线 */
.list-card { padding: 8rpx 24rpx; }
.rank { display: flex; align-items: center; gap: 20rpx; padding: 24rpx 0; font-size: 28rpx; }
.rank + .rank { border-top: 1rpx solid rgba(45, 45, 45, 0.08); }
.rank-no { width: 48rpx; font-weight: 700; color: $color-coal; }
.rank-name { flex: 1; color: $color-ink; }
.rank-qty { color: rgba(45, 45, 45, 0.6); }
.slow { display: block; padding: 24rpx 0; font-size: 28rpx; color: rgba(45, 45, 45, 0.7); }
.slow + .slow { border-top: 1rpx solid rgba(45, 45, 45, 0.08); }

/* 支付方式汇总行 */
.pay-row { display: flex; align-items: center; gap: 20rpx; padding: 24rpx 0; font-size: 28rpx; }
.pay-row + .pay-row { border-top: 1rpx solid rgba(45, 45, 45, 0.08); }
.pay-name { flex: 1; color: $color-ink; }
.pay-sub { color: rgba(45, 45, 45, 0.5); font-size: 24rpx; }
.pay-total { font-weight: 600; color: $color-coal; }

/* 保本参考卡 */
.be-row { display: flex; align-items: center; gap: 16rpx; }
.be-text { flex: 1; font-size: 28rpx; color: $color-ink; }
.be-num { font-weight: 700; color: $color-coal; }
.be-ok { font-size: 26rpx; font-weight: 600; color: $color-coal; }
.be-hint { font-size: 26rpx; color: rgba(45, 45, 45, 0.6); }
.be-arrow { font-size: 36rpx; color: rgba(45, 45, 45, 0.35); }

/* 利润计算器入口 */
.sim-entry { display: flex; justify-content: space-between; align-items: center; }
.se-text { font-size: 28rpx; font-weight: 600; color: $color-ink; }
</style>
