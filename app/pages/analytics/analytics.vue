<template>
  <view class="pos-app pos-app--safe">
    <view class="pos-topbar an-topbar">
      <view class="pos-topbar__titles">
        <view class="pos-page-title">经营分析</view>
      </view>
      <view class="range-chip" hover-class="card-press" :hover-stay-time="80" @click="pickRange">
        <pos-icon name="calendar" :size="16" color="#374151" />
        <text class="range-text">{{ range }}</text>
        <pos-icon name="chevron-down" :size="12" color="#374151" />
      </view>
    </view>

    <view class="pos-body an-body">
      <!-- 营业额 / 目标 / 保本（墨色卡样式与收银台「今日营业额」模块一致，共用 pos-rev） -->
      <view class="pos-card pos-card--ink pos-rev">
        <view class="pos-rev__top">
          <view>
            <view class="pos-rev__label">{{ range }}营业额</view>
            <view class="pos-rev__amount pos-amount"><text class="pos-currency">¥</text>{{ fmt(summary.sales) }}</view>
          </view>
          <view v-if="compareTag" class="hero__delta" :class="{ 'hero__delta--down': compareDown }">
            <pos-icon
              :name="compareDown ? 'trending-down' : 'trending-up'" :size="14"
              :color="compareDown ? '#FF9B9B' : '#FFFFFF'"
            />
            <text class="pos-num">{{ compareTag }}</text>
            <text class="hero__delta-note">较昨日</text>
          </view>
        </view>

        <view v-if="goal" class="goal">
          <view class="goal__track">
            <view class="goal__fill" :style="{ width: `${goal.percent}%` }"></view>
            <view v-if="breakEvenPercent !== null" class="goal__mark" :style="{ left: `${breakEvenPercent}%` }"></view>
          </view>
          <view class="goal__labels">
            <text v-if="breakEven != null && range === '今日'">保本 ¥{{ fmt(breakEven) }}</text>
            <text>{{ range === '今日' ? '日目标' : range + '目标' }} ¥{{ fmt(currentTarget) }}</text>
          </view>
        </view>

        <view class="pos-rev__foot">
          <text
            v-if="breakEven != null"
            class="pos-tag"
            :class="summary.sales >= breakEven ? 'pos-tag--success' : 'pos-tag--warning'"
            @click="goal ? null : editRangeTarget()"
          >{{ breakEvenTag }}</text>
          <text class="hero__foot-note">
            {{ goal ? `完成 ${summary.orderCount} 单 · 目标 ${goal.percent}%` : `完成 ${summary.orderCount} 单 · ${summary.itemCount} 件` }}
          </text>
        </view>

        <view class="pos-rev__arrow" hover-class="card-press" :hover-stay-time="80" @click="editRangeTarget">
          <pos-icon name="chevron-right" :size="20" />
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
        <text class="pos-sect-meta">{{ range }} · 前 {{ profitRank.length || 4 }} 名</text>
      </view>
      <view v-if="profitRank.length" class="pos-card rank">
        <view v-for="(r, i) in profitRank" :key="r.productId" class="rank__row">
          <text class="rank__no pos-num">{{ i + 1 }}</text>
          <text class="rank__name pos-truncate">{{ r.name }}</text>
          <view class="rank__track"><view class="rank__fill" :style="{ width: barWidth(r) }"></view></view>
          <text class="rank__val pos-num">{{ signed(r.profit) }}</text>
        </view>
      </view>
      <view v-else class="an-empty">暂无销售数据</view>

      <!-- 畅销 / 滞销 -->
      <view class="pos-sect-head">
        <text class="pos-sect-title">畅销与滞销</text>
      </view>
      <view class="pos-card cols">
        <view class="cols__col">
          <view class="cols__head">
            <pos-icon name="trending-up" :size="14" color="#2563EB" />
            <text>畅销</text>
          </view>
          <view v-if="top.length">
            <view v-for="t in top.slice(0, 3)" :key="t[0]" class="cols__row">
              <text class="pos-grow pos-truncate cols__name">{{ nameOf(t[0]) }}</text>
              <text class="cols__val pos-num">{{ t[1] }}{{ unitOf(t[0]) }}</text>
            </view>
          </view>
          <view v-else class="cols__empty">暂无</view>
        </view>
        <view class="cols__divider"></view>
        <view class="cols__col">
          <view class="cols__head cols__head--down">
            <pos-icon name="trending-down" :size="14" color="#6B7280" />
            <text>滞销</text>
          </view>
          <view v-if="slow.length">
            <view v-for="p in slow.slice(0, 3)" :key="p.id" class="cols__row">
              <text class="pos-grow pos-truncate cols__name">{{ p.name }}</text>
              <text class="cols__val pos-num">{{ p.stock }}{{ unitOf(p.id) }}</text>
            </view>
          </view>
          <view v-else class="cols__empty">全部有销量</view>
        </view>
      </view>

      <!-- 经营建议 -->
      <view class="pos-sect-head">
        <text class="pos-sect-title">经营建议</text>
      </view>
      <view v-if="tips.length" class="advice-list">
        <view
          v-for="(t, i) in tips.slice(0, 3)" :key="i"
          class="advice-item" hover-class="card-press" :hover-stay-time="80" @click="goAdvice"
        >
          <view class="advice-item__icon" :class="`advice-item__icon--${tipTone(t)}`">
            <pos-icon :name="tipIcon(t)" :size="16" :color="tipColor(t)" />
          </view>
          <view class="pos-grow">
            <view class="advice-item__title">{{ tipTitle(t) }}</view>
            <view class="advice-item__desc">{{ tipDesc(t) }}</view>
          </view>
          <pos-icon name="chevron-right" :size="16" color="#CBD2DA" />
        </view>
      </view>
      <view v-else class="pos-card an-empty">暂无经营建议</view>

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
    <pos-feedback />
  </view>
</template>

<script>
import { showModal, showToast, showActionSheet } from '@/utils/feedback.js'
import { select, esc, transaction } from '@/utils/db.js'
import {
  summarize, topSellers, rangeSince, avgTicket,
  profitRanking, pickLossMakers, breakEvenSales, dayProgress, lowStockProducts
} from '@/utils/stats.js'
import { buildAdvice } from '@/utils/advice.js'
import { shelfStatus } from '@/utils/shelflife.js'
import { fmt, toCents } from '@/utils/money.js'

const DAY = 24 * 60 * 60 * 1000

/** 各时间范围对应的周期目标设置键：切到哪个范围就编辑/展示哪个范围的目标 */
const RANGE_TARGET_KEY = {
  '今日': 'daily_target',
  '本周': 'weekly_target',
  '本月': 'monthly_target',
  '近7日': 'rolling7_target',
  '近30日': 'rolling30_target'
}
/** 目标设置弹窗标题随范围变化 */
const RANGE_TARGET_TITLE = {
  '今日': '每日营业额目标',
  '本周': '本周营业额目标',
  '本月': '本月营业额目标',
  '近7日': '近7日营业额目标',
  '近30日': '近30日营业额目标'
}

export default {
  data() {
    return {
      range: '今日',
      tabs: ['今日', '本周', '本月', '近7日', '近30日'],
      orders: [], items: [], refunds: [], products: [], top: [], slow: [],
      productNames: {}, profitRank: [], fixedCost: 0, targets: {},
      yesterdaySales: 0, yesterdayOrders: 0, lastWeekAvg: 0,
      topCategory: '',
      weekTopQty: 0
    }
  },
  watch: {
    range() { this.load() }
  },
  onShow() {
    uni.hideTabBar({ animation: false })
    // 收银台日目标入口箭头直达：消费跳转意图标记，待数据加载后自动打开目标设置弹窗
    if (uni.getStorageSync('pos_open_target_setting')) {
      uni.removeStorageSync('pos_open_target_setting')
      Promise.resolve(this.load()).then(() => this.editRangeTarget())
    } else {
      this.load()
    }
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
    /** 日目标（收银台今日卡与保本刻度口径仍用日目标） */
    dailyTarget() {
      return this.targets.daily_target || 0
    },
    /** 当前时间范围对应的周期目标 */
    currentTarget() {
      return this.targets[RANGE_TARGET_KEY[this.range]] || 0
    },
    /** 周期目标进度跟随当前时间范围，各范围目标独立 */
    goal() {
      return dayProgress(this.summary.sales, this.currentTarget)
    },
    /** 保本刻度线按日口径，只叠加在「今日」目标进度条上，避免跨范围口径混乱 */
    breakEvenPercent() {
      if (this.range !== '今日' || !this.goal || this.breakEven == null || !(this.dailyTarget > 0)) return null
      return Math.min(100, Math.round((toCents(this.breakEven) / toCents(this.dailyTarget)) * 100))
    },
    breakEvenTag() {
      const diff = this.summary.sales - this.breakEven
      return diff >= 0 ? `已超保本 ¥${fmt(diff)}` : `还差 ¥${fmt(Math.abs(diff))} 保本`
    },
    /** 较昨日：昨日为 0 时不显示，避免除零和无意义文案 */
    compareTag() {
      if (this.range !== '今日' || !(this.yesterdaySales > 0)) return ''
      const pct = ((this.summary.sales - this.yesterdaySales) / this.yesterdaySales) * 100
      const sign = pct >= 0 ? '+' : ''
      return `${sign}${pct.toFixed(1)}%`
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
        { label: '订单数', value: s.orderCount, suffix: '单', sub: this.yesterdayOrders ? `昨日 ${this.yesterdayOrders} 单` : '暂无昨日数据' },
        { label: '客单价', value: fmt(this.ticket.avgPrice), prefix: '¥', sub: this.lastWeekAvg ? `上周 ¥${fmt(this.lastWeekAvg)}` : '暂无上周数据' },
        { label: '连带率', value: this.ticket.itemsPerOrder, suffix: '件/单', sub: this.topCategory ? `${this.topCategory}带动最多` : '暂无品类数据' }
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
      showActionSheet({
        itemList: this.tabs,
        success: res => { this.range = this.tabs[res.tapIndex] }
      })
    },
    nameOf(id) {
      return this.productNames[id] || `#${id}`
    },
    /** 商品单位后缀（设计稿「32 瓶 / 8 包」口径）：称重商品按斤 */
    unitOf(id) {
      const p = this.products.find(x => x.id === id)
      if (!p) return ''
      if (p.unit_type === 'weight') return ' 斤'
      return p.unit ? ` ${p.unit}` : ''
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
      showModal({
        title: '每日固定开支',
        content: '房租/水电等摊到每天的总和（元）',
        editable: true,
        placeholderText: String(this.fixedCost || ''),
        success: async r => {
          if (!r.confirm) return
          const v = Number(r.content)
          if (!(v >= 0)) {
            showToast({ title: '请输入有效金额', icon: 'none' })
            return
          }
          try {
            await transaction([
              `INSERT OR REPLACE INTO settings (key, value) VALUES ('fixed_cost', ${esc(String(v))})`
            ])
            this.fixedCost = v
            showToast({ title: '已保存', icon: 'success' })
          } catch (e) {
            console.error('保存固定开支失败', e)
            showToast({ title: '保存失败', icon: 'none' })
          }
        }
      })
    },
    /** 编辑当前时间范围对应的周期目标（标题/读写键随范围变化） */
    editRangeTarget() {
      const key = RANGE_TARGET_KEY[this.range]
      showModal({
        title: RANGE_TARGET_TITLE[this.range] || '营业额目标',
        editable: true,
        placeholderText: String(this.currentTarget || ''),
        success: async r => {
          if (!r.confirm) return
          // 空输入视为取消：Number('') === 0，直接落库会把目标静默清空
          const raw = String(r.content || '').trim()
          if (!raw) return
          const v = Number(raw)
          if (!Number.isFinite(v) || !(v >= 0)) {
            showToast({ title: '请输入有效金额', icon: 'none' })
            return
          }
          try {
            await transaction([
              `INSERT OR REPLACE INTO settings (key, value) VALUES ('${key}', ${esc(String(v))})`
            ])
            this.targets = { ...this.targets, [key]: v }
            showToast({ title: '已保存', icon: 'success' })
          } catch (e) {
            console.error('保存周期目标失败', e)
            showToast({ title: '保存失败', icon: 'none' })
          }
        }
      })
    },
    async load() {
      const seq = (this._loadSeq = (this._loadSeq + 1) || 1)
      try {
        const settings = await select(`SELECT key, value FROM settings WHERE key IN ('fixed_cost', 'daily_target', 'weekly_target', 'monthly_target', 'rolling7_target', 'rolling30_target')`)
        const settingOf = k => {
          const row = settings.find(r => r.key === k)
          const v = Number(row && row.value)
          return Number.isFinite(v) && v > 0 ? v : 0
        }
        this.fixedCost = settingOf('fixed_cost')
        const targets = {}
        for (const k of Object.values(RANGE_TARGET_KEY)) targets[k] = settingOf(k)
        this.targets = targets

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
        const catRows = await select(`SELECT p.category AS cat, SUM(oi.qty) AS q FROM order_items oi JOIN orders o ON o.id = oi.order_id JOIN products p ON p.id = oi.product_id WHERE o.status = 'ok' AND o.created_at >= ${since} AND p.category IS NOT NULL AND p.category != '' GROUP BY p.category ORDER BY q DESC LIMIT 1`)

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
/* 间距刻度（390px 稿 1px≈1.92rpx）：4/8/12/16/24px ≈ 8/15/23/31/46rpx，一律取刻度值 */
.an-topbar { padding: 31rpx 31rpx 23rpx; } /* 顶部：状态栏安全区 + 16px 呼吸空间 */
.an-body { padding: 0 31rpx 15rpx; gap: 31rpx; padding-bottom: calc(108rpx + env(safe-area-inset-bottom) + 15rpx); }
.range-chip {
  display: flex; align-items: center; gap: 8rpx; flex-shrink: 0;
  height: 65rpx; padding: 0 15rpx; border-radius: 999rpx;
  background: var(--pos-card); border: 1rpx solid var(--pos-border);
}
.range-text { font-size: 23rpx; color: var(--pos-ink-700); }

/* 营业额墨色卡：卡片骨架走全局 .pos-card--ink / .pos-rev，仅保留页内特有元素样式 */
.hero__delta {
  display: flex; align-items: center; gap: 8rpx; flex-shrink: 0; padding-top: 4rpx;
  height: 42rpx; padding-right: 15rpx; padding-left: 15rpx; border-radius: var(--pos-radius-small);
  background: var(--pos-on-ink-line); color: #FFFFFF;
  font-size: 21rpx; font-weight: 600;
}
.hero__delta--down { color: #FF9B9B; }
.hero__delta-note { color: var(--pos-on-ink-muted); font-weight: 400; font-size: 19rpx; }
.goal__track { position: relative; height: 15rpx; border-radius: 999rpx; background: var(--pos-on-ink-line); margin-top: 15rpx; }
.goal__fill { height: 100%; border-radius: 999rpx; background: var(--pos-primary-400); }
.goal__mark {
  position: absolute; top: -6rpx; width: 4rpx; height: 27rpx;
  border-radius: 2rpx; background: #FFFFFF; transform: translateX(-2rpx);
}
.goal__labels {
  display: flex; justify-content: space-between; gap: 15rpx;
  margin-top: 8rpx; font-size: 19rpx; color: var(--pos-on-ink-muted);
  font-variant-numeric: tabular-nums;
}
.hero__foot-note { font-size: 19rpx; color: var(--pos-on-ink-muted); font-variant-numeric: tabular-nums; }

.kpi-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 15rpx; }
.kpi { padding: 23rpx; }
.kpi__label { font-size: 19rpx; color: var(--pos-ink-400); letter-spacing: 0.04em; }
.kpi__num { font-size: 36rpx; line-height: 1.2; color: var(--pos-ink-900); margin-top: 2rpx; }
.kpi__num.is-neg { color: var(--pos-state-error); }
.kpi__prefix { font-size: 0.62em; font-weight: 600; }
.kpi__suffix { font-size: 19rpx; font-weight: 500; color: var(--pos-ink-500); margin-left: 4rpx; }
.kpi__sub { font-size: 17rpx; color: var(--pos-ink-400); margin-top: 2rpx; }

.rank { padding: 23rpx; display: flex; flex-direction: column; gap: 15rpx; }
.rank__row { display: flex; align-items: center; gap: 15rpx; }
.rank__no { width: 29rpx; flex-shrink: 0; font-size: 19rpx; font-weight: 700; color: var(--pos-ink-300); }
.rank__name { width: 81rpx; flex-shrink: 0; font-size: 23rpx; font-weight: 600; color: var(--pos-ink-900); }
.rank__track { flex: 1 1 auto; min-width: 0; height: 15rpx; border-radius: 999rpx; background: var(--pos-line-soft); overflow: hidden; }
.rank__fill { height: 100%; border-radius: 999rpx; background: var(--pos-primary-300); }
.rank__val {
  width: 111rpx; flex-shrink: 0; text-align: right;
  font-size: 23rpx; font-weight: 600; color: var(--pos-ink-900);
  font-variant-numeric: tabular-nums;
}

.cols { display: flex; padding: 23rpx 0; }
.cols__col { flex: 1 1 0; min-width: 0; padding: 0 23rpx; }
.cols__divider { width: 1rpx; background: var(--pos-line-soft); flex-shrink: 0; }
.cols__head {
  display: flex; align-items: center; gap: 8rpx;
  font-size: 21rpx; font-weight: 600; color: var(--pos-primary-600);
  margin-bottom: 8rpx;
}
.cols__head--down { color: var(--pos-ink-500); }
.cols__row {
  display: flex; align-items: baseline; justify-content: space-between;
  gap: 8rpx; padding: 4rpx 0;
}
.cols__name { font-size: 23rpx; color: var(--pos-ink-700); }
.cols__val { font-size: 23rpx; font-weight: 600; color: var(--pos-ink-900); flex-shrink: 0; }
.cols__empty { font-size: 19rpx; color: var(--pos-ink-300); padding: 4rpx 0; }

.advice-list { display: flex; flex-direction: column; gap: 15rpx; }
.advice-item {
  display: flex; align-items: center; gap: 15rpx;
  padding: 15rpx 23rpx;
  border: 1rpx solid var(--pos-border);
  border-radius: var(--pos-radius-medium); /* 列表卡片 = 卡片级 12px */
  background: var(--pos-card);
  box-shadow: var(--pos-shadow-card);
}
.advice-item__icon {
  width: 61rpx; height: 61rpx;
  border-radius: 8rpx; /* 嵌套圆角：外 23 - 内边距 15 ≈ 8 */
  flex-shrink: 0;
  display: flex; align-items: center; justify-content: center;
  background: var(--pos-primary-50); color: var(--pos-primary-600);
}
.advice-item__icon--warn { background: var(--pos-muted); color: var(--pos-state-warning); }
.advice-item__icon--success { background: #E8F7EE; color: var(--pos-state-success); }
.advice-item__icon--info { background: var(--pos-primary-50); color: var(--pos-primary-600); }
.advice-item__title { font-size: 23rpx; font-weight: 600; color: var(--pos-ink-900); line-height: 1.35; }
.advice-item__desc { font-size: 19rpx; color: var(--pos-ink-400); margin-top: 4rpx; line-height: 1.6; }

.loss { padding: 23rpx; border-color: #FBD5D5; background: #FFF8F8; }
.loss__title { font-size: 21rpx; color: var(--pos-ink-500); }
.loss__row { display: flex; align-items: center; gap: 15rpx; padding-top: 15rpx; font-size: 23rpx; color: var(--pos-ink-700); }
.loss__num { color: var(--pos-state-error); flex-shrink: 0; }

.an-empty { padding: 46rpx 23rpx; text-align: center; color: var(--pos-ink-400); font-size: 23rpx; }
</style>
