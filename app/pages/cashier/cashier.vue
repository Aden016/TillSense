<template>
  <view class="page" :class="{ landscape: screenLandscape }">
    <view class="topbar">
      <view class="masthead">
        <text class="masthead-title">收 银</text>
        <text class="masthead-sub">{{ today }}</text>
      </view>
      <view v-if="canLockOrientation" class="orientation-btn" @click="toggleOrientation">
        {{ screenLandscape ? '竖屏' : '横屏' }}
      </view>
    </view>

    <view class="cashier-layout">
      <view class="cashier-main">
        <!-- 日目标进度条（功能 21）：设了目标才显示，长按改目标 -->
        <view v-if="dailyTarget > 0 && progress" class="target-card" @longpress="editDailyTarget">
          <view class="t-head">
            <text class="t-label">今日目标 ¥{{ fmt(dailyTarget) }}</text>
            <text class="t-state num" :class="{ ok: progress.reached }">
              {{ progress.reached ? '已达成 ✓' : `¥${fmt(todaySales)} · ${progress.percent}%` }}
            </text>
          </view>
          <view class="t-bar">
            <view class="t-fill" :style="{ width: `${progress.percent}%` }"></view>
          </view>
        </view>

        <view class="scan-row">
          <button class="btn-ink scan-btn" @click="scan">扫 条 码</button>
          <button class="btn-bone manual-btn" @click="openInputCode">输 码</button>
        </view>

        <!-- 快捷商品区：横向滑动，称重商品点选弹重量面板 -->
        <scroll-view v-if="quickProducts.length" scroll-x class="quick-bar">
          <view
            v-for="p in quickProducts" :key="p.id"
            class="quick-chip btn-bone"
            @click="addProduct(p)"
          >
            <text class="quick-name">{{ p.name }}</text>
            <text class="quick-price num">¥{{ fmt(p.price) }}{{ p.unit_type === 'weight' ? '/斤' : '' }}</text>
          </view>
        </scroll-view>

        <view v-if="!cart.length" class="empty">扫码 / 输码 / 点快捷键加入商品</view>

        <view v-if="cart.length" class="cart-list">
          <view
            v-for="(item, idx) in cart" :key="item.barcode"
            class="cart-row fade-up" :class="{ over: isOver(item) }"
            :style="{ animationDelay: `${idx * 30}ms` }"
            @longpress="openPriceEdit(item)"
          >
            <view class="info">
              <text class="name">
                {{ item.name }}
                <text v-if="item.price !== item.priceOrig" class="mod-tag">改价</text>
              </text>
              <text class="sub num">
                <template v-if="item.unitType === 'weight'">¥{{ fmt(item.price) }}/斤 × {{ item.qty }}斤 = </template>
                <template v-else>¥{{ fmt(item.price) }} × {{ item.qty }} = </template>
                ¥{{ fmt(lineTotal(item)) }}
              </text>
              <text v-if="isOver(item)" class="warn">库存仅 {{ item.stock }}</text>
            </view>
            <view class="ops">
              <template v-if="item.unitType === 'weight'">
                <view class="op btn-bone" @click="openWeigh(item, true)">改重</view>
              </template>
              <template v-else>
                <view class="op btn-bone" @click="changeQty(item, -1)">−</view>
                <view class="op btn-bone" @click="changeQty(item, 1)">＋</view>
              </template>
              <view class="op del" @click="removeItem(item)">删</view>
            </view>
          </view>
        </view>
      </view>
      <view class="cashier-checkout">
        <view class="ledger">
          <text class="ledger-label">合计</text>
          <text class="ledger-num num">¥{{ fmt(totalYuan) }}</text>
        </view>
        <view class="footer-btns">
          <view class="btn-bone clear" @click="clearCart">清空</view>
          <view class="btn-ink settle" @click="settle">去 结 算</view>
        </view>
        <text v-if="screenLandscape" class="landscape-hint">横屏收银模式 · 适合手机支架</text>
      </view>
    </view>

    <!-- 称重面板：底部半屏，确认后立即回购物车 -->
    <view v-if="weighTarget" class="mask" @click="weighTarget = null">
      <view class="sheet" @click.stop>
        <text class="sheet-title">{{ weighTarget.name }} · 输入重量</text>
        <text class="sheet-sub num">¥{{ fmt(weighTarget.price) }}/斤</text>
        <input class="sheet-input num" type="digit" focus v-model="weighInput" placeholder="0.00" />
        <text class="sheet-amount num">金额 ¥{{ fmt(weighAmount) }}</text>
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
        <input class="sheet-input" focus v-model="inputCode" placeholder="条形码" />
        <view class="sheet-btns">
          <view class="btn-bone" @click="showInputCode = false">取消</view>
          <view class="btn-ink" @click="confirmInputCode">查商品</view>
        </view>
      </view>
    </view>

    <!-- 改价面板（长按购物车行触发，仅影响本单） -->
    <view v-if="priceTarget" class="mask" @click="priceTarget = null">
      <view class="sheet" @click.stop>
        <text class="sheet-title">{{ priceTarget.name }} · 本单改价</text>
        <text class="sheet-sub num">原价 ¥{{ fmt(priceTarget.priceOrig) }}（仅影响本单）</text>
        <input class="sheet-input num" type="digit" focus v-model="priceInput" placeholder="0.00" />
        <view class="sheet-btns">
          <view class="btn-bone" @click="priceTarget = null">取消</view>
          <view class="btn-ink" @click="confirmPrice">确认</view>
        </view>
      </view>
    </view>

    <!-- 结算面板：优惠/抹零/四支付/找零 -->
    <view v-if="showSettle" class="mask" @click="showSettle = false">
      <view class="sheet" @click.stop>
        <text class="sheet-title">结 算</text>
        <view class="settle-row">
          <text>原价合计</text>
          <text class="num">¥{{ fmt(fromCents(subtotalCents)) }}</text>
        </view>
        <view class="settle-row">
          <text>整单优惠</text>
          <view class="seg">
            <view class="seg-item" :class="{ on: discountMode === 'none' }" @click="discountMode = 'none'">无</view>
            <view class="seg-item" :class="{ on: discountMode === 'rate' }" @click="discountMode = 'rate'">打折</view>
            <view class="seg-item" :class="{ on: discountMode === 'cut' }" @click="discountMode = 'cut'">直减</view>
          </view>
        </view>
        <view v-if="discountMode === 'rate'" class="settle-row">
          <text>折扣率%（90 = 9 折）</text>
          <input type="number" v-model="rateInput" />
        </view>
        <view v-if="discountMode === 'cut'" class="settle-row">
          <text>直减金额 ¥</text>
          <input type="digit" v-model="cutInput" placeholder="0.00" />
        </view>
        <view class="settle-row">
          <text>抹零（去尾到角）</text>
          <switch :checked="roundOffOn" style="transform: scale(0.8)" @change="e => roundOffOn = e.detail.value" />
        </view>
        <view class="pay-row">
          <view
            v-for="p in payOptions" :key="p.key"
            class="pay-chip" :class="{ on: payType === p.key }"
            @click="payType = p.key"
          >{{ p.name }}</view>
        </view>
        <view v-if="payType === 'cash'" class="cash-area">
          <view class="settle-row">
            <text>实收金额 ¥</text>
            <input type="digit" v-model="cashInput" placeholder="选填" />
          </view>
          <text v-if="cashShort" class="cash-warn num">实收不足，还差 ¥{{ fmt(changeOwe) }}</text>
          <text v-else-if="cashInput !== ''" class="cash-change num">找零 ¥{{ fmt(changeYuan) }}</text>
        </view>
        <!-- 赊账（功能 29）：必填客户名，结算后记入赊账本 -->
        <view v-if="payType === 'credit'" class="cash-area">
          <view class="settle-row">
            <text>客户名</text>
            <input type="text" v-model="creditName" placeholder="谁欠的，必填" />
          </view>
        </view>
        <view class="ledger-line">
          <text>应付</text>
          <text class="payable num">¥{{ fmt(fromCents(payableCents)) }}</text>
        </view>
        <view class="sheet-btns">
          <view class="btn-bone" @click="showSettle = false">取消</view>
          <view class="btn-ink" @click="confirmSettle">确认结算</view>
        </view>
      </view>
    </view>

    <!-- 结算成功面板 -->
    <view v-if="showSuccess" class="mask">
      <view class="sheet" @click.stop>
        <text class="sheet-title">已结算</text>
        <text class="success-amount num">{{ lastReceipt ? lastReceipt.total : '' }}</text>
        <text class="sheet-sub center">小票为图片，可长按保存或转发微信</text>
        <view class="sheet-btns col">
          <view class="btn-ink" @click="generateReceipt">生成小票</view>
          <view class="btn-bone" @click="saveReceipt">保存到相册</view>
          <view class="sheet-cancel-text" @click="closeSuccess">完成</view>
        </view>
      </view>
    </view>

    <!-- 隐藏小票画布：离屏绘制 -->
    <canvas canvas-id="receiptCanvas" class="receipt-canvas" :style="{ width: '300px', height: receiptH + 'px' }" />
  </view>
</template>

<script>
import { select, esc, transaction } from '@/utils/db.js'
import { fmt, toCents, fromCents } from '@/utils/money.js'
import { findShortage, buildSettleSqls, lineCents } from '@/utils/checkout.js'
import { roundOffToJiao, applyOrderDiscount } from '@/utils/discount.js'
import { buildReceiptData } from '@/utils/receipt.js'
import { buildOpLogSql } from '@/utils/oplog.js'
import { buildCreditCreateSqls } from '@/utils/credit.js'
import { parseScaleCode } from '@/utils/scalecode.js'
import { dayProgress, rangeSince } from '@/utils/stats.js'

const PAY_OPTIONS = [
  { key: 'cash', name: '现金' },
  { key: 'wechat', name: '微信' },
  { key: 'alipay', name: '支付宝' },
  { key: 'credit', name: '赊账' }
]

export default {
  data() {
    return {
      cart: [], quickProducts: [], settling: false, today: '',
      creditName: '',
      // 日目标（功能 21）：settings 表 daily_target + 今日销售额
      dailyTarget: 0, todaySales: 0,
      // 加购侧面板
      weighTarget: null, weighInput: '', weighReplace: false,
      showInputCode: false, inputCode: '',
      priceTarget: null, priceInput: '',
      // 结算面板
      showSettle: false, discountMode: 'none', rateInput: '90', cutInput: '',
      roundOffOn: true, payType: 'cash', cashInput: '', payOptions: PAY_OPTIONS,
      // 成功面板与小票
      showSuccess: false, lastReceipt: null, receiptTempPath: '', receiptH: 400,
      // 横屏收银模式
      canLockOrientation: false, screenLandscape: false
    }
  },
  onLoad() {
    this.initOrientation()
  },
  onUnload() {
    if (this._onWindowResize && uni.offWindowResize) {
      uni.offWindowResize(this._onWindowResize)
      this._onWindowResize = null
    }
  },
  onShow() {
    const d = new Date()
    this.today = `${d.getMonth() + 1}月${d.getDate()}日`
    this.syncOrientation()
    this.loadQuick()
    this.loadTarget()
  },
  computed: {
    subtotalCents() {
      return this.cart.reduce((s, i) => s + lineCents(i), 0)
    },
    totalYuan() {
      return fromCents(this.subtotalCents)
    },
    /** 应付（分）：优惠 + 抹零；输入非法时为 0 并由 confirmSettle 拦截 */
    payableCents() {
      try {
        let final = applyOrderDiscount({
          subtotalCents: this.subtotalCents,
          discountRate: this.discountMode === 'rate' ? (Number(this.rateInput) || null) : null,
          directCut: this.discountMode === 'cut' && this.cutInput !== '' ? Number(this.cutInput) : null
        }).finalCents
        if (this.roundOffOn) final = roundOffToJiao(final)
        return final
      } catch (e) {
        return 0
      }
    },
    discountCents() {
      return this.subtotalCents - this.payableCents
    },
    cashCents() {
      return this.cashInput === '' ? null : toCents(Number(this.cashInput))
    },
    cashShort() {
      return this.cashCents !== null && this.cashCents < this.payableCents
    },
    changeYuan() {
      return this.cashCents !== null && !this.cashShort ? fromCents(this.cashCents - this.payableCents) : 0
    },
    changeOwe() {
      return this.cashShort ? fromCents(this.payableCents - this.cashCents) : 0
    },
    weighAmount() {
      if (!this.weighTarget) return 0
      const jin = Number(this.weighInput) || 0
      return fromCents(Math.round(toCents(this.weighTarget.price) * jin))
    },
    /** 日目标进度（未设目标时 null，进度条隐藏） */
    progress() {
      return dayProgress(this.todaySales, this.dailyTarget)
    }
  },
  methods: {
    fmt,
    fromCents,
    initOrientation() {
      const plusScreen = typeof plus !== 'undefined' && plus ? plus.screen : null
      this.canLockOrientation = !!(plusScreen && typeof plusScreen.lockOrientation === 'function')
      if (typeof uni.onWindowResize === 'function') {
        this._onWindowResize = () => this.syncOrientation()
        uni.onWindowResize(this._onWindowResize)
      }
      this.syncOrientation()
      if (this.canLockOrientation) this.restoreOrientation()
    },
    syncOrientation() {
      try {
        const info = uni.getSystemInfoSync()
        this.screenLandscape = Number(info.windowWidth) > Number(info.windowHeight)
      } catch (e) {
        this.screenLandscape = false
      }
    },
    async restoreOrientation() {
      try {
        const rows = await select(`SELECT value FROM settings WHERE key = 'screen_orientation'`)
        if (rows.length && rows[0].value === 'landscape') {
          plus.screen.lockOrientation('landscape-primary')
          setTimeout(() => this.syncOrientation(), 250)
        } else if (rows.length && rows[0].value === 'portrait') {
          plus.screen.lockOrientation('portrait-primary')
          setTimeout(() => this.syncOrientation(), 250)
        }
      } catch (e) {
        console.error('恢复屏幕方向失败', e)
      }
    },
    async toggleOrientation() {
      if (!this.canLockOrientation) return
      const nextLandscape = !this.screenLandscape
      try {
        plus.screen.lockOrientation(nextLandscape ? 'landscape-primary' : 'portrait-primary')
        await transaction([
          `INSERT OR REPLACE INTO settings (key, value)
           VALUES ('screen_orientation', ${esc(nextLandscape ? 'landscape' : 'portrait')})`
        ])
        setTimeout(() => this.syncOrientation(), 250)
        uni.showToast({ title: nextLandscape ? '已切换横屏' : '已切换竖屏', icon: 'none' })
      } catch (e) {
        console.error('切换屏幕方向失败', e)
        uni.showToast({ title: '切换失败', icon: 'none' })
      }
    },
    /** 今日销售额 + 日目标（功能 21）。口径：status='ok' 订单合计减退款冲减 */
    async loadTarget() {
      try {
        const since = rangeSince('今日')
        const [rows, refundRows, setting] = await Promise.all([
          select(`SELECT IFNULL(SUM(total), 0) AS s FROM orders WHERE created_at >= ${since} AND status = 'ok'`),
          select(
            `SELECT IFNULL(SUM(r.amount), 0) AS s FROM refunds r
             JOIN orders o ON o.id = r.order_id
             WHERE r.created_at >= ${since} AND o.status = 'ok'`
          ),
          select(`SELECT value FROM settings WHERE key = 'daily_target'`)
        ])
        this.todaySales = Math.max(0,
          (Number(rows[0] && rows[0].s) || 0) - (Number(refundRows[0] && refundRows[0].s) || 0)
        )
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
      this.cart = []
    },
    async settle() {
      if (!this.cart.length) return
      // 结算时刻重查实时库存（称重商品不参与库存管理）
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
          return
        }
      }
      const shortage = findShortage(this.cart)
      if (shortage.length) {
        uni.showModal({
          title: '库存不足',
          content: shortage.map(i => `${i.name} 需${i.qty} 仅${i.stock}`).join('；'),
          showCancel: false
        })
        return
      }
      this.showSettle = true
    },
    async confirmSettle() {
      if (this.payableCents <= 0) {
        uni.showToast({ title: '应付金额为 0，请检查优惠设置', icon: 'none' })
        return
      }
      if (this.payType === 'cash' && this.cashShort) {
        uni.showToast({ title: '实收金额不足', icon: 'none' })
        return
      }
      if (this.payType === 'credit' && !this.creditName.trim()) {
        uni.showToast({ title: '请填写赊账客户名', icon: 'none' })
        return
      }
      if (this.settling) return
      this.settling = true
      uni.showLoading({ title: '结算中', mask: true })
      try {
        const now = Date.now()
        const snapshot = this.cart.map(i => ({ ...i }))
        const sqls = buildSettleSqls(this.cart, this.payType, now, { discountCents: this.discountCents })
        // 改价行留痕（功能 25，功能 4 尾巴）：price 与 priceOrig 不一致即视为本单改价
        for (const i of snapshot) {
          if (i.price !== i.priceOrig) {
            sqls.push(buildOpLogSql('改价', i.name, `¥${i.priceOrig} → ¥${i.price}`, now))
          }
        }
        await transaction(sqls) // 失败整体回滚，购物车保留
        const rows = await select('SELECT * FROM orders ORDER BY id DESC LIMIT 1')
        // 赊账记账（功能 29）：结算成功后单独事务，失败提示手工补记（订单已成立，不回滚）
        if (this.payType === 'credit') {
          try {
            await transaction(buildCreditCreateSqls(this.creditName, rows[0].total, `订单#${rows[0].id}`, rows[0].id, now))
          } catch (e2) {
            console.error('赊账记账失败', e2)
            uni.showToast({ title: '赊账记账失败，请到赊账本手工登记', icon: 'none' })
          }
        }
        this.lastReceipt = buildReceiptData(rows[0], snapshot)
        this.receiptTempPath = ''
        this.showSettle = false
        this.showSuccess = true
        this.cart = []
        this.loadTarget()   // 刷新今日目标进度
      } catch (e) {
        console.error('结算失败', e)
        uni.showToast({ title: '结算失败', icon: 'none' })
      } finally {
        this.settling = false
        uni.hideLoading()
      }
    },
    closeSuccess() {
      this.showSuccess = false
      this.lastReceipt = null
      this.receiptTempPath = ''
      this.discountMode = 'none'
      this.rateInput = '90'
      this.cutInput = ''
      this.cashInput = ''
      this.creditName = ''
      this.payType = 'cash'
      this.roundOffOn = true
    },
    /** 离屏绘制小票后回调 done */
    drawReceipt(done) {
      const d = this.lastReceipt
      if (!d) return
      const W = 300, pad = 16, LH = 20
      const rows = 3 + d.lines.length + (d.discount ? 1 : 0) + 4
      this.receiptH = rows * LH + 30
      this.$nextTick(() => {
        // App-plus webview 内 canvas 尺寸变更是异步的，$nextTick 不够，再延迟 200ms 确保换高生效
        setTimeout(() => {
          const ctx = uni.createCanvasContext('receiptCanvas', this)
          ctx.setFillStyle('#ffffff')
          ctx.fillRect(0, 0, W, this.receiptH)
          ctx.setFillStyle('#111111')
          ctx.setFontSize(16)
          ctx.setTextAlign('center')
          ctx.fillText(d.title, W / 2, 30)
          ctx.setFontSize(11)
          ctx.setTextAlign('left')
          ctx.fillText(d.orderNo, pad, 54)
          ctx.fillText(d.time, pad, 54 + LH)
          let y = 54 + LH * 2
          ctx.fillText('------------------------------', pad, y)
          y += LH
          d.lines.forEach(l => {
            const name = l.name.length > 10 ? l.name.slice(0, 10) + '…' : l.name
            ctx.fillText(`${name}${l.changed ? '（改价）' : ''} ${l.qty}`, pad, y)
            ctx.setTextAlign('right')
            ctx.fillText(l.amount, W - pad, y)
            ctx.setTextAlign('left')
            y += LH
          })
          if (d.discount) {
            ctx.setTextAlign('right')
            ctx.fillText(d.discount, W - pad, y)
            ctx.setTextAlign('left')
            y += LH
          }
          ctx.fillText('------------------------------', pad, y)
          y += LH
          ctx.setFontSize(14)
          ctx.fillText('合计', pad, y)
          ctx.setTextAlign('right')
          ctx.fillText(d.total, W - pad, y)
          ctx.setTextAlign('left')
          ctx.setFontSize(11)
          y += LH
          ctx.fillText(`支付方式：${d.pay}`, pad, y)
          y += LH
          ctx.setTextAlign('center')
          ctx.fillText('谢谢惠顾', W / 2, y + 6)
          ctx.draw(false, () => done && done())
        }, 200)
      })
    },
    toReceiptImage(success) {
      uni.canvasToTempFilePath({
        canvasId: 'receiptCanvas',
        success: res => success(res.tempFilePath),
        fail: e => {
          console.error('小票生成失败', e)
          uni.showToast({ title: '小票生成失败', icon: 'none' })
        }
      }, this)
    },
    /** 生成小票：绘制 → 出图 → 预览（预览中长按可保存/转发） */
    generateReceipt() {
      this.drawReceipt(() => this.toReceiptImage(path => {
        this.receiptTempPath = path
        uni.previewImage({ urls: [path] })
      }))
    },
    /** 保存到相册（已生成则直接存，否则先绘制） */
    saveReceipt() {
      const save = path => uni.saveImageToPhotosAlbum({
        filePath: path,
        success: () => uni.showToast({ title: '已保存到相册', icon: 'success' }),
        fail: e => {
          console.error('保存相册失败', e)
          uni.showToast({ title: '保存失败，请检查相册权限', icon: 'none' })
        }
      })
      if (this.receiptTempPath) {
        save(this.receiptTempPath)
        return
      }
      this.drawReceipt(() => this.toReceiptImage(path => {
        this.receiptTempPath = path
        save(path)
      }))
    }
  }
}
</script>

<style lang="scss" scoped>
/* 日目标进度条（功能 21）：细条 + 骨色底，达成后文案标记 */
.topbar { display: flex; justify-content: space-between; align-items: flex-start; gap: 20rpx; }
.orientation-btn {
  flex: 0 0 auto;
  padding: 12rpx 24rpx;
  border-radius: 999rpx;
  background: $color-bone;
  font-size: 24rpx;
  font-weight: 600;
  color: $color-coal;
}
.cashier-layout,
.cashier-main,
.cashier-checkout { min-width: 0; }
.landscape-hint { display: none; }
.target-card { margin-top: 16rpx; }
.t-head { display: flex; justify-content: space-between; align-items: baseline; margin-bottom: 10rpx; }
.t-label { font-size: 24rpx; color: rgba(45, 45, 45, 0.55); }
.t-state { font-size: 24rpx; font-weight: 600; color: rgba(45, 45, 45, 0.7); }
.t-state.ok { color: $color-coal; }
.t-bar { height: 12rpx; border-radius: 999rpx; background: $color-bone; overflow: hidden; }
.t-fill { height: 100%; border-radius: 999rpx; background: $color-coal; transition: width 0.3s ease; }

.scan-row { display: flex; gap: 20rpx; margin-top: 24rpx; }
.scan-btn {
  flex: 2; height: 104rpx; line-height: 104rpx;
  font-size: 32rpx; border-radius: 24rpx; margin-top: 0;
}
.manual-btn {
  flex: 1; height: 104rpx; line-height: 104rpx;
  font-size: 30rpx; border-radius: 24rpx; margin-top: 0;
}
/* 快捷商品区 */
.quick-bar { white-space: nowrap; margin-top: 24rpx; }
.quick-chip {
  display: inline-flex; flex-direction: column; align-items: center;
  padding: 16rpx 28rpx; margin-right: 16rpx; border-radius: $radius;
  transition: transform 120ms ease;
}
.quick-chip:active { transform: scale(0.95); }
.quick-name { font-size: 28rpx; font-weight: 600; color: $color-ink; }
.quick-price { font-size: 22rpx; color: rgba(45, 45, 45, 0.55); margin-top: 4rpx; }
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
.mod-tag {
  font-size: 20rpx; color: rgba(45, 45, 45, 0.5);
  border: $line; border-radius: 6rpx; padding: 0 8rpx; margin-left: 8rpx;
}
.sub { font-size: 24rpx; color: rgba(45, 45, 45, 0.55); }
.warn { font-size: 24rpx; color: $color-ink; text-decoration: underline; }
.ops { display: flex; gap: 12rpx; }
.op {
  width: 64rpx; height: 64rpx; line-height: 64rpx; text-align: center;
  font-size: 32rpx; border-radius: $radius;
}
.op.del { background: transparent; border: $line; color: rgba(45, 45, 45, 0.5); }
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
/* 底部半屏面板 */
.mask {
  position: fixed; left: 0; right: 0; top: 0; bottom: 0;
  background: rgba(13, 13, 13, 0.45); z-index: 100;
  display: flex; flex-direction: column; justify-content: flex-end;
}
.sheet {
  background: #fff; border-radius: 32rpx 32rpx 0 0;
  padding: 40rpx 40rpx 40rpx;
  padding-bottom: calc(40rpx + env(safe-area-inset-bottom));
  display: flex; flex-direction: column;
}
.sheet-title { font-size: 34rpx; font-weight: 700; color: $color-ink; }
.sheet-sub { font-size: 24rpx; color: rgba(45, 45, 45, 0.55); margin-top: 12rpx; }
.sheet-sub.center { text-align: center; }
.sheet-input {
  margin-top: 24rpx; height: 96rpx; background: $color-bone; border-radius: $radius;
  padding: 0 24rpx; font-size: 40rpx; color: $color-ink; text-align: center;
}
.sheet-amount { font-size: 40rpx; font-weight: 700; color: $color-coal; text-align: center; margin-top: 20rpx; }
.sheet-btns { display: flex; gap: 20rpx; margin-top: 32rpx; }
.sheet-btns .btn-ink, .sheet-btns .btn-bone { flex: 1; height: 92rpx; line-height: 92rpx; text-align: center; font-size: 30rpx; }
.sheet-btns.col { flex-direction: column; }
.sheet-cancel-text { text-align: center; padding-top: 24rpx; font-size: 28rpx; color: rgba(45, 45, 45, 0.5); }
/* 结算面板 */
.settle-row { display: flex; justify-content: space-between; align-items: center; padding: 20rpx 0; }
.settle-row > text { font-size: 28rpx; color: rgba(45, 45, 45, 0.6); }
.settle-row input {
  flex: 0 0 200rpx; height: 72rpx; background: $color-bone; border-radius: 8rpx;
  text-align: center; font-size: 30rpx; color: $color-ink;
}
.seg { display: flex; gap: 12rpx; }
.seg-item {
  padding: 12rpx 32rpx; border-radius: 999rpx; background: $color-bone;
  font-size: 26rpx; color: rgba(45, 45, 45, 0.6); transition: transform 120ms ease;
}
.seg-item:active { transform: scale(0.97); }
.seg-item.on { background: $color-coal; color: #fff; font-weight: 600; }
.pay-row { display: flex; flex-wrap: wrap; gap: 16rpx; padding: 20rpx 0; }
.pay-chip {
  flex: 1 1 calc(50% - 16rpx); box-sizing: border-box; text-align: center;
  height: 80rpx; line-height: 80rpx; background: $color-bone; border-radius: $radius;
  font-size: 28rpx; color: rgba(45, 45, 45, 0.65); transition: transform 120ms ease;
}
.pay-chip:active { transform: scale(0.97); }
.pay-chip.on { background: $color-coal; color: #fff; font-weight: 600; }
.cash-area { border-top: $line; padding-top: 8rpx; }
.cash-change { font-size: 44rpx; font-weight: 700; color: $color-coal; text-align: center; padding: 16rpx 0; }
.cash-warn { font-size: 30rpx; font-weight: 600; text-decoration: underline; color: $color-ink; text-align: center; padding: 16rpx 0; }
.ledger-line {
  display: flex; justify-content: space-between; align-items: baseline;
  border-top: $line; padding-top: 24rpx; margin-top: 8rpx;
}
.ledger-line > text:first-child { font-size: 28rpx; color: rgba(45, 45, 45, 0.6); }
.payable { font-size: 52rpx; font-weight: 700; color: $color-coal; }
.success-amount { font-size: 56rpx; font-weight: 700; color: $color-coal; text-align: center; margin-top: 24rpx; }
/* 隐藏小票画布：离屏 */
.receipt-canvas { position: fixed; left: 9999px; top: 0; }
.op, .clear, .settle { transition: transform 120ms ease; }
.op:active, .clear:active, .settle:active { transform: scale(0.97); }

/* 横屏收银：左侧扫码/购物车，右侧固定结算区，并放大主要操作热区 */
.page.landscape { padding: 20rpx 28rpx; max-width: none; }
.landscape .topbar { align-items: center; }
.landscape .masthead { padding: 0; }
.landscape .masthead-title { font-size: 38rpx; }
.landscape .cashier-layout {
  display: flex;
  align-items: flex-start;
  gap: 28rpx;
  margin-top: 16rpx;
}
.landscape .cashier-main { flex: 1; min-width: 0; }
.landscape .cashier-checkout {
  width: 360rpx;
  position: sticky;
  top: 16rpx;
}
.landscape .scan-row { margin-top: 8rpx; }
.landscape .scan-btn,
.landscape .manual-btn { height: 128rpx; line-height: 128rpx; }
.landscape .scan-btn { font-size: 38rpx; }
.landscape .cart-list { max-height: 54vh; overflow-y: auto; }
.landscape .cart-row { padding: 22rpx 0; }
.landscape .op { width: 76rpx; height: 76rpx; line-height: 76rpx; }
.landscape .ledger { margin-top: 0; flex-direction: column; align-items: flex-start; gap: 12rpx; }
.landscape .ledger-num { font-size: 58rpx; }
.landscape .footer-btns { flex-direction: column; }
.landscape .clear,
.landscape .settle { flex: none; height: 108rpx; line-height: 108rpx; }
.landscape .settle { font-size: 36rpx; }
.landscape-hint {
  display: block;
  margin-top: 20rpx;
  text-align: center;
  font-size: 22rpx;
  color: rgba(45, 45, 45, 0.42);
}
</style>
