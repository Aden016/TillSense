<template>
  <view class="pos-app pos-app--safe">
    <!-- 顶栏：返回 + 标题/单号/收银员 + 挂单 -->
    <view class="pos-topbar co-topbar">
      <view class="pos-topbar__left">
        <view class="pos-iconbtn" hover-class="card-press" :hover-stay-time="80" @click="goBack">
          <pos-icon name="chevron-left" :size="20" />
        </view>
        <view class="pos-topbar__titles">
          <view class="pos-page-title">确认收款</view>
          <view class="pos-page-sub">单号 {{ orderNo }} · 收银员 {{ cashierName || '店主' }}</view>
        </view>
      </view>
      <view class="hold-btn" hover-class="card-press" @click="holdOrder">挂单</view>
    </view>

    <view class="pos-body co-body">
      <!-- 账单卡 -->
      <view class="pos-card bill">
        <view class="bill__head">
          <text class="bill__label">应收金额</text>
          <text class="bill__meta pos-num">共 {{ itemCount }} 件</text>
        </view>
        <view class="bill__main">
          <view class="bill__amount pos-amount"><text class="pos-currency">¥</text>{{ fmt(fromCents(payableCents)) }}</view>
          <view v-if="discountCents > 0" class="bill__orig pos-num">原价 ¥{{ fmt(fromCents(subtotalCents)) }}</view>
        </view>

        <view class="pos-divider bill__div"></view>

        <view class="adj">
          <view class="adj__row">
            <text class="adj__name">商品小计</text>
            <view class="adj__right">
              <text class="adj__value pos-num">¥{{ fmt(fromCents(subtotalCents)) }}</text>
              <text class="adj__action adj__action--off">—</text>
            </view>
          </view>

          <view class="adj__row">
            <text class="pos-tag pos-tag--success adj__tag">整单折扣</text>
            <text class="pos-grow adj__label">{{ discountLabel }}</text>
            <text class="adj__value pos-num" :class="{ 'adj__value--cut': discountOnlyCents > 0, 'adj__value--empty': discountOnlyCents <= 0 }">
              {{ discountOnlyCents > 0 ? `−¥${fmt(fromCents(discountOnlyCents))}` : '—' }}
            </text>
            <view class="adj__action" @click="chooseDiscount">修改</view>
          </view>

          <view class="adj__row">
            <text class="pos-tag pos-tag--neutral adj__tag">抹零</text>
            <text class="pos-grow adj__label">{{ roundLabel }}</text>
            <text class="adj__value pos-num" :class="{ 'adj__value--cut': roundCutCents > 0, 'adj__value--empty': roundCutCents <= 0 }">
              {{ roundCutCents > 0 ? `−¥${fmt(fromCents(roundCutCents))}` : '—' }}
            </text>
            <view class="adj__action" @click="chooseRound">修改</view>
          </view>

          <view class="adj__row">
            <text class="pos-tag pos-tag--neutral adj__tag">单品改价</text>
            <text class="pos-grow adj__label">{{ changedCount ? `${changedCount} 件已改价` : '未使用' }}</text>
            <text class="adj__value pos-num" :class="{ 'adj__value--cut': priceCutCents > 0, 'adj__value--empty': priceCutCents <= 0 }">
              {{ priceCutCents > 0 ? `−¥${fmt(fromCents(priceCutCents))}` : '—' }}
            </text>
            <view class="adj__action" @click="chooseItemPrice">去改价</view>
          </view>
        </view>
      </view>

      <view class="pos-sect-head">
        <text class="pos-sect-title">支付方式</text>
        <text class="pos-sect-meta">选现金后自动算找零</text>
      </view>

      <view class="pay-grid">
        <view
          v-for="p in payOptions" :key="p.key"
          class="pay" :class="{ 'is-on': payType === p.key }"
          hover-class="card-press" :hover-stay-time="80"
          @click="payType = p.key"
        >
          <view class="pay__icon">
            <pos-icon :name="p.icon" :size="20" :color="payType === p.key ? '#1D4ED8' : '#6B7280'" />
          </view>
          <text class="pay__name pos-grow">{{ p.name }}</text>
          <view v-if="p.key === 'credit' && creditCount > 0" class="pay__badge">{{ creditCount }}</view>
          <pos-icon v-if="payType === p.key" class="pay__check" name="check" :size="16" color="#2563EB" />
        </view>
      </view>

      <!-- 现金找零 -->
      <view v-if="payType === 'cash'" class="pos-card cash">
        <view class="cash__head">
          <text class="pos-sect-title">现金找零</text>
          <text class="pos-sect-meta pos-num">应收 ¥{{ fmt(fromCents(payableCents)) }}</text>
        </view>
        <view class="cash__row">
          <view class="cash__field">
            <text class="cash__label">收到现金</text>
            <view class="cash__value pos-amount" @click="editCash">
              <text class="pos-currency">¥</text>{{ cashInput === '' ? '0.00' : fmt(Number(cashInput)) }}
            </view>
          </view>
          <view class="cash__keys">
            <text class="cash__hint">点数字可改</text>
            <pos-icon name="pencil" :size="14" color="#9CA3AF" />
          </view>
        </view>
        <view class="cash__change" :class="{ 'cash__change--short': cashShort }">
          <text class="cash__change-label">{{ cashShort ? '还差' : '应找零' }}</text>
          <view class="cash__change-num pos-amount">
            <text class="pos-currency">¥</text>{{ fmt(cashShort ? changeOwe : changeYuan) }}
          </view>
        </view>
        <view class="cash__chips">
          <view v-for="c in cashChips" :key="c" class="pos-chip cash__chip" hover-class="card-press" @click="cashInput = String(c)">¥{{ c }}</view>
          <view class="pos-chip cash__chip" hover-class="card-press" @click="setExactCash">整钞</view>
        </view>
      </view>

      <!-- 赊账客户 -->
      <view v-if="payType === 'credit'" class="pos-card credit">
        <text class="pos-label">客户名（必填，结算后记入赊账本）</text>
        <input class="pos-input credit__input" v-model="creditName" placeholder="谁欠的" placeholder-class="pos-ph" />
      </view>

      <!-- 小票预览 -->
      <view class="pos-card ticket">
        <view class="ticket__mini">
          <view class="ticket__brand">{{ storeName || '我的小店' }}</view>
          <view class="ticket__time pos-num">{{ receiptTime }}</view>
          <view class="ticket__line"></view>
          <view v-for="(i, idx) in cart" :key="idx" class="ticket__item">
            <text class="pos-grow pos-truncate">{{ i.name }} ×{{ i.qty }}{{ i.unitType === 'weight' ? '斤' : '' }}</text>
            <text class="pos-num">{{ fmt(lineTotal(i)) }}</text>
          </view>
          <view class="ticket__line"></view>
          <view class="ticket__total">
            <text>实收</text>
            <text class="pos-num">{{ fmt(fromCents(payableCents)) }}</text>
          </view>
          <view class="ticket__barcode"></view>
        </view>
        <view class="ticket__side">
          <view class="ticket__title">小票图片已生成</view>
          <view class="ticket__sub">可发给顾客，或存到相册留底</view>
          <view class="ticket__actions">
            <view class="ticket__share" hover-class="card-press" @click="shareReceipt">
              <pos-icon name="share-2" :size="16" />
              <text>分享小票</text>
            </view>
            <view class="pos-iconbtn ticket__save" hover-class="card-press" @click="saveReceipt">
              <pos-icon name="download" :size="18" />
            </view>
          </view>
        </view>
      </view>
    </view>

    <!-- 吸底：应收 + 确认收款 -->
    <view class="co-foot">
      <view class="co-foot__sum">
        <view class="co-foot__label">应收</view>
        <view class="co-foot__amount pos-amount"><text class="pos-currency">¥</text>{{ fmt(fromCents(payableCents)) }}</view>
      </view>
      <view class="pos-btn pos-btn--lg co-foot__btn" :class="{ 'is-off': payableCents <= 0 || settling }" @click="confirmSettle">
        <pos-icon name="check" :size="18" color="#FFFFFF" />
        {{ settling ? '结算中…' : '确认收款' }}
      </view>
    </view>

    <!-- 收款成功面板 -->
    <view v-if="showSuccess" class="mask">
      <view class="sheet" @click.stop>
        <view class="ok-icon"><pos-icon name="check" :size="28" color="#FFFFFF" /></view>
        <text class="ok-title">已收款</text>
        <text class="ok-amount pos-amount">¥{{ lastReceipt ? lastReceipt.total.replace('¥', '') : '' }}</text>
        <text class="sheet-sub center">小票为图片，可保存到相册或转发给顾客</text>
        <view class="sheet-btns col">
          <view class="btn-ink" @click="generateReceipt">生成小票</view>
          <view class="btn-bone" @click="saveReceipt">保存到相册</view>
          <view class="ok-done" @click="closeSuccess">完成</view>
        </view>
      </view>
    </view>

    <!-- 隐藏小票画布：离屏绘制 -->
    <canvas canvas-id="receiptCanvas" class="receipt-canvas" :style="{ width: '300px', height: receiptH + 'px' }" />

    <!-- 小票预览：自绘浮层（替代系统图片查看器，样式随设计稿） -->
    <view v-if="receiptPreview" class="ov-mask ov-mask--center" @touchmove.stop.prevent @click="receiptPreview = false">
      <view class="rp-card" @click.stop>
        <view class="ov-title">小票预览</view>
        <image :src="receiptTempPath" mode="aspectFit" class="rp-img" />
        <view class="rp-btns">
          <view class="ov-btn ov-btn--ghost" hover-class="card-press" :hover-stay-time="80" @click="receiptPreview = false">关闭</view>
          <view class="ov-btn ov-btn--primary" hover-class="card-press" :hover-stay-time="80" @click="saveReceipt">保存到相册</view>
        </view>
      </view>
    </view>

    <pos-feedback />
  </view>
</template>

<script>
import { showModal, showToast, showActionSheet, showLoading, hideLoading } from '@/utils/feedback.js'
import { select, exec, esc, transaction } from '@/utils/db.js'
import { fmt, toCents, fromCents } from '@/utils/money.js'
import { buildSettleSqls, lineCents } from '@/utils/checkout.js'
import { roundOffToJiao, roundOffToYuan, applyOrderDiscount } from '@/utils/discount.js'
import { buildReceiptData } from '@/utils/receipt.js'
import { buildOpLogSql } from '@/utils/oplog.js'
import { buildCreditCreateSqls } from '@/utils/credit.js'

const CART_KEY = 'ts_checkout_cart'
const DONE_KEY = 'ts_checkout_done'

/* 图标与设计稿一致：现金 banknote、微信 message-circle、支付宝 wallet、赊账 clipboard-list */
const PAY_OPTIONS = [
  { key: 'cash', name: '现金', icon: 'banknote' },
  { key: 'wechat', name: '微信', icon: 'message-circle' },
  { key: 'alipay', name: '支付宝', icon: 'wallet' },
  { key: 'credit', name: '赊账', icon: 'clipboard-list' }
]

export default {
  data() {
    return {
      cart: [], payOptions: PAY_OPTIONS, payType: 'cash', settling: false,
      discountMode: 'none', rateInput: '95', cutInput: '',
      roundMode: 'jiao',
      cashInput: '', creditName: '', creditCount: 0,
      storeName: '', cashierName: '', orderNo: '—',
      showSuccess: false, lastReceipt: null, receiptTempPath: '', receiptH: 400, receiptPreview: false,
      receiptTime: ''
    }
  },
  onLoad() {
    let payload = null
    try {
      const raw = uni.getStorageSync(CART_KEY)
      payload = raw ? JSON.parse(raw) : null
    } catch (e) {
      console.error('结算数据解析失败', e)
    }
    if (!payload || !Array.isArray(payload.cart) || !payload.cart.length) {
      showToast({ title: '购物车为空，请先选商品', icon: 'none' })
      setTimeout(() => uni.navigateBack(), 600)
      return
    }
    this.cart = payload.cart
    const d = new Date()
    const p = n => String(n).padStart(2, '0')
    this.receiptTime = `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`
    this.loadMeta(d)
  },
  computed: {
    subtotalCents() {
      return this.cart.reduce((s, i) => s + lineCents(i), 0)
    },
    itemCount() {
      return this.cart.reduce((s, i) => s + i.qty, 0)
    },
    /** 折扣后、抹零前 */
    afterDiscountCents() {
      try {
        return applyOrderDiscount({
          subtotalCents: this.subtotalCents,
          discountRate: this.discountMode === 'rate' ? (Number(this.rateInput) || null) : null,
          directCut: this.discountMode === 'cut' && this.cutInput !== '' ? Number(this.cutInput) : null
        }).finalCents
      } catch (e) {
        return this.subtotalCents
      }
    },
    discountOnlyCents() {
      return this.subtotalCents - this.afterDiscountCents
    },
    payableCents() {
      let final = this.afterDiscountCents
      if (this.roundMode === 'jiao') final = roundOffToJiao(final)
      else if (this.roundMode === 'yuan') final = roundOffToYuan(final)
      return Math.max(0, final)
    },
    roundCutCents() {
      return this.afterDiscountCents - this.payableCents
    },
    discountCents() {
      return this.subtotalCents - this.payableCents
    },
    /** 本单改价造成的差额（只统计降价，用于展示优惠金额） */
    priceCutCents() {
      return this.cart.reduce((s, i) => {
        const diff = toCents(i.priceOrig) - toCents(i.price)
        return s + (diff > 0 ? diff * i.qty : 0)
      }, 0)
    },
    changedCount() {
      return this.cart.filter(i => i.price !== i.priceOrig).length
    },
    discountLabel() {
      if (this.discountMode === 'none') return '未使用'
      if (this.discountMode === 'cut') return `直减 ¥${this.cutInput || 0}`
      const r = Number(this.rateInput) || 0
      return `${r % 10 === 0 ? r / 10 : (r / 10).toFixed(1)} 折`
    },
    roundLabel() {
      if (this.roundMode === 'none') return '不抹零'
      // 设计稿口径：标签直接写抹掉金额（「抹去 ¥0.90」）
      if (this.roundCutCents > 0) return `抹去 ¥${fmt(fromCents(this.roundCutCents))}`
      return this.roundMode === 'yuan' ? '抹到元' : '抹到角'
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
    /** 快捷整钞：20/50/100 + 向上取整到十元，低于应收不展示 */
    cashChips() {
      const base = [20, 50, 100].filter(v => toCents(v) >= this.payableCents)
      const roundUp = Math.ceil(this.payableCents / 1000) * 10
      const list = base.slice()
      if (roundUp > 0 && !list.includes(roundUp)) list.push(roundUp)
      return list
    },
    payName() {
      const p = this.payOptions.find(o => o.key === this.payType)
      return p ? p.name : ''
    }
  },
  methods: {
    fmt,
    fromCents,
    lineTotal(item) {
      return fromCents(lineCents(item))
    },
    /** 店铺名、收银员、当日单号、未结清赊账数 */
    async loadMeta(d) {
      try {
        const dayStart = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()
        const [settings, todayOrders, credits] = await Promise.all([
          select("SELECT key, value FROM settings WHERE key IN ('store_name', 'cashier_name')"),
          select(`SELECT COUNT(*) AS c FROM orders WHERE created_at >= ${dayStart}`),
          select("SELECT COUNT(*) AS c FROM credit_ledger WHERE status = 'open'")
        ])
        settings.forEach(r => {
          if (r.key === 'store_name') this.storeName = r.value || ''
          if (r.key === 'cashier_name') this.cashierName = r.value || ''
        })
        const seq = (Number(todayOrders[0] && todayOrders[0].c) || 0) + 1
        const p = n => String(n).padStart(2, '0')
        this.orderNo = `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${String(seq).padStart(3, '0')}`
        this.creditCount = Number(credits[0] && credits[0].c) || 0
      } catch (e) {
        console.error('加载结算信息失败', e)
      }
    },
    goBack() {
      uni.navigateBack()
    },
    /** 整单折扣：设计稿的“9.5 折 + 修改” */
    chooseDiscount() {
      const opts = ['不打折', '9.5 折', '9 折', '8.5 折', '8 折', '直减…']
      showActionSheet({
        itemList: opts,
        success: res => {
          const idx = res.tapIndex
          if (idx === 0) { this.discountMode = 'none'; this.cutInput = ''; return }
          if (idx === 5) {
            showModal({
              title: '直减金额', editable: true, placeholderText: '0.00',
              success: r => {
                if (!r.confirm) return
                const v = Number(r.content)
                if (!(v > 0)) { showToast({ title: '请输入大于 0 的金额', icon: 'none' }); return }
                this.discountMode = 'cut'
                this.cutInput = String(v)
              }
            })
            return
          }
          const rates = ['95', '90', '85', '80']
          this.discountMode = 'rate'
          this.rateInput = rates[idx - 1]
        }
      })
    },
    chooseRound() {
      const opts = ['不抹零', '抹到角', '抹到元']
      showActionSheet({
        itemList: opts,
        success: res => {
          this.roundMode = ['none', 'jiao', 'yuan'][res.tapIndex]
        }
      })
    },
    /** 单品改价：选择商品后输入新价（仅本单有效，结算留痕） */
    chooseItemPrice() {
      if (!this.cart.length) return
      showActionSheet({
        itemList: this.cart.map(i => `${i.name}（现 ¥${this.fmt(i.price)}）`),
        success: res => {
          const item = this.cart[res.tapIndex]
          showModal({
            title: `${item.name} 改价`,
            editable: true,
            placeholderText: String(item.price),
            success: r => {
              if (!r.confirm) return
              const v = Number(r.content)
              if (!(v > 0)) { showToast({ title: '请输入大于 0 的价格', icon: 'none' }); return }
              item.price = v
            }
          })
        }
      })
    },
    editCash() {
      showModal({
        title: '收到现金',
        editable: true,
        placeholderText: this.cashInput || '0.00',
        success: r => {
          if (!r.confirm) return
          this.cashInput = r.content === '' ? '' : String(Number(r.content) || 0)
        }
      })
    },
    setExactCash() {
      const y = Math.max(1, Math.ceil(this.payableCents / 100))
      this.cashInput = String(y)
    },
    /** 挂单：购物车存入 holds，收银台清空，可在“更多-挂单”取回 */
    async holdOrder() {
      if (!this.cart.length) return
      try {
        await exec(`INSERT INTO holds (cart, total, created_at) VALUES (${esc(JSON.stringify(this.cart))}, ${fromCents(this.subtotalCents)}, ${Date.now()})`)
        uni.setStorageSync(DONE_KEY, Date.now())
        uni.removeStorageSync(CART_KEY)
        showToast({ title: '已挂单，可在“更多-挂单”取回', icon: 'none' })
        setTimeout(() => uni.navigateBack(), 500)
      } catch (e) {
        console.error('挂单失败', e)
        showToast({ title: '挂单失败', icon: 'none' })
      }
    },
    async confirmSettle() {
      if (!this.cart.length) return
      if (this.payableCents <= 0) {
        showToast({ title: '应付金额为 0，请检查优惠设置', icon: 'none' })
        return
      }
      if (this.payType === 'cash' && this.cashShort) {
        showToast({ title: '实收金额不足', icon: 'none' })
        return
      }
      if (this.payType === 'credit' && !this.creditName.trim()) {
        showToast({ title: '请填写赊账客户名', icon: 'none' })
        return
      }
      if (this.settling) return
      this.settling = true
      showLoading({ title: '结算中', mask: true })
      try {
        const now = Date.now()
        const snapshot = this.cart.map(i => ({ ...i }))
        const sqls = buildSettleSqls(this.cart, this.payType, now, { discountCents: this.discountCents })
        // 改价行留痕（功能 25）：price 与 priceOrig 不一致即视为本单改价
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
            showToast({ title: '赊账记账失败，请到赊账本手工登记', icon: 'none' })
          }
        }
        this.lastReceipt = buildReceiptData(rows[0], snapshot)
        this.receiptTempPath = ''
        // 通知收银页清空购物车，避免返回后重复结算
        uni.setStorageSync(DONE_KEY, now)
        uni.removeStorageSync(CART_KEY)
        this.showSuccess = true
      } catch (e) {
        console.error('结算失败', e)
        showToast({ title: '结算失败', icon: 'none' })
      } finally {
        this.settling = false
        hideLoading()
      }
    },
    closeSuccess() {
      this.showSuccess = false
      this.lastReceipt = null
      this.receiptTempPath = ''
      uni.navigateBack()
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
          showToast({ title: '小票生成失败', icon: 'none' })
        }
      }, this)
    },
    /** 生成小票：绘制 → 出图 → 自绘浮层预览（可保存到相册） */
    generateReceipt() {
      this.drawReceipt(() => this.toReceiptImage(path => {
        this.receiptTempPath = path
        this.receiptPreview = true
      }))
    },
    /** 分享小票：离线包未接微信 SDK，降级为“生成图片→预览/保存”，由用户自行转发 */
    shareReceipt() {
      showToast({ title: '离线包未接微信 SDK，已改为保存图片后手动发送', icon: 'none', duration: 2200 })
      setTimeout(() => this.saveReceipt(), 600)
    },
    /** 保存到相册（已生成则直接存，否则先绘制） */
    saveReceipt() {
      const save = path => uni.saveImageToPhotosAlbum({
        filePath: path,
        success: () => showToast({ title: '已保存到相册', icon: 'success' }),
        fail: e => {
          console.error('保存相册失败', e)
          showToast({ title: '保存失败，请检查相册权限', icon: 'none' })
        }
      })
      if (this.receiptTempPath) {
        save(this.receiptTempPath)
        return
      }
      if (!this.lastReceipt) {
        showToast({ title: '请先完成收款', icon: 'none' })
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
.co-topbar { padding: 4rpx 27rpx 15rpx; }
.co-body { padding: 0 27rpx 15rpx; gap: 15rpx; padding-bottom: calc(180rpx + env(safe-area-inset-bottom)); }

.hold-btn {
  display: flex; align-items: center; gap: 8rpx; height: 64rpx; padding: 0 20rpx;
  border: 1rpx solid var(--pos-border); border-radius: 999rpx;
  background: var(--pos-card); color: var(--pos-ink-700); font-size: 23rpx; flex-shrink: 0;
}

.bill { padding: 25rpx 27rpx 11rpx; }
.bill__head { display: flex; align-items: baseline; justify-content: space-between; gap: 19rpx; }
.bill__label { font-size: 23rpx; color: var(--pos-ink-500); letter-spacing: 0.04em; }
.bill__meta { font-size: 21rpx; color: var(--pos-ink-400); }
.bill__main { display: flex; align-items: baseline; gap: 15rpx; margin: 4rpx 0 19rpx; }
.bill__amount { font-size: 77rpx; line-height: 1.05; color: var(--pos-ink-900); }
.bill__orig { font-size: 21rpx; color: var(--pos-ink-400); text-decoration: line-through; }
.bill__div { margin-top: 0; }

.adj { display: flex; flex-direction: column; padding: 4rpx 0 8rpx; }
.adj__row { display: flex; align-items: center; gap: 12rpx; min-height: 69rpx; }
.adj__row + .adj__row { border-top: 1rpx dashed var(--pos-line-soft); }
.adj__tag { flex-shrink: 0; }
.adj__label { font-size: 23rpx; color: var(--pos-ink-700); }
.adj__value { font-size: 25rpx; font-weight: 600; color: var(--pos-ink-900); text-align: right; }
.adj__value--cut { color: var(--pos-state-success); }
.adj__value--empty { color: var(--pos-ink-300); font-weight: 500; }
.adj__action {
  min-width: 84rpx; height: 50rpx; padding: 0 15rpx;
  border: 1rpx solid var(--pos-border); border-radius: 12rpx; background: var(--pos-paper-soft);
  color: var(--pos-ink-700); font-size: 21rpx; font-weight: 600;
  display: flex; align-items: center; justify-content: center; flex-shrink: 0; box-sizing: border-box;
}
.adj__action--off { border-color: transparent; background: transparent; color: var(--pos-ink-300); font-weight: 400; }

.pay-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 15rpx; }
.pay {
  position: relative; display: flex; align-items: center; gap: 15rpx;
  height: 104rpx; padding: 0 23rpx;
  border: 1rpx solid var(--pos-border); border-radius: var(--pos-radius-large);
  background: var(--pos-card); box-sizing: border-box; box-shadow: var(--pos-shadow-card);
}
.pay.is-on { border-color: var(--pos-primary-300); background: var(--pos-primary-50); }
.pay__icon { flex-shrink: 0; display: flex; align-items: center; justify-content: center; }
.pay__name { font-size: 25rpx; color: var(--pos-ink-700); font-weight: 600; }
.pay.is-on .pay__name { color: var(--pos-primary-700); font-weight: 600; }
.pay__badge {
  min-width: 35rpx; height: 35rpx; padding: 0 10rpx;
  border-radius: 999rpx; background: var(--pos-muted); color: var(--pos-ink-500);
  font-size: 19rpx; font-weight: 600; display: inline-flex; align-items: center; justify-content: center;
}
.pay__check { flex-shrink: 0; }

.cash { padding: 23rpx 27rpx; }
.cash__head { display: flex; align-items: center; justify-content: space-between; gap: 15rpx; margin-bottom: 15rpx; }
.cash__row {
  display: flex; align-items: flex-end; justify-content: space-between; gap: 19rpx;
  padding-bottom: 17rpx; border-bottom: 1rpx dashed var(--pos-line-soft);
}
.cash__field { display: flex; flex-direction: column; gap: 2rpx; min-width: 0; }
.cash__label { font-size: 21rpx; color: var(--pos-ink-400); }
.cash__value { font-size: 50rpx; line-height: 1.1; color: var(--pos-ink-900); }
.cash__keys { display: flex; align-items: center; gap: 8rpx; color: var(--pos-ink-400); }
.cash__hint { font-size: 19rpx; }
.cash__change {
  display: flex; align-items: center; justify-content: space-between; gap: 19rpx;
  margin-top: 19rpx; padding: 19rpx 23rpx;
  border-radius: var(--pos-radius-medium); background: var(--pos-primary-50);
}
.cash__change--short { background: #FDECEE; }
.cash__change-label { font-size: 25rpx; font-weight: 600; color: var(--pos-primary-700); }
.cash__change-num { font-size: 69rpx; line-height: 1; color: var(--pos-primary-700); }
.cash__change--short .cash__change-label,
.cash__change--short .cash__change-num { color: var(--pos-state-error); }
.cash__chips { display: flex; gap: 13rpx; margin-top: 19rpx; }
.cash__chip {
  flex: 1 1 0; justify-content: center; height: 61rpx; padding: 0 12rpx;
  font-family: $font-number; font-weight: 600;
}

.credit { padding: 23rpx; }
.credit__input { margin-top: 12rpx; }

.ticket { display: flex; gap: 23rpx; padding: 23rpx; align-items: center; }
.ticket__mini {
  width: 177rpx; flex-shrink: 0; padding: 15rpx 15rpx 12rpx; border-radius: 12rpx;
  background: var(--pos-paper-soft); border: 1rpx solid var(--pos-line);
  font-family: $font-number; font-size: 15rpx; color: var(--pos-ink-700);
  display: flex; flex-direction: column;
}
.ticket__brand { font-size: 17rpx; font-weight: 700; text-align: center; letter-spacing: 0.06em; color: var(--pos-ink-900); }
.ticket__time { font-size: 13rpx; text-align: center; color: var(--pos-ink-400); margin-top: 2rpx; }
.ticket__line { height: 1rpx; background: var(--pos-line); margin: 6rpx 0; }
.ticket__item { display: flex; align-items: center; gap: 6rpx; font-size: 14rpx; line-height: 1.5; }
.ticket__total { display: flex; align-items: center; justify-content: space-between; font-size: 16rpx; font-weight: 700; color: var(--pos-ink-900); }
.ticket__barcode {
  height: 26rpx; margin-top: 8rpx;
  background: repeating-linear-gradient(90deg, #16181D 0 2rpx, transparent 2rpx 4rpx, #16181D 4rpx 7rpx, transparent 7rpx 11rpx);
  opacity: 0.75;
}
.ticket__side { flex: 1 1 auto; min-width: 0; display: flex; flex-direction: column; }
.ticket__title { font-size: 25rpx; font-weight: 600; color: var(--pos-ink-900); }
.ticket__sub { font-size: 19rpx; color: var(--pos-ink-400); margin-top: 4rpx; line-height: 1.4; }
.ticket__actions { display: flex; align-items: center; gap: 13rpx; margin-top: 15rpx; }
.ticket__share {
  flex: 1 1 auto; height: 64rpx; border-radius: 19rpx; background: var(--pos-primary-50);
  border: 1rpx solid var(--pos-primary-100); color: var(--pos-primary-700);
  font-size: 23rpx; font-weight: 600; display: flex; align-items: center; justify-content: center; gap: 8rpx;
}
.ticket__save { width: 64rpx; height: 64rpx; border-radius: 19rpx; }

.co-foot {
  position: fixed; left: 27rpx; right: 27rpx; z-index: 55;
  bottom: calc(19rpx + env(safe-area-inset-bottom));
  display: flex; align-items: center; gap: 23rpx;
  padding: 15rpx 19rpx;
  background: var(--pos-card); border: 1rpx solid var(--pos-border);
  border-radius: var(--pos-radius-large); box-shadow: var(--pos-shadow-card);
  box-sizing: border-box;
}
.co-foot__sum { min-width: 0; flex: 1 1 auto; }
.co-foot__label { display: block; font-size: 19rpx; color: var(--pos-ink-500); line-height: 1.2; }
.co-foot__amount { font-size: 42rpx; line-height: 1.15; color: var(--pos-ink-900); }
.co-foot__btn { min-width: 288rpx; height: 88rpx; flex-shrink: 0; }
.co-foot__btn.is-off { opacity: 0.5; }

.ok-icon {
  width: 96rpx; height: 96rpx; border-radius: 999rpx; background: $c-primary-500;
  display: flex; align-items: center; justify-content: center; margin: 0 auto 20rpx;
}
.ok-title { font-size: 34rpx; font-weight: 600; color: $c-ink-900; text-align: center; display: block; }
.ok-amount { font-size: 56rpx; color: $c-ink-900; text-align: center; display: block; margin: 8rpx 0 12rpx; }
.ok-done { text-align: center; font-size: 26rpx; color: $c-ink-500; padding: 20rpx 0; }
.center { text-align: center; display: block; }
.receipt-canvas { position: fixed; left: -9999px; top: 0; }

/* 小票预览浮层（遮罩/按钮走全局 .ov-* 基件） */
.rp-card {
  width: 100%; max-width: 600rpx;
  background: var(--pos-card); border-radius: var(--pos-radius-large);
  box-shadow: $shadow-float;
  padding: 40rpx 32rpx 32rpx;
  animation: dialogIn 0.24s $ease-spring both;
}
.rp-img {
  width: 100%; height: 720rpx; margin-top: 24rpx;
  border: 1rpx solid var(--pos-line); border-radius: 19rpx;
  background: var(--pos-paper-soft);
}
.rp-btns { display: flex; gap: 20rpx; margin-top: 32rpx; }
</style>
