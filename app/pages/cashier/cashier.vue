<template>
  <view class="screen">
    <!-- 顶栏：店铺标识 + 页面标题 + 更多入口 -->
    <view class="topbar cash-topbar">
      <view class="topbar-left">
        <view class="store">
          <uni-icons type="shop" size="18" color="#2563EB" />
        </view>
        <view class="topbar-titles">
          <view class="page-title">收银台</view>
          <view class="page-sub page-sub--truncate">{{ today }} · 本地离线收银</view>
        </view>
      </view>
      <view class="ui-iconbtn" hover-class="card-press" :hover-stay-time="80" @click="goMore">
        <uni-icons type="more-filled" size="20" color="#374151" />
      </view>
    </view>

    <view class="screen-body cash-body">
      <!-- 今日营业额 / 日目标（功能 21）：未设目标时显示设置入口 -->
      <view class="ui-card ui-card--ink rev" @longpress="editDailyTarget">
        <view class="rev-top">
          <view>
            <view class="rev-label">今日营业额</view>
            <view class="rev-amount ui-amount"><text class="ui-cur">¥</text>{{ fmt(todaySales) }}</view>
          </view>
          <view v-if="dailyTarget > 0" class="rev-goal">
            <view class="rev-goal-num ui-num">{{ progress ? progress.percent : 0 }}<text class="rev-goal-unit">%</text></view>
            <view class="rev-goal-label">日目标达成</view>
          </view>
          <view v-else class="rev-set" @click.stop="editDailyTarget">设置日目标</view>
        </view>
        <template v-if="dailyTarget > 0">
          <view class="rev-bar">
            <view class="rev-bar-fill" :style="{ width: `${progress ? progress.percent : 0}%` }"></view>
          </view>
          <view class="rev-foot">
            <text>目标 ¥{{ fmt(dailyTarget) }} · 已完成 {{ todayOrders }} 单</text>
            <text class="rev-gap">{{ progress && progress.reached ? '已达成 ✓' : `还差 ¥${fmt(todayTargetGap)}` }}</text>
          </view>
        </template>
        <view v-else class="rev-foot">
          <text>已完成 {{ todayOrders }} 单</text>
          <text class="rev-gap">长按可设日目标</text>
        </view>
      </view>

      <!-- 扫码区：整块可点，扫码是主动作 -->
      <view class="ui-card scan">
        <view class="scan-main" @click="scan">
          <view class="scan-icon">
            <uni-icons type="scan" size="22" color="#FFFFFF" />
          </view>
          <view class="ui-grow">
            <view class="scan-title">扫描商品条码</view>
            <view class="scan-sub">对准条码即可加入购物车</view>
          </view>
          <view class="scan-go">扫码</view>
        </view>
        <view class="scan-manual" @click="openInputCode">
          <uni-icons type="bars" size="14" color="#374151" />
          <text class="ui-grow scan-manual-label">手动输入条码</text>
          <text class="scan-hint">扫不出时手输</text>
          <uni-icons type="right" size="12" color="#9CA3AF" />
        </view>
      </view>

      <view class="ui-sect">
        <text class="ui-sect-title">购物车</text>
        <view v-if="cart.length" class="ui-row cart-head-right">
          <text class="ui-sect-meta">{{ cartQty }} 件 · 共 {{ cart.length }} 种</text>
          <text class="cart-clear" @click="clearCart">清空</text>
        </view>
      </view>

      <view v-if="!cart.length" class="empty cart-empty">扫码 / 输码 / 点快捷键加入商品</view>

      <view v-else class="ui-card ui-card--flat cart">
        <template v-for="(item, idx) in cart" :key="item.barcode">
          <view class="ui-divider" v-if="idx > 0"></view>
          <view class="cart-item" hover-class="row-hover" :hover-stay-time="80" @click="openRowMenu(item)">
            <view class="ui-thumb ui-thumb--sm cart-thumb">{{ item.name.slice(0, 1) }}</view>
            <view class="ui-grow">
              <view class="cart-name">
                {{ item.name }}
                <text v-if="item.price !== item.priceOrig" class="ui-tag ui-tag--neutral cart-mod">改价</text>
              </view>
              <view class="cart-spec ui-num">
                <template v-if="item.unitType === 'weight'">¥{{ fmt(item.price) }}/斤 × {{ item.qty }}斤</template>
                <template v-else>¥{{ fmt(item.price) }} × {{ item.qty }}</template>
                <text v-if="isOver(item)" class="cart-warn"> · 库存仅 {{ item.stock }}</text>
              </view>
            </view>
            <view class="cart-right">
              <view class="cart-sub ui-amount">¥{{ fmt(lineTotal(item)) }}</view>
              <view v-if="item.unitType === 'weight'" class="cart-weigh" @click.stop="openWeigh(item, true)">改重</view>
              <view v-else class="ui-step cart-step">
                <view class="ui-step__btn" @click.stop="changeQty(item, -1)"><uni-icons type="minus" size="12" color="#374151" /></view>
                <text class="ui-step__value">{{ item.qty }}</text>
                <view class="ui-step__btn ui-step__btn--plus" @click.stop="changeQty(item, 1)"><uni-icons type="plus" size="12" color="#1D4ED8" /></view>
              </view>
            </view>
          </view>
        </template>
      </view>
      <view v-if="cart.length" class="cart-hint">点商品行可改价或删除，按斤商品可改重</view>

      <template v-if="quickProducts.length">
        <view class="ui-sect">
          <text class="ui-sect-title">快捷商品</text>
          <text class="ui-sect-meta">常卖 · 一点即加</text>
        </view>
        <view class="quick-grid">
          <view
            v-for="p in quickProducts" :key="p.id"
            class="quick-item" hover-class="card-press" :hover-stay-time="80"
            @click="addProduct(p)"
          >
            <view class="quick-img">{{ p.name.slice(0, 1) }}</view>
            <view class="quick-name">{{ p.name }}</view>
            <view class="quick-price ui-num">¥{{ fmt(p.price) }}{{ p.unit_type === 'weight' ? '/斤' : '' }}</view>
          </view>
        </view>
      </template>

      <!-- 结算条：固定内容底部吸底，收银主动作一眼可见 -->
      <view class="settle">
        <view class="settle-sum">
          <view class="settle-label">合计 <text class="ui-num">{{ cartQty }}</text> 件</view>
          <view class="settle-amount ui-amount"><text class="ui-cur">¥</text>{{ fmt(totalYuan) }}</view>
        </view>
        <view class="ui-btn settle-btn" :class="{ 'is-off': !cart.length }" @click="settle">
          去结算
          <uni-icons type="right" size="14" color="#FFFFFF" />
        </view>
      </view>
    </view>

    <!-- 称重面板：按斤商品点选/扫码命中后输入重量 -->
    <view v-if="weighTarget" class="mask" @click="weighTarget = null">
      <view class="sheet" @click.stop>
        <text class="sheet-title">{{ weighTarget.name }} · 输入重量</text>
        <text class="sheet-sub ui-num">¥{{ fmt(weighTarget.price) }}/斤</text>
        <input class="sheet-input ui-num" type="digit" focus v-model="weighInput" placeholder="0.00" placeholder-class="ui-ph" />
        <text class="sheet-amount ui-num">金额 ¥{{ fmt(weighAmount) }}</text>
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
        <text class="sheet-sub ui-num">原价 ¥{{ fmt(priceTarget.priceOrig) }}（仅影响本单）</text>
        <input class="sheet-input ui-num" type="digit" focus v-model="priceInput" placeholder="0.00" placeholder-class="ui-ph" />
        <view class="sheet-btns">
          <view class="btn-bone" @click="priceTarget = null">取消</view>
          <view class="btn-ink" @click="confirmPrice">确认</view>
        </view>
      </view>
    </view>
  </view>
</template>

<script>
import { select, esc, transaction } from '@/utils/db.js'
import { fmt, toCents, fromCents } from '@/utils/money.js'
import { lineCents } from '@/utils/checkout.js'
import { parseScaleCode } from '@/utils/scalecode.js'
import { dayProgress, rangeSince } from '@/utils/stats.js'

/** 购物车跨页传递：结算页读取后负责写入订单，返回时由 done 标记清空 */
const CHECKOUT_CART_KEY = 'ts_checkout_cart'
const CHECKOUT_DONE_KEY = 'ts_checkout_done'

export default {
  data() {
    return {
      cart: [], quickProducts: [], today: '',
      dailyTarget: 0, todaySales: 0, todayOrders: 0,
      weighTarget: null, weighInput: '', weighReplace: false,
      showInputCode: false, inputCode: '',
      priceTarget: null, priceInput: ''
    }
  },
  onShow() {
    const d = new Date()
    this.today = `${d.getMonth() + 1}月${d.getDate()}日`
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
    goMore() {
      uni.navigateTo({ url: '/pages/more/more' })
    },
    /** 今日销售额、订单数与日目标（功能 21） */
    async loadTarget() {
      try {
        const since = rangeSince('今日')
        const [rows, setting] = await Promise.all([
          select(`SELECT COUNT(*) AS c, IFNULL(SUM(total), 0) AS s FROM orders WHERE created_at >= ${since} AND status = 'ok'`),
          select(`SELECT value FROM settings WHERE key = 'daily_target'`)
        ])
        this.todaySales = Number(rows[0] && rows[0].s) || 0
        this.todayOrders = Number(rows[0] && rows[0].c) || 0
        const t = Number(setting.length && setting[0].value)
        this.dailyTarget = Number.isFinite(t) && t > 0 ? t : 0
      } catch (e) {
        console.error('加载日目标失败', e)
      }
    },
    editDailyTarget() {
      uni.showModal({
        title: '每日营业额目标',
        content: '收银页顶部显示进度，设为 0 隐藏',
        editable: true,
        placeholderText: String(this.dailyTarget || ''),
        success: async r => {
          if (!r.confirm) return
          const v = Number(r.content)
          if (!(v >= 0)) {
            uni.showToast({ title: '请输入有效金额', icon: 'none' })
            return
          }
          try {
            await transaction([
              `INSERT OR REPLACE INTO settings (key, value) VALUES ('daily_target', ${esc(String(v))})`
            ])
            this.dailyTarget = v
            uni.showToast({ title: '已保存', icon: 'success' })
          } catch (e) {
            console.error('保存日目标失败', e)
            uni.showToast({ title: '保存失败', icon: 'none' })
          }
        }
      })
    },
    lineTotal(item) {
      return fromCents(lineCents(item))
    },
    isOver(item) {
      return item.unitType !== 'weight' && item.qty > item.stock
    },
    async loadQuick() {
      try {
        this.quickProducts = await select('SELECT * FROM products WHERE is_quick = 1 AND is_active = 1 LIMIT 8')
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
        uni.showToast({ title: '查询失败', icon: 'none' })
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
        else this.cart.push({ id: p.id, barcode: p.barcode, name: p.name, price: p.price, cost: p.cost, stock: p.stock, unitType: 'weight', priceOrig: p.price, qty: c.jin })
        uni.showToast({ title: `${p.name} ${c.jin}斤 已加入`, icon: 'none' })
        return true
      }
      if (cands.length) {
        // 是秤码格式但没建档：提示去关联，不跳建档页（秤码是一次性打印码，不适合当商品条码存档）
        uni.showToast({ title: '该秤码未关联商品，请在商品中填写秤码编码', icon: 'none', duration: 2500 })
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
        uni.showToast({ title: '请输入条码', icon: 'none' })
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
      else this.cart.push({ id: p.id, barcode: p.barcode, name: p.name, price: p.price, cost: p.cost, stock: p.stock, unitType: 'fixed', priceOrig: p.price, qty: 1 })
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
        uni.showToast({ title: '请输入大于 0 的重量（斤）', icon: 'none' })
        return
      }
      const p = this.weighTarget
      const item = this.cart.find(i => i.barcode === p.barcode)
      if (item) item.qty = this.weighReplace ? jin : item.qty + jin
      else this.cart.push({ id: p.id, barcode: p.barcode, name: p.name, price: p.price, cost: p.cost, stock: p.stock, unitType: 'weight', priceOrig: p.price, qty: jin })
      this.weighTarget = null
    },
    /** 点购物车行：按商品类型给出可用操作，保持行内简洁 */
    openRowMenu(item) {
      const actions = item.unitType === 'weight' ? ['改重', '改价', '删除'] : ['改价', '删除']
      uni.showActionSheet({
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
        uni.showToast({ title: '请输入大于 0 的价格', icon: 'none' })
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
    clearCart() {
      uni.showModal({
        title: '清空购物车',
        content: `将移除 ${this.cart.length} 种商品，确认？`,
        success: r => { if (r.confirm) this.cart = [] }
      })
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
          uni.showToast({ title: '库存查询失败', icon: 'none' })
          this._navigating = false
          return
        }
      }
      const shortage = this.cart.filter(i => i.unitType !== 'weight' && i.qty > i.stock)
      if (shortage.length) {
        uni.showModal({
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
.cash-topbar { padding: 10rpx 28rpx 16rpx; }
.cash-body { padding: 0 28rpx 16rpx; gap: 16rpx; padding-bottom: 152rpx; }
.store {
  width: 68rpx; height: 68rpx; border-radius: $r-md; flex-shrink: 0;
  background: $c-primary-50; border: 1rpx solid $c-primary-100;
  display: flex; align-items: center; justify-content: center;
}

/* 营业额卡 */
.rev { padding: 22rpx 28rpx 24rpx; }
.rev-top { display: flex; align-items: flex-start; justify-content: space-between; gap: 24rpx; }
.rev-label { font-size: 22rpx; letter-spacing: 0.06em; color: rgba(255, 255, 255, 0.66); margin-bottom: 6rpx; }
.rev-amount { font-size: 58rpx; line-height: 1.05; color: #fff; white-space: nowrap; }
.rev-goal { text-align: right; flex-shrink: 0; padding-top: 4rpx; }
.rev-goal-num { font-size: 42rpx; font-weight: 700; line-height: 1.1; color: $c-primary-200; }
.rev-goal-unit { font-size: 24rpx; margin-left: 2rpx; }
.rev-goal-label { font-size: 20rpx; color: rgba(255, 255, 255, 0.66); letter-spacing: 0.04em; }
.rev-set {
  flex-shrink: 0; padding: 10rpx 20rpx; border-radius: $r-full;
  border: 1rpx solid rgba(255, 255, 255, 0.28); color: #fff; font-size: 22rpx;
}
.rev-bar { height: 10rpx; border-radius: $r-full; background: rgba(255, 255, 255, 0.18); margin-top: 20rpx; overflow: hidden; }
.rev-bar-fill { height: 100%; border-radius: $r-full; background: $c-primary-400; transition: width 0.3s ease; }
.rev-foot {
  display: flex; align-items: center; justify-content: space-between; gap: 16rpx;
  margin-top: 14rpx; font-size: 20rpx; color: rgba(255, 255, 255, 0.66);
  font-variant-numeric: tabular-nums;
}
.rev-gap { color: $c-primary-300; font-size: 22rpx; font-weight: 700; }

/* 扫码卡 */
.scan { overflow: hidden; background: $c-paper-soft; }
.scan-main { display: flex; align-items: center; gap: 20rpx; padding: 18rpx 24rpx 18rpx 20rpx; min-height: 112rpx; }
.scan-icon {
  width: 80rpx; height: 80rpx; border-radius: $r-md; flex-shrink: 0;
  display: flex; align-items: center; justify-content: center;
  background: $c-primary-500; color: #fff;
}
.scan-title { font-size: 28rpx; font-weight: 600; color: $c-ink-900; line-height: 1.25; }
.scan-sub { font-size: 22rpx; color: $c-ink-500; margin-top: 2rpx; }
.scan-go {
  flex-shrink: 0; height: 60rpx; padding: 0 26rpx; border-radius: $r-full;
  background: $c-primary-500; color: #fff; font-size: 24rpx; font-weight: 600;
  display: flex; align-items: center; justify-content: center;
}
.scan-manual {
  display: flex; align-items: center; gap: 16rpx; height: 76rpx; padding: 0 24rpx;
  border-top: 1rpx solid $c-line-soft; background: $c-paper-soft; color: $c-ink-700; font-size: 24rpx;
}
.scan-manual-label { text-align: left; font-weight: 500; }
.scan-hint { font-size: 22rpx; color: $c-ink-400; }

/* 购物车 */
.cart-empty { padding: 60rpx 0; }
.cart-head-right { gap: 16rpx; }
.cart-clear { font-size: 22rpx; font-weight: 600; color: $c-error; }
.cart-hint { font-size: 20rpx; color: $c-ink-400; padding: 0 4rpx; margin-top: -6rpx; }
.cart { overflow: hidden; }
.cart-item { display: flex; align-items: center; gap: 18rpx; padding: 10rpx 24rpx; min-height: 104rpx; }
.cart-name { font-size: 28rpx; font-weight: 600; color: $c-ink-900; line-height: 1.3; display: flex; align-items: center; gap: 10rpx; }
.cart-mod { height: 30rpx; font-size: 18rpx; padding: 0 8rpx; }
.cart-spec { font-size: 20rpx; color: $c-ink-400; line-height: 1.3; margin-top: 4rpx; }
.cart-warn { color: $c-error; font-weight: 600; }
.cart-right { display: flex; flex-direction: column; align-items: flex-end; gap: 8rpx; flex-shrink: 0; }
.cart-sub { font-size: 28rpx; font-weight: 600; color: $c-ink-900; line-height: 1.1; }
.cart-weigh {
  height: 44rpx; padding: 0 18rpx; border-radius: $r-sm; background: $c-primary-50;
  border: 1rpx solid $c-primary-100; color: $c-primary-700; font-size: 22rpx; font-weight: 600;
  display: flex; align-items: center;
}
.cart-step { height: 44rpx; }
.cart-step .ui-step__btn { width: 44rpx; height: 44rpx; }
.cart-step .ui-step__value { min-width: 36rpx; font-size: 22rpx; }

/* 快捷商品 */
.quick-grid { display: flex; gap: 16rpx; }
.quick-item {
  flex: 1 1 0; min-width: 0; display: flex; flex-direction: column; align-items: flex-start; gap: 2rpx;
  padding: 12rpx 16rpx 14rpx; border: 1rpx solid $c-line; border-radius: $r-lg;
  background: #fff; box-shadow: $shadow-card;
  transition: transform 120ms ease;
}
.quick-img {
  width: 100%; height: 76rpx; border-radius: $r-sm; background: $c-paper-soft;
  color: $c-primary-500; font-size: 30rpx; font-weight: 700;
  display: flex; align-items: center; justify-content: center; margin-bottom: 4rpx;
}
.quick-name { font-size: 24rpx; font-weight: 600; color: $c-ink-900; max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; line-height: 1.3; }
.quick-price { font-size: 24rpx; font-weight: 700; color: $c-primary-600; line-height: 1.2; }

/* 结算条：固定在页面底部（原生 tabBar 之上），收银主动作始终可见 */
.settle {
  position: fixed; left: 28rpx; right: 28rpx; bottom: 16rpx; z-index: 20;
  display: flex; align-items: center; gap: 24rpx; padding: 16rpx 20rpx;
  border: 1rpx solid $c-line; border-radius: $r-lg; background: #fff; box-shadow: $shadow-float;
}
.settle-sum { min-width: 0; flex: 1 1 auto; }
.settle-label { font-size: 22rpx; color: $c-ink-500; line-height: 1.2; }
.settle-amount { font-size: 48rpx; line-height: 1.15; color: $c-ink-900; }
.settle-btn { height: 92rpx; min-width: 248rpx; font-size: 32rpx; flex-shrink: 0; }
.settle-btn.is-off { opacity: 0.45; }

/* 页内 sheet 输入（骨架在 App.vue 全局） */
.sheet-input {
  margin-top: 24rpx; height: 96rpx; background: $c-paper-soft; border-radius: $r-md;
  padding: 0 24rpx; font-size: 40rpx; color: $c-ink-900; text-align: center;
}
.sheet-amount { font-size: 40rpx; font-weight: 700; color: $c-primary-600; text-align: center; margin-top: 20rpx; }
</style>
