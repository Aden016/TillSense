<template>
  <view class="pos-app pos-app--safe">
    <view class="pos-topbar an-topbar">
      <view class="pos-topbar__titles">
        <view class="pos-page-title">经营分析</view>
        <view class="pos-page-sub">{{ dateLine }} · 数据截至 {{ clock }}</view>
      </view>
      <view class="range-chip" hover-class="card-press" :hover-stay-time="80" @click="pickRange">
        <pos-icon name="calendar" :size="16" color="#1D4ED8" />
        <text class="range-text">{{ range }}</text>
        <pos-icon name="chevron-down" :size="14" color="#1D4ED8" />
      </view>
    </view>

    <view class="pos-body an-body">
      <!-- 营业额 / 目标 / 保本 -->
      <view class="pos-card pos-card--ink hero">
        <view class="hero__top">
          <view class="hero__label-row">
            <text class="hero__label">{{ range }}营业额</text>
            <text v-if="compareTag" class="hero__compare" :class="{ 'hero__compare--down': compareDown }">{{ compareTag }}</text>
          </view>
          <view class="hero__amount pos-amount"><text class="pos-currency">¥</text>{{ fmt(summary.sales) }}</view>
        </view>

        <template v-if="goal">
          <view class="hero__bar">
            <view class="hero__bar-fill" :style="{ width: `${goal.percent}%` }"></view>
            <view v-if="breakEvenPercent !== null" class="hero__bar-mark" :style="{ left: `${breakEvenPercent}%` }"></view>
          </view>
          <view class="hero__marks">
            <text v-if="breakEven != null">保本 ¥{{ fmt(breakEven) }}</text>
            <text v-else>未设固定开支</text>
            <text>日目标 ¥{{ fmt(dailyTarget) }}</text>
          </view>
          <view class="hero__foot">
            <text
              class="hero__tag" :class="breakEven != null && summary.sales >= breakEven ? 'hero__tag--ok' : 'hero__tag--warn'"
            >
              {{ breakEvenTag }}
            </text>
            <text class="hero__orders">完成 {{ summary.orderCount }} 单 · 目标 {{ goal.percent }}%</text>
          </view>
        </template>
        <view v-else class="hero__foot">
          <text class="hero__tag hero__tag--warn" @click="editDailyTarget">{{ dailyTarget > 0 ? '日目标仅今日显示' : '设置日目标' }}</text>
          <text class="hero__orders">完成 {{ summary.orderCount }} 单 · {{ summary.itemCount }} 件</text>
        </view>
      </view>

      <!-- 核心指标 4 宫格 -->
      <view class="kpi-grid">
        <view v-for="m in metricCards" :key="m.label" class="pos-card kpi">
          <view class="kpi__label">{{ m.label }}</view>
          <view class="kpi__num pos-amount" :class="{ 'is-neg': m.neg }">
            <text v-if="m.prefix" class="kpi__prefix">{{ m.prefix }}</text>{{ m.value }}<text v-if="m.suffix" class="kpi__suffix">{{ m.suffix }}</text>
          </view>
          <view v-if="m.sub" class="kpi__sub pos-num">{{ m.sub }}</view>
        </view>
      </view>

      <!-- 毛利排行 -->
      <view class="pos-sect-head">
        <text class="pos-sect-title">毛利排行</text>
        <text class="pos-sect-meta">TOP {{ profitRank.length || 4 }}</text>
      </view>
      <view v-if="profitRank.length" class="pos-card rank">
        <view v-for="(r, i) in profitRank" :key="r.productId" class="rank__row">
          <text class="rank__no pos-num">{{ i + 1 }}</text>
          <view class="pos-grow">
            <view class="rank__top">
              <text class="rank__name pos-truncate">{{ r.name }}</text>
              <text class="rank__profit pos-num">{{ signed(r.profit) }}</text>
            </view>
            <view class="rank__bar">
              <view class="rank__bar-fill" :style="{ width: barWidth(r) }"></view>
            </view>
          </view>
        </view>
      </view>
      <view v-else class="an-empty">暂无销售数据</view>

      <!-- 畅销 / 滞销 -->
      <view class="pos-card cols">
        <view class="cols__item">
          <view class="cols__title">最畅销</view>
          <view v-if="top.length">
            <view v-for="(t, i) in top.slice(0, 4)" :key="t[0]" class="cols__row">
              <text class="cols__no pos-num">{{ i + 1 }}</text>
              <text class="pos-grow pos-truncate cols__name">{{ nameOf(t[0]) }}</text>
              <text class="cols__qty pos-num">{{ t[1] }}</text>
            </view>
          </view>
          <view v-else class="cols__empty">暂无</view>
        </view>
        <view class="cols__divider"></view>
        <view class="cols__item">
          <view class="cols__title">滞销</view>
          <view v-if="slow.length">
            <view v-for="p in slow.slice(0, 4)" :key="p.id" class="cols__row">
              <text class="pos-grow pos-truncate cols__name">{{ p.name }}</text>
              <text class="cols__qty pos-num">0</text>
            </view>
            <view class="cols__note">均超 5 天未动销</view>
          </view>
          <view v-else class="cols__empty">全部有销量</view>
        </view>
      </view>

      <!-- 经营建议 -->
      <view class="pos-sect-head">
        <text class="pos-sect-title">经营建议</text>
        <text class="pos-sect-meta" @click="goAdvice">全部 ›</text>
      </view>
      <view v-if="tips.length" class="pos-card advice">
        <view v-for="(t, i) in tips.slice(0, 3)" :key="i" class="advice__row" hover-class="row-hover" @click="goAdvice">
          <view class="advice__icon" :class="`advice__icon--${tipTone(t)}`">
            <pos-icon :name="tipIcon(t)" :size="16" :color="tipColor(t)" />
          </view>
          <view class="pos-grow">
            <view class="advice__title">{{ tipTitle(t) }}</view>
            <view class="advice__desc">{{ tipDesc(t) }}</view>
          </view>
          <pos-icon name="chevron-right" :size="16" color="#9CA3AF" />
        </view>
      </view>
      <view v-else class="pos-card an-empty">数据还不够，多卖几单再来看建议</view>

      <!-- 卖得多但不赚钱 -->
      <view v-if="lossMakers.length" class="pos-card loss">
        <view class="loss__title">卖得多但不赚钱</view>
        <view v-for="r in lossMakers" :key="r.productId" class="loss__row">
          <text class="pos-grow pos-truncate">{{ r.name }} · {{ r.qty }} 件</text>
          <text class="pos-num loss__num">毛利 {{ signed(r.profit) }}</text>
        </view>
      </view>
    </view>

    <pos-nav active="analytics" />
  </view>
</template>

<script>
import { select, esc, transaction } from '@/utils/db.js'
import {
  summarize, topSellers, rangeSince, avgTicket,
  profitRanking, pickLossMakers, breakEvenSales, dayProgress, lowStockProducts
} from '@/utils/stats.js'
import { buildAdvice } from '@/utils/advice.js'
import { shelfStatus } from '@/utils/shelflife.js'
import { fmt, toCents } from '@/utils/money.js'

const DAY = 24 * 60 * 60 * 1000

export default {
  data() {
    return {
      range: '今日',
      tabs: ['今日', '本周', '本月', '近7日', '近30日'],
      orders: [], items: [], refunds: [], products: [], top: [], slow: [],
      productNames: {}, profitRank: [], fixedCost: 0, dailyTarget: 0,
      yesterdaySales: 0, yesterdayOrders: 0, lastWeekAvg: 0,
      topCategory: '', dateLine: '', clock: '',
      weekTopQty: 0
    }
  },
  watch: {
    range() { this.load() }
  },
  onShow() {
    uni.hideTabBar({ animation: false })
    const d = new Date()
    const p = n => String(n).padStart(2, '0')
    this.dateLine = `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
    this.clock = `${p(d.getHours())}:${p(d.getMinutes())}`
    this.load()
  },
  computed: {
    summary() {
      return summarize(this.orders, this.refunds)
    },
    ticket() {
      return avgTicket(this.orders)
    },
    breakEven() {
      return breakEvenSales(this.fixedCost, this.summary.sales, this.summary.profit)
    },
    /** 日目标进度只在“今日”窗口展示，避免口径混乱 */
    goal() {
      return this.range === '今日' ? dayProgress(this.summary.sales, this.dailyTarget) : null
    },
    breakEvenPercent() {
      if (!this.goal || this.breakEven == null || !(this.dailyTarget > 0)) return null
      return Math.min(100, Math.round((toCents(this.breakEven) / toCents(this.dailyTarget)) * 100))
    },
    breakEvenTag() {
      if (this.breakEven == null) return '未设固定开支'
      const diff = this.summary.sales - this.breakEven
      return diff >= 0 ? `已超保本 ¥${fmt(diff)}` : `还差 ¥${fmt(Math.abs(diff))} 保本`
    },
    /** 较昨日：昨日为 0 时不显示，避免除零和无意义文案 */
    compareTag() {
      if (this.range !== '今日' || !(this.yesterdaySales > 0)) return ''
      const pct = ((this.summary.sales - this.yesterdaySales) / this.yesterdaySales) * 100
      const sign = pct >= 0 ? '+' : ''
      return `${sign}${pct.toFixed(1)}% 较昨日`
    },
    compareDown() {
      return this.summary.sales < this.yesterdaySales
    },
    marginRate() {
      const s = this.summary
      return s.sales > 0 ? `${Math.round((s.profit / s.sales) * 1000) / 10}%` : '—'
    },
    metricCards() {
      const s = this.summary
      return [
        { label: '毛利', value: fmt(Math.abs(s.profit)), prefix: s.profit < 0 ? '-¥' : '¥', neg: s.profit < 0, sub: `毛利率 ${this.marginRate}` },
        { label: '订单数', value: s.orderCount, suffix: ' 单', sub: this.yesterdayOrders ? `昨日 ${this.yesterdayOrders} 单` : '暂无昨日数据' },
        { label: '客单价', value: fmt(this.ticket.avgPrice), prefix: '¥', sub: this.lastWeekAvg ? `上周 ¥${fmt(this.lastWeekAvg)}` : '暂无上周数据' },
        { label: '连带率', value: this.ticket.itemsPerOrder, suffix: ' 件/单', sub: this.topCategory ? `${this.topCategory}带动最多` : '暂无品类数据' }
      ]
    },
    lossMakers() {
      return pickLossMakers(this.profitRank)
    },
    tips() {
      const lowStock = lowStockProducts(this.products.filter(p => Number(p.is_active) === 1))
      const expiring = { expired: 0, soon: 0 }
      this.products.filter(p => Number(p.is_active) === 1).forEach(p => {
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
    nameOf(id) {
      return this.productNames[id] || `#${id}`
    },
    barWidth(r) {
      const max = Math.max(...this.profitRank.map(x => Math.abs(Number(x.profit))), 1)
      return `${Math.max(6, Math.round(Math.abs(Number(r.profit)) / max * 100))}%`
    },
    /** 建议文案拆成标题/描述：第一句作标题 */
    tipTitle(t) {
      return t.split('，')[0]
    },
    tipDesc(t) {
      const parts = t.split('，')
      return parts.length > 1 ? parts.slice(1).join('，') : '点击查看完整建议'
    },
    tipTone(t) {
      if (t.includes('库存')) return 'warn'
      if (t.includes('畅销')) return 'success'
      return 'info'
    },
    tipIcon(t) {
      if (t.includes('库存')) return 'alert-triangle'
      if (t.includes('畅销')) return 'trending-up'
      return 'clock'
    },
    tipColor(t) {
      if (t.includes('库存')) return '#D97706'
      if (t.includes('畅销')) return '#16A34A'
      return '#2563EB'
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
    editDailyTarget() {
      uni.showModal({
        title: '每日营业额目标',
        editable: true,
        placeholderText: String(this.dailyTarget || ''),
        success: async r => {
          if (!r.confirm) return
          const v = Number(r.content)
          if (!(v >= 0)) return
          try {
            await transaction([
              `INSERT OR REPLACE INTO settings (key, value) VALUES ('daily_target', ${esc(String(v))})`
            ])
            this.dailyTarget = v
            uni.showToast({ title: '已保存', icon: 'success' })
          } catch (e) {
            console.error('保存日目标失败', e)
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
        const d = new Date()
        const todayStart = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()
        const yStart = todayStart - DAY
        const lwStart = todayStart - 14 * DAY
        const lwEnd = todayStart - 7 * DAY

        // 窗口内订单 + 明细 + 退货 + 商品
        const orders = await select(`SELECT * FROM orders WHERE created_at >= ${since} AND status = 'ok' ORDER BY id DESC`)
        const items = await select(`SELECT * FROM order_items WHERE order_id IN (SELECT id FROM orders WHERE created_at >= ${since} AND status = 'ok')`)
        const refunds = await select(`SELECT amount, cost FROM refunds WHERE created_at >= ${since}`)
        const products = await select('SELECT * FROM products')
        // 对比数据：昨日、上周客单价、各商品最近销售时间（滞销口径改为超 5 天未动销）
        const yRows = await select(`SELECT COUNT(*) AS c, IFNULL(SUM(total), 0) AS s FROM orders WHERE status = 'ok' AND created_at >= ${yStart} AND created_at < ${todayStart}`)
        const lwRows = await select(`SELECT IFNULL(AVG(total), 0) AS a, COUNT(*) AS c FROM orders WHERE status = 'ok' AND created_at >= ${lwStart} AND created_at < ${lwEnd}`)
        const lastSales = await select(`SELECT oi.product_id AS pid, MAX(o.created_at) AS last_at FROM order_items oi JOIN orders o ON o.id = oi.order_id WHERE o.status = 'ok' GROUP BY oi.product_id`)
        // 最高销量品类（用于连带率副文案）
        const catRows = await select(`SELECT p.category AS cat, SUM(oi.qty) AS q FROM order_items oi JOIN orders o ON o.id = oi.order_id JOIN products p ON p.id = oi.product_id WHERE o.status = 'ok' AND created_at >= ${since} AND p.category IS NOT NULL AND p.category != '' GROUP BY p.category ORDER BY q DESC LIMIT 1`)

        if (seq !== this._loadSeq) return // 已被更新的切换作废

        this.orders = orders
        this.items = items
        this.refunds = refunds
        this.products = products
        this.yesterdaySales = Number(yRows[0] && yRows[0].s) || 0
        this.yesterdayOrders = Number(yRows[0] && yRows[0].c) || 0
        this.lastWeekAvg = Number(lwRows[0] && lwRows[0].a) || 0
        this.topCategory = (catRows[0] && catRows[0].cat) || ''

        const nameMap = {}
        products.forEach(p => { nameMap[p.id] = p.name })
        this.productNames = nameMap
        this.top = topSellers(items, 5)
        // 滞销：在售且最近一次销售超过 5 天（或从未卖出）
        const lastMap = {}
        lastSales.forEach(r => { lastMap[r.pid] = Number(r.last_at) })
        this.slow = products.filter(p => {
          if (Number(p.is_active) !== 1) return false
          const last = lastMap[p.id]
          return !last || Date.now() - last > 5 * DAY
        })
        this.profitRank = profitRanking(items).slice(0, 4)
      } catch (e) {
        console.error('经营数据加载失败', e)
      }
    }
  }
}
</script>

<style lang="scss" scoped>
.an-topbar { padding: 8rpx 31rpx 23rpx; }
.an-body { padding: 0 31rpx 15rpx; gap: 15rpx; padding-bottom: calc(108rpx + env(safe-area-inset-bottom) + 16rpx); }
.range-chip {
  display: flex; align-items: center; gap: 8rpx; flex-shrink: 0;
  height: 64rpx; padding: 0 19rpx; border-radius: 999rpx;
  background: var(--pos-primary-50); border: 1rpx solid var(--pos-primary-100);
}
.range-text { font-size: 23rpx; font-weight: 600; color: var(--pos-primary-700); }

.hero { padding: 19rpx 27rpx 21rpx; }
.hero__label-row { display: flex; align-items: center; gap: 12rpx; }
.hero__label { font-size: 21rpx; letter-spacing: 0.04em; color: var(--pos-on-ink-muted); }
.hero__compare {
  font-size: 17rpx; font-weight: 700; padding: 2rpx 10rpx; border-radius: 999rpx;
  background: rgba(22, 163, 74, 0.22); color: #86EFAC;
}
.hero__compare--down { background: rgba(229, 72, 77, 0.22); color: #FCA5A5; }
.hero__amount { font-size: 84rpx; line-height: 1.05; color: var(--pos-on-ink); margin-top: 4rpx; }
.hero__bar {
  position: relative; height: 12rpx; border-radius: 999rpx;
  background: var(--pos-on-ink-line); margin-top: 19rpx; overflow: hidden;
}
.hero__bar-fill { height: 100%; border-radius: 999rpx; background: var(--pos-primary-400); }
.hero__bar-mark {
  position: absolute; top: -6rpx; width: 2rpx; height: 24rpx;
  background: rgba(255, 255, 255, 0.7); border-radius: 2rpx;
}
.hero__marks {
  display: flex; align-items: center; justify-content: space-between; gap: 15rpx;
  margin-top: 11rpx; font-size: 19rpx; color: var(--pos-on-ink-muted);
  font-variant-numeric: tabular-nums;
}
.hero__foot { display: flex; align-items: center; gap: 12rpx; margin-top: 13rpx; flex-wrap: wrap; }
.hero__tag { font-size: 19rpx; font-weight: 600; padding: 3rpx 10rpx; border-radius: 6rpx; }
.hero__tag--ok { background: rgba(22, 163, 74, 0.22); color: #86EFAC; }
.hero__tag--warn { background: rgba(217, 119, 6, 0.22); color: #FCD34D; }
.hero__orders { font-size: 19rpx; color: var(--pos-on-ink-muted); font-variant-numeric: tabular-nums; margin-left: auto; }

.kpi-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 15rpx; }
.kpi { padding: 19rpx 23rpx; }
.kpi__label { font-size: 21rpx; color: var(--pos-ink-500); }
.kpi__num { font-size: 42rpx; line-height: 1.15; color: var(--pos-ink-900); margin-top: 4rpx; }
.kpi__num.is-neg { color: var(--pos-state-error); }
.kpi__prefix { font-size: 0.62em; font-weight: 600; }
.kpi__suffix { font-size: 21rpx; font-weight: 600; color: var(--pos-ink-500); margin-left: 4rpx; }
.kpi__sub { font-size: 19rpx; color: var(--pos-ink-400); margin-top: 4rpx; }

.rank { padding: 8rpx 23rpx; }
.rank__row { display: flex; align-items: flex-start; gap: 15rpx; padding: 15rpx 0; }
.rank__row + .rank__row { border-top: 1rpx solid var(--pos-line-soft); }
.rank__no {
  width: 38rpx; height: 38rpx; flex-shrink: 0; margin-top: 2rpx;
  border-radius: 12rpx; background: var(--pos-primary-50); color: var(--pos-primary-700);
  font-size: 21rpx; font-weight: 700; display: flex; align-items: center; justify-content: center;
}
.rank__top { display: flex; align-items: baseline; justify-content: space-between; gap: 15rpx; }
.rank__name { font-size: 25rpx; font-weight: 600; color: var(--pos-ink-900); }
.rank__profit { font-size: 25rpx; font-weight: 700; color: var(--pos-ink-900); flex-shrink: 0; }
.rank__bar { height: 10rpx; border-radius: 999rpx; background: var(--pos-line-soft); margin-top: 8rpx; overflow: hidden; }
.rank__bar-fill { height: 100%; border-radius: 999rpx; background: var(--pos-primary-400); }

.cols { display: flex; padding: 17rpx 19rpx; }
.cols__item { flex: 1 1 0; min-width: 0; }
.cols__divider { width: 1rpx; background: var(--pos-line-soft); margin: 4rpx 15rpx; }
.cols__title { font-size: 21rpx; font-weight: 600; color: var(--pos-ink-700); letter-spacing: 0.02em; margin-bottom: 4rpx; }
.cols__row { display: flex; align-items: center; gap: 8rpx; padding: 9rpx 0; font-size: 21rpx; color: var(--pos-ink-700); }
.cols__row + .cols__row { border-top: 1rpx solid var(--pos-line-soft); }
.cols__no { width: 26rpx; font-size: 19rpx; font-weight: 700; color: var(--pos-primary-600); flex-shrink: 0; }
.cols__name { font-size: 21rpx; }
.cols__qty { font-size: 19rpx; font-weight: 600; color: var(--pos-ink-500); flex-shrink: 0; }
.cols__empty { font-size: 19rpx; color: var(--pos-ink-300); padding: 15rpx 0; }
.cols__note { font-size: 17rpx; color: var(--pos-ink-400); margin-top: 6rpx; }

.advice { padding: 4rpx 19rpx; }
.advice__row { display: flex; align-items: center; gap: 15rpx; padding: 15rpx 0; }
.advice__row + .advice__row { border-top: 1rpx solid var(--pos-line-soft); }
.advice__icon {
  width: 58rpx; height: 58rpx; border-radius: 19rpx; flex-shrink: 0;
  display: flex; align-items: center; justify-content: center;
}
.advice__icon--warn { background: #FFF4E5; }
.advice__icon--success { background: #E8F7EE; }
.advice__icon--info { background: var(--pos-primary-50); }
.advice__title { font-size: 24rpx; font-weight: 600; color: var(--pos-ink-900); line-height: 1.35; }
.advice__desc { font-size: 19rpx; color: var(--pos-ink-400); margin-top: 2rpx; line-height: 1.4; }

.loss { padding: 19rpx 23rpx; border-color: #FBD5D5; background: #FFF8F8; }
.loss__title { font-size: 21rpx; color: var(--pos-ink-500); }
.loss__row { display: flex; align-items: center; gap: 15rpx; padding-top: 12rpx; font-size: 23rpx; color: var(--pos-ink-700); }
.loss__num { color: var(--pos-state-error); flex-shrink: 0; }

.an-empty { padding: 48rpx 20rpx; text-align: center; color: var(--pos-ink-400); font-size: 23rpx; }
</style>
