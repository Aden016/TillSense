<template>
  <view class="screen">
    <view class="topbar">
      <view class="topbar-left">
        <view class="topbar-titles">
          <view class="page-title">经营分析</view>
          <view class="page-sub">{{ range }} · 数据截至 {{ today }}</view>
        </view>
      </view>
      <view class="range-chip" hover-class="card-press" @click="pickRange">
        <uni-icons type="calendar" size="14" color="#1D4ED8" />
        <text class="range-text">{{ range }}</text>
      </view>
    </view>

    <view class="screen-body">
      <!-- 营业额 / 目标 / 保本：先给结论 -->
      <view class="ui-card ui-card--ink hero">
        <view class="hero-top">
          <view>
            <view class="hero-label">{{ range }}营业额</view>
            <view class="hero-amount ui-amount"><text class="ui-cur">¥</text>{{ fmt(summary.sales) }}</view>
            <view class="hero-sub ui-num">{{ summary.orderCount }} 单 · {{ summary.itemCount }} 件</view>
          </view>
          <view v-if="goal" class="hero-goal">
            <view class="hero-goal-num ui-num">{{ goal.percent }}<text class="hero-goal-unit">%</text></view>
            <view class="hero-goal-label">日目标</view>
          </view>
        </view>

        <view v-if="goal" class="hero-bar">
          <view class="hero-bar-fill" :style="{ width: `${goal.percent}%` }"></view>
        </view>

        <view class="hero-foot" @click="editFixedCost">
          <template v-if="breakEven != null">
            <text class="hero-foot-text">保本线 ¥{{ fmt(breakEven) }}</text>
            <text v-if="summary.sales >= breakEven" class="hero-foot-ok">已保本 ✓</text>
            <text v-else class="hero-foot-gap">还差 ¥{{ fmt(breakEven - summary.sales) }}</text>
          </template>
          <template v-else-if="fixedCost > 0">
            <text class="hero-foot-text">固定开支 ¥{{ fmt(fixedCost) }}/日 · 暂无足够毛利估算保本线</text>
          </template>
          <template v-else>
            <text class="hero-foot-text">设置每日固定开支，估算保本线</text>
            <uni-icons type="right" size="12" color="rgba(255,255,255,0.5)" />
          </template>
        </view>
      </view>

      <!-- 核心指标 -->
      <view class="kpi-grid">
        <view v-for="m in metricCards" :key="m.label" class="ui-card kpi">
          <view class="kpi-label">{{ m.label }}</view>
          <view class="kpi-num ui-amount" :class="{ 'is-neg': m.neg }">
            <text v-if="m.prefix" class="ui-cur">{{ m.prefix }}</text>{{ m.value }}<text v-if="m.suffix" class="kpi-suffix">{{ m.suffix }}</text>
          </view>
          <view v-if="m.sub" class="kpi-sub ui-num">{{ m.sub }}</view>
        </view>
      </view>

      <!-- 毛利排行：条形对比一眼看出谁在赚钱 -->
      <view class="ui-sect">
        <text class="ui-sect-title">毛利排行</text>
        <text class="ui-sect-meta">TOP {{ profitRank.length || 4 }}</text>
      </view>
      <view v-if="profitRank.length" class="ui-card rank-card">
        <view v-for="(r, i) in profitRank" :key="r.productId" class="rank-row">
          <text class="rank-no ui-num">{{ i + 1 }}</text>
          <view class="ui-grow">
            <view class="rank-top">
              <text class="rank-name ui-truncate">{{ r.name }}</text>
              <text class="rank-profit ui-num">{{ signed(r.profit) }}</text>
            </view>
            <view class="rank-bar">
              <view class="rank-bar-fill" :style="{ width: barWidth(r) }"></view>
            </view>
            <view class="rank-meta ui-num">{{ r.qty }} 件 · 毛利率 {{ (r.margin * 100).toFixed(1) }}%</view>
          </view>
        </view>
      </view>
      <view v-else class="empty">暂无销售数据</view>

      <!-- 畅销 / 滞销 -->
      <view class="two-col">
        <view class="ui-card col-card">
          <view class="col-title">最畅销</view>
          <view v-if="top.length">
            <view v-for="(t, i) in top.slice(0, 4)" :key="t[0]" class="col-row">
              <text class="col-no ui-num">{{ i + 1 }}</text>
              <text class="ui-grow ui-truncate col-name">{{ nameOf(t[0]) }}</text>
              <text class="col-qty ui-num">{{ t[1] }}</text>
            </view>
          </view>
          <view v-else class="col-empty">暂无</view>
        </view>
        <view class="ui-card col-card">
          <view class="col-title">滞销</view>
          <view v-if="slow.length">
            <view v-for="p in slow.slice(0, 4)" :key="p.id" class="col-row">
              <text class="ui-grow ui-truncate col-name">{{ p.name }}</text>
              <text class="col-qty ui-num">0</text>
            </view>
          </view>
          <view v-else class="col-empty">全部有销量</view>
        </view>
      </view>

      <!-- 收款构成（窗口内有订单才显示） -->
      <view v-if="payRows.length" class="ui-card pay-card">
        <view class="ui-label">收款构成</view>
        <view v-for="p in payRows" :key="p.payType" class="pay-row">
          <text class="pay-name">{{ payLabel(p.payType) }}</text>
          <text class="pay-sub ui-num">{{ p.count }} 单</text>
          <text class="pay-total ui-num">¥{{ fmt(p.total) }}</text>
        </view>
      </view>

      <!-- 经营建议 -->
      <view class="ui-sect">
        <text class="ui-sect-title">经营建议</text>
        <text class="ui-sect-meta" @click="goAdvice">全部 ›</text>
      </view>
      <view v-if="tips.length" class="ui-card advice-card">
        <view v-for="(t, i) in tips.slice(0, 3)" :key="i" class="advice" @click="goAdvice">
          <view class="advice-icon"><uni-icons type="flag" size="14" color="#1D4ED8" /></view>
          <text class="ui-grow advice-text">{{ t }}</text>
          <uni-icons type="right" size="12" color="#9CA3AF" />
        </view>
      </view>
      <view v-else class="ui-card advice-empty">数据还不够，多卖几单再来看建议</view>

      <!-- 卖得多但不赚钱（有才显示，避免噪音） -->
      <view v-if="lossMakers.length" class="ui-card loss-card">
        <view class="ui-label">卖得多但不赚钱</view>
        <view v-for="r in lossMakers" :key="r.productId" class="loss-row">
          <text class="ui-grow ui-truncate">{{ r.name }} · {{ r.qty }} 件</text>
          <text class="ui-num loss-num">毛利 {{ signed(r.profit) }}</text>
        </view>
      </view>
      <view class="bottom-gap"></view>
    </view>
  </view>
</template>

<script>
import { select, esc, transaction } from '@/utils/db.js'
import {
  summarize, topSellers, slowMovers, rangeSince, avgTicket, payBreakdown,
  profitRanking, pickLossMakers, breakEvenSales, dayProgress, lowStockProducts
} from '@/utils/stats.js'
import { buildAdvice } from '@/utils/advice.js'
import { shelfStatus } from '@/utils/shelflife.js'
import { fmt } from '@/utils/money.js'

const PAY_LABELS = { cash: '现金', wechat: '微信', alipay: '支付宝', credit: '赊账' }

export default {
  data() {
    return {
      range: '今日',
      tabs: ['今日', '本周', '本月', '近7日', '近30日'],
      orders: [], items: [], refunds: [], products: [], top: [], slow: [],
      productNames: {}, profitRank: [], fixedCost: 0, dailyTarget: 0, today: ''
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
    breakEven() {
      return breakEvenSales(this.fixedCost, this.summary.sales, this.summary.profit)
    },
    /** 日目标进度只在“今日”窗口展示，避免口径混乱 */
    goal() {
      return this.range === '今日' ? dayProgress(this.summary.sales, this.dailyTarget) : null
    },
    marginRate() {
      const s = this.summary
      return s.sales > 0 ? `${Math.round((s.profit / s.sales) * 1000) / 10}%` : '—'
    },
    metricCards() {
      const s = this.summary
      return [
        { label: '毛利', value: fmt(Math.abs(s.profit)), prefix: s.profit < 0 ? '-¥' : '¥', neg: s.profit < 0, sub: `毛利率 ${this.marginRate}` },
        { label: '订单数', value: s.orderCount, suffix: ' 单', sub: `${s.itemCount} 件` },
        { label: '客单价', value: fmt(this.ticket.avgPrice), prefix: '¥' },
        { label: '连带率', value: this.ticket.itemsPerOrder, suffix: ' 件/单' }
      ]
    },
    lossMakers() {
      return pickLossMakers(this.profitRank)
    },
    tips() {
      const lowStock = lowStockProducts(this.products.filter(p => p.is_active === 1))
      const expiring = { expired: 0, soon: 0 }
      this.products.filter(p => p.is_active === 1).forEach(p => {
        const st = shelfStatus(p)
        if (st === 'expired') expiring.expired++
        else if (st === 'soon') expiring.soon++
      })
      return buildAdvice({
        lowStock,
        top: this.top,
        slow: this.slow,
        breakEven: this.breakEven != null ? { required: this.breakEven, sales: this.summary.sales } : null,
        lossMakers: this.lossMakers,
        expiring
      })
    }
  },
  methods: {
    fmt,
    /** 负数金额显示为 -¥1.20，避免出现 ¥-1.20 */
    signed(v) {
      const n = Number(v) || 0
      return `${n < 0 ? '-' : ''}¥${fmt(Math.abs(n))}`
    },
    pickRange() {
      uni.showActionSheet({
        itemList: this.tabs,
        success: res => { this.range = this.tabs[res.tapIndex] }
      })
    },
    payLabel(t) {
      return PAY_LABELS[t] || t || '现金'
    },
    nameOf(id) {
      return this.productNames[id] || `#${id}`
    },
    barWidth(r) {
      const max = Math.max(...this.profitRank.map(x => Math.abs(Number(x.profit))), 1)
      return `${Math.max(6, Math.round(Math.abs(Number(r.profit)) / max * 100))}%`
    },
    goAdvice() {
      uni.navigateTo({ url: '/pages/advice/advice' })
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
    async load() {
      const seq = (this._loadSeq = (this._loadSeq + 1) || 1)
      try {
        const settings = await select(`SELECT key, value FROM settings WHERE key IN ('fixed_cost', 'daily_target')`)
        const settingOf = k => {
          const row = settings.find(r => r.key === k)
          const v = Number(row && row.value)
          return Number.isFinite(v) && v > 0 ? v : 0
        }
        this.fixedCost = settingOf('fixed_cost')
        this.dailyTarget = settingOf('daily_target')

        const since = rangeSince(this.range)
        // 窗口内订单 + 明细（作废/整单退订单不计入统计）
        const orders = await select(`SELECT * FROM orders WHERE created_at >= ${since} AND status = 'ok' ORDER BY id DESC`)
        const items = await select(`SELECT * FROM order_items WHERE order_id IN (SELECT id FROM orders WHERE created_at >= ${since} AND status = 'ok')`)
        const refunds = await select(`SELECT amount, cost FROM refunds WHERE created_at >= ${since}`)
        const products = await select('SELECT * FROM products')
        if (seq !== this._loadSeq) return // 已被更新的切换作废

        this.orders = orders
        this.items = items
        this.refunds = refunds
        this.products = products
        const nameMap = {}
        products.forEach(p => { nameMap[p.id] = p.name })
        this.productNames = nameMap
        this.top = topSellers(items, 5)
        this.slow = slowMovers(items, products.map(p => ({ ...p, is_active: Number(p.is_active) })))
        this.profitRank = profitRanking(items).slice(0, 4)
      } catch (e) {
        console.error('经营数据加载失败', e)
      }
    }
  }
}
</script>

<style lang="scss" scoped>
.range-chip {
  display: flex; align-items: center; gap: 8rpx; flex-shrink: 0;
  height: 64rpx; padding: 0 22rpx; border-radius: $r-full;
  background: $c-primary-50; border: 1rpx solid $c-primary-100;
}
.range-text { font-size: 24rpx; font-weight: 600; color: $c-primary-700; }

/* 营业额 hero */
.hero { padding: 26rpx 28rpx 22rpx; }
.hero-top { display: flex; align-items: flex-start; justify-content: space-between; gap: 20rpx; }
.hero-label { font-size: 22rpx; letter-spacing: 0.04em; color: rgba(255, 255, 255, 0.66); }
.hero-amount { font-size: 64rpx; line-height: 1.08; color: #fff; margin-top: 2rpx; }
.hero-sub { font-size: 21rpx; color: rgba(255, 255, 255, 0.6); margin-top: 6rpx; }
.hero-goal { text-align: right; flex-shrink: 0; }
.hero-goal-num { font-size: 44rpx; font-weight: 700; color: $c-primary-200; line-height: 1.1; }
.hero-goal-unit { font-size: 24rpx; }
.hero-goal-label { font-size: 20rpx; color: rgba(255, 255, 255, 0.66); }
.hero-bar { height: 10rpx; border-radius: $r-full; background: rgba(255, 255, 255, 0.18); margin-top: 20rpx; overflow: hidden; }
.hero-bar-fill { height: 100%; border-radius: $r-full; background: $c-primary-400; }
.hero-foot {
  display: flex; align-items: center; gap: 12rpx; margin-top: 16rpx;
  padding-top: 14rpx; border-top: 1rpx solid rgba(255, 255, 255, 0.12);
  font-size: 21rpx; color: rgba(255, 255, 255, 0.6);
}
.hero-foot-text { flex: 1 1 auto; }
.hero-foot-ok { color: #86EFAC; font-weight: 600; }
.hero-foot-gap { color: $c-primary-300; font-weight: 700; font-variant-numeric: tabular-nums; }

/* KPI */
.kpi-grid { display: flex; flex-wrap: wrap; gap: 16rpx; }
.kpi { width: calc(50% - 8rpx); box-sizing: border-box; padding: 22rpx 24rpx; }
.kpi-label { font-size: 22rpx; color: $c-ink-500; }
.kpi-num { font-size: 42rpx; line-height: 1.15; color: $c-ink-900; margin-top: 6rpx; }
.kpi-num.is-neg { color: $c-error; }
.kpi-suffix { font-size: 22rpx; font-weight: 600; color: $c-ink-500; margin-left: 4rpx; }
.kpi-sub { font-size: 20rpx; color: $c-ink-400; margin-top: 4rpx; }

/* 毛利排行 */
.rank-card { padding: 12rpx 24rpx; }
.rank-row { display: flex; align-items: flex-start; gap: 16rpx; padding: 18rpx 0; }
.rank-row + .rank-row { border-top: 1rpx solid $c-line-soft; }
.rank-no {
  width: 40rpx; height: 40rpx; flex-shrink: 0; margin-top: 2rpx;
  border-radius: $r-sm; background: $c-primary-50; color: $c-primary-700;
  font-size: 22rpx; font-weight: 700; display: flex; align-items: center; justify-content: center;
}
.rank-top { display: flex; align-items: baseline; justify-content: space-between; gap: 16rpx; }
.rank-name { font-size: 26rpx; font-weight: 600; color: $c-ink-900; }
.rank-profit { font-size: 26rpx; font-weight: 700; color: $c-ink-900; flex-shrink: 0; }
.rank-bar { height: 8rpx; border-radius: $r-full; background: $c-line-soft; margin-top: 10rpx; overflow: hidden; }
.rank-bar-fill { height: 100%; border-radius: $r-full; background: $c-primary-400; }
.rank-meta { font-size: 19rpx; color: $c-ink-400; margin-top: 6rpx; }

/* 畅销/滞销双列 */
.two-col { display: flex; gap: 16rpx; }
.col-card { flex: 1 1 0; min-width: 0; padding: 22rpx 20rpx; }
.col-title { font-size: 23rpx; font-weight: 600; color: $c-ink-700; letter-spacing: 0.02em; margin-bottom: 6rpx; }
.col-row { display: flex; align-items: center; gap: 8rpx; padding: 10rpx 0; font-size: 22rpx; color: $c-ink-700; }
.col-row + .col-row { border-top: 1rpx solid $c-line-soft; }
.col-no { width: 28rpx; font-size: 19rpx; font-weight: 700; color: $c-primary-600; flex-shrink: 0; }
.col-name { font-size: 22rpx; }
.col-qty { font-size: 21rpx; font-weight: 600; color: $c-ink-500; flex-shrink: 0; }
.col-empty { font-size: 21rpx; color: $c-ink-300; padding: 20rpx 0; }

/* 收款构成 */
.pay-card { padding: 22rpx 24rpx; }
.pay-row { display: flex; align-items: center; gap: 16rpx; padding: 12rpx 0; font-size: 24rpx; }
.pay-row + .pay-row { border-top: 1rpx solid $c-line-soft; }
.pay-name { flex: 1 1 auto; color: $c-ink-900; }
.pay-sub { color: $c-ink-400; font-size: 21rpx; }
.pay-total { font-weight: 600; color: $c-ink-900; }

/* 建议 */
.advice-card { padding: 8rpx 24rpx; }
.advice { display: flex; align-items: center; gap: 16rpx; padding: 18rpx 0; }
.advice + .advice { border-top: 1rpx solid $c-line-soft; }
.advice-icon {
  width: 48rpx; height: 48rpx; border-radius: $r-sm; flex-shrink: 0;
  background: $c-primary-50; display: flex; align-items: center; justify-content: center;
}
.advice-text { font-size: 24rpx; color: $c-ink-700; line-height: 1.45; }
.advice-empty { padding: 28rpx; font-size: 23rpx; color: $c-ink-400; text-align: center; }

/* 亏损提醒 */
.loss-card { padding: 22rpx 24rpx; border-color: #FBD5D5; background: #FFF8F8; }
.loss-row { display: flex; align-items: center; gap: 16rpx; padding-top: 12rpx; font-size: 23rpx; color: $c-ink-700; }
.loss-num { color: $c-error; flex-shrink: 0; }
.bottom-gap { height: 16rpx; }
</style>
