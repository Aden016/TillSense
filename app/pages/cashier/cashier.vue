<template>
  <view class="pos-app pos-app--safe">
    <!-- 顶栏：标题 + 更多入口 -->
    <view class="pos-topbar cash-topbar">
      <view class="pos-topbar__left">
        <view class="pos-topbar__titles">
          <view class="pos-page-title">收银台</view>
        </view>
      </view>
      <view class="pos-iconbtn" hover-class="card-press" :hover-stay-time="80" @click="goMore">
        <pos-icon name="more-horizontal" :size="20" />
      </view>
    </view>

    <view class="pos-body cash-body pos-has-nav" :class="{ 'cash-body--settle': cart.length }">
      <!-- 今日营业额 / 日目标进度（目标在经营分析页设置，样式为两页共用的 pos-rev） -->
      <view class="pos-card pos-card--ink pos-rev">
        <view class="pos-rev__top">
          <view>
            <view class="pos-rev__label">今日营业额</view>
            <view class="pos-rev__amount pos-amount"><text class="pos-currency">¥</text>{{ fmt(todaySales) }}</view>
          </view>
          <view v-if="dailyTarget > 0" class="pos-rev__goal">
            <view class="pos-rev__goal-num pos-num">{{ progress ? progress.percent : 0 }}<text class="pos-rev__goal-unit">%</text></view>
            <view class="pos-rev__goal-label">日目标达成</view>
          </view>
        </view>
        <template v-if="dailyTarget > 0">
          <view class="pos-rev__bar">
            <view class="pos-rev__bar-fill" :style="{ width: `${progress ? progress.percent : 0}%` }"></view>
          </view>
          <view class="pos-rev__foot">
            <text>目标 ¥{{ fmt(dailyTarget) }} · 已完成 {{ todayOrders }} 单</text>
            <text class="pos-rev__gap">{{ progress && progress.reached ? '已达成' : `还差 ¥${fmt(todayTargetGap)}` }}</text>
          </view>
        </template>
        <view v-else class="pos-rev__foot">
          <text>已完成 {{ todayOrders }} 单</text>
        </view>
        <view class="pos-rev__arrow" hover-class="card-press" :hover-stay-time="80" @click="goTargetSetting">
          <pos-icon name="chevron-right" :size="20" />
        </view>
      </view>

      <!-- 扫码区：整块可点 -->
      <view class="pos-card scan">
        <view class="scan__main" @click="scan">
          <view class="scan__icon">
            <pos-icon name="scan-line" :size="24" color="#FFFFFF" />
          </view>
          <view class="pos-grow">
            <view class="scan__title">扫描商品条码</view>
          </view>
        </view>
        <view class="scan__manual" @click="openInputCode">
          <pos-icon name="keyboard" :size="16" />
          <text class="pos-grow scan__manual-label">手动输入条码</text>
          <pos-icon name="chevron-right" :size="16" />
        </view>
      </view>

      <view class="pos-sect-head">
        <text class="pos-sect-title">购物车</text>
        <text class="pos-sect-meta">{{ cartQty }} 件 · 共 {{ cart.length }} 种</text>
      </view>

      <view v-if="!cart.length" class="pos-card pos-card--flat cart-empty">
        购物车为空
      </view>

      <view v-else class="pos-card pos-card--flat cart">
        <template v-for="(item, idx) in cart" :key="item.barcode">
          <view class="pos-divider" v-if="idx > 0"></view>
          <view class="cart-item" hover-class="row-hover" :hover-stay-time="80" @click="openRowMenu(item)">
            <image v-if="item.image" class="pos-thumb cart-thumb" :src="item.image" mode="aspectFill" />
            <view v-else class="pos-thumb pos-thumb--none cart-thumb">
              <pos-icon name="package" :size="20" />
            </view>
            <view class="pos-grow">
              <view class="cart-name">
                {{ item.name }}
                <text v-if="item.price !== item.priceOrig" class="pos-tag pos-tag--neutral cart-mod">改价</text>
              </view>
              <view class="cart-spec pos-num">
                <template v-if="item.unitType === 'weight'">¥{{ fmt(item.price) }}/斤 × {{ item.qty }}斤</template>
                <template v-else>{{ specLine(item) }}</template>
                <text v-if="isOver(item)" class="cart-warn"> · 库存仅 {{ item.stock }}</text>
              </view>
            </view>
            <view class="cart__right">
              <view class="cart__sub pos-amount">¥{{ fmt(lineTotal(item)) }}</view>
              <view v-if="item.unitType === 'weight'" class="cart__weigh" @click.stop="openWeigh(item, true)">改重</view>
              <view v-else class="pos-step cart-step">
                <view class="pos-step__btn" @click.stop="changeQty(item, -1)"><pos-icon name="minus" :size="12" /></view>
                <text class="pos-step__value">{{ item.qty }}</text>
                <view class="pos-step__btn pos-step__btn--plus" @click.stop="changeQty(item, 1)"><pos-icon name="plus" :size="12" /></view>
              </view>
            </view>
          </view>
        </template>
      </view>

      <template v-if="quickProducts.length">
        <view class="pos-sect-head">
          <text class="pos-sect-title">快捷商品</text>
        </view>
        <view class="quick-grid">
          <view
            v-for="p in quickProducts" :key="p.id"
            class="quick-item" hover-class="card-press" :hover-stay-time="80"
            @click="addProduct(p)"
          >
            <image v-if="p.image" class="quick-img" :src="p.image" mode="aspectFill" />
            <view v-else class="quick-img quick-img--none"><pos-icon name="package" :size="22" /></view>
            <text class="quick-name">{{ p.name }}</text>
            <text class="quick-price pos-num">¥{{ fmt(p.price) }}/{{ priceUnit(p) }}</text>
          </view>
        </view>
      </template>

      <!-- 结算条：固定在底部导航之上，始终可见 -->
      <view v-if="cart.length" class="settle">
        <view class="settle__sum">
          <view class="settle__label">合计 <text class="pos-num">{{ cartQty }}</text> 件</view>
          <view class="settle__amount pos-amount"><text class="pos-currency">¥</text>{{ fmt(totalYuan) }}</view>
        </view>
        <view class="pos-btn settle__btn" @click="settle">
          去结算
          <pos-icon name="arrow-right" :size="16" color="#FFFFFF" />
        </view>
      </view>
    </view>

    <pos-nav active="cashier" />

    <!-- 称重面板 -->
    <view v-if="weighTarget" class="mask" @click="weighTarget = null">
      <view class="sheet" @click.stop>
        <text class="sheet-title">{{ weighTarget.name }} · 输入重量</text>
        <text class="sheet-sub pos-num">¥{{ fmt(weighTarget.price) }}/斤</text>
        <input class="sheet-input pos-num" type="digit" focus v-model="weighInput" placeholder="0.00" placeholder-class="ui-ph" />
        <text class="sheet-amount pos-num">金额 ¥{{ fmt(weighAmount) }}</text>
        <view class="sheet-btns">
          <view class="btn-bone" @click="weighTarget = null">取消</view>
          <view class="btn-ink" @click="confirmWeigh">确认加入</view>
        </view>
      </view>
    </view>

    <!-- 手动输码面板 -->
    <view v-if="showInputCode" class="mask" @click="showInputCode = false">
      <view class="sheet" @click.stop>
        <text class="sheet-title">手动输入条码</text>
        <input class="sheet-input" focus v-model="inputCode" placeholder="条形码 / 秤码" placeholder-class="ui-ph" />
        <view class="sheet-btns">
          <view class="btn-bone" @click="showInputCode = false">取消</view>
          <view class="btn-ink" @click="confirmInputCode">查商品</view>
        </view>
      </view>
    </view>

    <!-- 改价面板：仅影响本单，结算后留痕 -->
    <view v-if="priceTarget" class="mask" @click="priceTarget = null">
      <view class="sheet" @click.stop>
        <text class="sheet-title">{{ priceTarget.name }} · 本单改价</text>
        <text class="sheet-sub pos-num">原价 ¥{{ fmt(priceTarget.priceOrig) }}</text>
        <input class="sheet-input pos-num" type="digit" focus v-model="priceInput" placeholder="0.00" placeholder-class="ui-ph" />
        <view class="sheet-btns">
          <view class="btn-bone" @click="priceTarget = null">取消</view>
          <view class="btn-ink" @click="confirmPrice">确认</view>
        </view>
      </view>
    </view>
    <pos-feedback />
  </view>
</template>

<script>
import { showModal, showToast, showActionSheet } from '@/utils/feedback.js'
import { select, esc } from '@/utils/db.js'
import { fmt, toCents, fromCents } from '@/utils/money.js'
import { lineCents } from '@/utils/checkout.js'
import { parseScaleCode } from '@/utils/scalecode.js'
import { dayProgress, rangeSince } from '@/utils/stats.js'
import { promptTargetEdit } from '@/utils/target.js'

/** 购物车跨页传递：结算页读取后负责写入订单，返回时由 done 标记清空 */
const CHECKOUT_CART_KEY = 'ts_checkout_cart'
const CHECKOUT_DONE_KEY = 'ts_checkout_done'

export default {
  data() {
    return {
      cart: [], quickProducts: [],
      dailyTarget: 0, todaySales: 0, todayOrders: 0,
      weighTarget: null, weighInput: '', weighReplace: false,
      showInputCode: false, inputCode: '',
      priceTarget: null, priceInput: ''
    }
  },
  onShow() {
    uni.hideTabBar({ animation: false })
    this._navigating = false // 从结算页返回后可再次结算
    // 结算页确认收款后写入完成标记：回到收银台清空购物车，避免重复结算
    if (uni.getStorageSync(CHECKOUT_DONE_KEY)) {
      uni.removeStorageSync(CHECKOUT_DONE_KEY)
      this.cart = []
    }
    this.loadQuick()
    this.loadTarget()
  },
  computed: {
    cartQty() {
      return this.cart.reduce((s, i) => s + i.qty, 0)
    },
    subtotalCents() {
      return this.cart.reduce((s, i) => s + lineCents(i), 0)
    },
    totalYuan() {
      return fromCents(this.subtotalCents)
    },
    todayTargetGap() {
      return Math.max(0, this.dailyTarget - this.todaySales)
    },
    weighAmount() {
      if (!this.weighTarget) return 0
      const jin = Number(this.weighInput) || 0
      return fromCents(Math.round(toCents(this.weighTarget.price) * jin))
    },
    progress() {
      return dayProgress(this.todaySales, this.dailyTarget)
    }
  },
  methods: {
    fmt,
    specLine(item) {
      const spec = item.spec ? `${item.spec} ` : ''
      const unit = item.unit || '件'
      return `${spec}${unit}装 · ¥${fmt(item.price)}`
    },
    goMore() {
      uni.navigateTo({ url: '/pages/more/more' })
    },
    /** 日目标设置入口（卡片右侧箭头）：直接弹出设置弹窗，无需跳转经营页 */
    goTargetSetting() {
      promptTargetEdit({ title: '每日营业额目标', key: 'daily_target', current: this.dailyTarget })
        .then(v => { if (v !== null) this.loadTarget() })
    },
    /** 今日销售额、订单数与日目标（功能 21） */
    async loadTarget() {
      try {
        const since = rangeSince('今日')
        const [rows, refunds, creditRows, setting] = await Promise.all([
          select(`SELECT COUNT(*) AS c, IFNULL(SUM(total), 0) AS s FROM orders WHERE created_at >= ${since} AND status = 'ok' AND pay_type != 'credit'`),
          select(`SELECT IFNULL(SUM(r.amount), 0) AS s FROM refunds r
                  JOIN orders o ON o.id = r.order_id
                  LEFT JOIN credit_ledger cl ON cl.order_id = o.id
                  WHERE r.created_at >= ${since} AND o.status = 'ok'
                    AND (o.pay_type != 'credit' OR (cl.status = 'settled' AND r.created_at > cl.settled_at))`),
          select(`SELECT IFNULL(SUM(amount), 0) AS s FROM credit_ledger WHERE status = 'settled' AND settled_at >= ${since}`),
          select(`SELECT value FROM settings WHERE key = 'daily_target'`)
        ])
        const grossCents = toCents(rows[0] && rows[0].s)
        const refundCents = toCents(refunds[0] && refunds[0].s)
        const creditCents = toCents(creditRows[0] && creditRows[0].s)
        // 现金口径：非赊账订单销售额（扣退款）+ 今日收款（赊账还款按收款时间计入）
        this.todaySales = fromCents(Math.max(0, grossCents - refundCents) + creditCents)
        this.todayOrders = Number(rows[0] && rows[0].c) || 0
        const t = Number(setting.length && setting[0].value)
        this.dailyTarget = Number.isFinite(t) && t > 0 ? t : 0
      } catch (e) {
        console.error('加载日目标失败', e)
      }
    },
    lineTotal(item) {
      return fromCents(lineCents(item))
    },
    /** 快捷商品价格单位：称重按斤，固定商品使用档案单位 */
    priceUnit(p) {
      if ((p.unit_type || 'fixed') === 'weight') return '斤'
      return p.unit || '件'
    },
    isOver(item) {
      return item.unitType !== 'weight' && item.qty > item.stock
    },
    async loadQuick() {
      try {
        this.quickProducts = await select('SELECT * FROM products WHERE is_quick = 1 AND is_active = 1 LIMIT 9')
      } catch (e) {
        console.error('快捷商品加载失败', e)
      }
    },
    scan() {
      uni.scanCode({
        success: res => this.handleBarcode(res.result),
        fail: () => {} // 用户取消/识别失败：静默返回
      })
    },
    async handleBarcode(barcode) {
      const code = String(barcode || '').trim()
      try {
        // 1. 固定商品码精确匹配（称重商品命中后弹底部重量面板）
        const rows = await select(
          `SELECT * FROM products WHERE barcode = ${esc(code)} AND is_active = 1`
        )
        if (rows.length) {
          this.addProduct(rows[0])
          return
        }
        // 2. 称重条码解析（功能 8）：秤签内嵌克重，按 PLU 关联商品后直接带重量加购
        if (await this.tryScaleCode(code)) return
        // 3. 兜底：快速建档
        uni.navigateTo({ url: `/pages/products/edit?barcode=${encodeURIComponent(code)}` })
      } catch (e) {
        console.error('查商品失败', e)
        showToast({ title: '查询失败', icon: 'none' })
      }
    },
    /** 称重条码（功能 8）：解析出 PLU 候选逐个匹配，命中即带重量加购并提示；未命中返回 false 走建档 */
    async tryScaleCode(code) {
      const cands = parseScaleCode(code)
      for (const c of cands) {
        const rows = await select(
          `SELECT * FROM products WHERE plu = ${esc(c.plu)} AND unit_type = 'weight' AND is_active = 1`
        )
        if (!rows.length) continue
        const p = rows[0]
        const item = this.cart.find(i => i.barcode === p.barcode)
        if (item) item.qty = Math.round((item.qty + c.jin) * 100) / 100
        else this.cart.push({ id: p.id, barcode: p.barcode, name: p.name, price: p.price, cost: p.cost, stock: p.stock, unitType: 'weight', priceOrig: p.price, spec: p.spec, unit: p.unit, image: p.image, qty: c.jin })
        showToast({ title: `${p.name} ${c.jin}斤 已加入`, icon: 'none' })
        return true
      }
      if (cands.length) {
        // 是秤码格式但没建档：提示去关联，不跳建档页（秤码是一次性打印码，不适合当商品条码存档）
        showToast({ title: '该秤码未关联商品，请在商品中填写秤码编码', icon: 'none', duration: 2500 })
        return true
      }
      return false
    },
    openInputCode() {
      this.inputCode = ''
      this.showInputCode = true
    },
    confirmInputCode() {
      const code = (this.inputCode || '').trim()
      if (!code) {
        showToast({ title: '请输入条码', icon: 'none' })
        return
      }
      this.showInputCode = false
      this.handleBarcode(code)
    },
    /** 统一加购入口：称重商品弹底部面板，普通商品直接加 */
    addProduct(p) {
      if ((p.unit_type || 'fixed') === 'weight') {
        this.openWeigh(p, false)
        return
      }
      const item = this.cart.find(i => i.barcode === p.barcode)
      if (item) item.qty++
      else this.cart.push({ id: p.id, barcode: p.barcode, name: p.name, price: p.price, cost: p.cost, stock: p.stock, unitType: 'fixed', priceOrig: p.price, spec: p.spec, unit: p.unit, image: p.image, qty: 1 })
    },
    /** 称重面板：replace=false 累加斤数，replace=true 覆盖斤数（购物车"改重"） */
    openWeigh(p, replace) {
      this.weighTarget = p
      this.weighReplace = replace
      this.weighInput = ''
    },
    confirmWeigh() {
      const jin = Number(this.weighInput)
      if (!jin || jin <= 0) {
        showToast({ title: '请输入大于 0 的重量（斤）', icon: 'none' })
        return
      }
      const p = this.weighTarget
      const item = this.cart.find(i => i.barcode === p.barcode)
      if (item) item.qty = this.weighReplace ? jin : item.qty + jin
      else this.cart.push({ id: p.id, barcode: p.barcode, name: p.name, price: p.price, cost: p.cost, stock: p.stock, unitType: 'weight', priceOrig: p.price, spec: p.spec, unit: p.unit, image: p.image, qty: jin })
      this.weighTarget = null
    },
    /** 点购物车行：按商品类型给出可用操作，保持行内简洁 */
    openRowMenu(item) {
      const actions = item.unitType === 'weight' ? ['改重', '改价', '删除'] : ['改价', '删除']
      showActionSheet({
        itemList: actions,
        success: res => {
          const act = actions[res.tapIndex]
          if (act === '改重') this.openWeigh(item, true)
          else if (act === '改价') this.openPriceEdit(item)
          else this.removeItem(item)
        }
      })
    },
    openPriceEdit(item) {
      this.priceTarget = item
      this.priceInput = String(item.price)
    },
    confirmPrice() {
      const n = Number(this.priceInput)
      if (!n || n <= 0) {
        showToast({ title: '请输入大于 0 的价格', icon: 'none' })
        return
      }
      this.priceTarget.price = n // priceOrig 保持不变，结算后留快照对比
      this.priceTarget = null
    },
    changeQty(item, d) {
      item.qty += d
      if (item.qty <= 0) this.removeItem(item)
    },
    removeItem(item) {
      this.cart = this.cart.filter(i => i.barcode !== item.barcode)
    },
    /** 结算前重查实时库存，通过后携带购物车进入独立结算页 */
    async settle() {
      if (!this.cart.length || this._navigating) return
      this._navigating = true
      const ids = this.cart.filter(i => i.unitType !== 'weight').map(i => i.id).join(',')
      if (ids) {
        try {
          const fresh = await select(`SELECT id, stock FROM products WHERE id IN (${ids})`)
          const stockOf = {}
          fresh.forEach(r => { stockOf[r.id] = r.stock })
          this.cart.forEach(i => { if (i.unitType !== 'weight') i.stock = stockOf[i.id] !== undefined ? stockOf[i.id] : 0 })
        } catch (e) {
          console.error('重查库存失败', e)
          showToast({ title: '库存查询失败', icon: 'none' })
          this._navigating = false
          return
        }
      }
      const shortage = this.cart.filter(i => i.unitType !== 'weight' && i.qty > i.stock)
      if (shortage.length) {
        showModal({
          title: '库存不足',
          content: shortage.map(i => `${i.name} 需${i.qty} 仅${i.stock}`).join('；'),
          showCancel: false
        })
        this._navigating = false
        return
      }
      uni.setStorageSync(CHECKOUT_CART_KEY, JSON.stringify({
        cart: this.cart,
        createdAt: Date.now()
      }))
      uni.navigateTo({ url: '/pages/checkout/checkout' })
    }
  }
}
</script>

<style lang="scss" scoped>
/* 收银台首屏布局：紧凑卡片、可一眼扫读的金额层级（与设计稿一致） */
.cash-topbar { padding: 31rpx 27rpx 15rpx; }
.cash-body { padding: 0 27rpx 15rpx; gap: 15rpx; padding-bottom: calc(108rpx + env(safe-area-inset-bottom) + 16rpx); }
.cash-body--settle { padding-bottom: 280rpx; }

.scan { background: var(--pos-paper-soft); }
.scan__main { display: flex; align-items: center; gap: 19rpx; padding: 13rpx 23rpx 13rpx 19rpx; min-height: 108rpx; }
.scan__icon {
  width: 77rpx; height: 77rpx; border-radius: 19rpx; flex-shrink: 0;
  display: flex; align-items: center; justify-content: center;
  background: var(--pos-primary); color: var(--pos-primary-foreground);
}
.scan__title { font-size: 33rpx; font-weight: 600; color: var(--pos-ink-900); line-height: 1.25; }
.scan__manual {
  display: flex; align-items: center; gap: 15rpx; width: 100%; height: 73rpx; padding: 0 23rpx;
  border-top: 1rpx solid rgba(22, 24, 29, 0.14); /* 手动输入分隔线需可辨识，比 line-soft 加深一档 */
  background: var(--pos-paper-soft); color: var(--pos-ink-700); font-size: 27rpx;
  box-sizing: border-box;
}
.scan__manual-label { text-align: left; font-weight: 500; }

.cart-empty {
  padding: 60rpx 20rpx; text-align: center;
  color: var(--pos-ink-500); font-size: 27rpx;
}
.cart-item { display: flex; align-items: center; gap: 17rpx; padding: 8rpx 23rpx; min-height: 88rpx; }
.cart-thumb { width: 73rpx; height: 73rpx; border-radius: 12rpx; }
.cart-name { font-size: 33rpx; font-weight: 600; color: var(--pos-ink-900); line-height: 1.3; display: flex; align-items: center; gap: 8rpx; }
.cart-mod { height: 40rpx; font-size: 27rpx; padding: 0 12rpx; }
.cart-spec { font-size: 27rpx; color: var(--pos-ink-500); line-height: 1.3; margin-top: 2rpx; }
.cart-warn { color: var(--pos-state-error); font-weight: 600; }
.cart__right { display: flex; flex-direction: column; align-items: flex-end; gap: 6rpx; flex-shrink: 0; }
.cart__sub { font-size: 31rpx; font-weight: 600; color: var(--pos-ink-900); line-height: 1.1; }
.cart__weigh {
  height: 46rpx; padding: 0 16rpx; border-radius: 12rpx; background: var(--pos-primary-50);
  border: 1rpx solid var(--pos-primary-100); color: var(--pos-primary-700); font-size: 27rpx; font-weight: 600;
  display: flex; align-items: center;
  position: relative;
}
.cart__weigh::after { content: ''; position: absolute; inset: -20rpx; }
.cart-step { height: 46rpx; border-radius: 12rpx; }
.cart-step .pos-step__btn { width: 46rpx; height: 46rpx; position: relative; }
.cart-step .pos-step__btn::after { content: ''; position: absolute; inset: -20rpx; }
.cart-step .pos-step__value { min-width: 38rpx; font-size: 27rpx; }

.quick-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 15rpx; }
.quick-item {
  display: flex; flex-direction: column; align-items: flex-start; gap: 2rpx; min-width: 0;
  padding: 12rpx 15rpx 13rpx; border: 1rpx solid var(--pos-border); border-radius: var(--pos-radius-medium);
  background: var(--pos-card); box-shadow: var(--pos-shadow-card);
  box-sizing: border-box;
}
.quick-img {
  width: 100%; height: 77rpx; object-fit: contain; border-radius: 8rpx; /* 嵌套圆角：外 23 - 内边距 15 ≈ 8 */
  background: var(--pos-paper-soft); margin-bottom: 4rpx;
}
.quick-img--none { display: flex; align-items: center; justify-content: center; color: var(--pos-primary-400); }
.quick-name {
  font-size: 27rpx; font-weight: 600; color: var(--pos-ink-900); line-height: 1.3;
  max-width: 100%; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
}
.quick-price { font-size: 27rpx; font-weight: 700; color: var(--pos-primary-600); line-height: 1.2; }

.settle {
  position: fixed; left: 27rpx; right: 27rpx; z-index: 55;
  bottom: calc(108rpx + env(safe-area-inset-bottom) + 15rpx);
  display: flex; align-items: center; gap: 23rpx; padding: 15rpx 19rpx;
  border: 1rpx solid var(--pos-border); border-radius: 31rpx; background: var(--pos-card);
  box-shadow: var(--pos-shadow-float); /* 固定结算条悬浮于内容之上 = Floating 层 */
  box-sizing: border-box;
}
.settle__sum { min-width: 0; flex: 1 1 auto; }
.settle__label { font-size: 27rpx; color: var(--pos-ink-500); line-height: 1.2; }
.settle__amount { font-size: 47rpx; line-height: 1.15; color: var(--pos-ink-900); }
.settle__btn { height: 88rpx; min-width: 238rpx; border-radius: var(--pos-radius-small); font-size: 30rpx; flex-shrink: 0; }

.sheet-input {
  margin-top: 24rpx; height: 96rpx; background: $c-paper-soft; border-radius: $r-md;
  padding: 0 24rpx; font-size: 41rpx; color: $c-ink-900; text-align: center;
}
.sheet-amount { font-size: 41rpx; font-weight: 700; color: $c-primary-600; text-align: center; margin-top: 20rpx; }
</style>
