<template>
  <view class="screen">
    <view class="topbar">
      <view class="topbar-left">
        <view class="ui-iconbtn" hover-class="card-press" @click="goBack">
          <uni-icons type="left" size="18" color="#16181D" />
        </view>
        <view class="topbar-titles">
          <view class="page-title">确认收款</view>
          <view class="page-sub">核对账单后收款</view>
        </view>
      </view>
    </view>

    <view class="screen-body checkout-body">
      <!-- 账单：应收金额是第一视觉焦点 -->
      <view class="ui-card bill">
        <view class="bill-top">
          <view>
            <view class="bill-label">应收金额</view>
            <view class="bill-amount ui-amount"><text class="ui-cur">¥</text>{{ fmt(fromCents(payableCents)) }}</view>
            <view class="bill-sub ui-num">原价 ¥{{ fmt(fromCents(subtotalCents)) }} · 共 {{ itemCount }} 件</view>
          </view>
          <view class="bill-badge">{{ payName }}</view>
        </view>

        <view class="ui-divider bill-line"></view>

        <view class="bill-row">
          <text class="bill-row-label">商品小计</text>
          <text class="ui-num bill-row-value">¥{{ fmt(fromCents(subtotalCents)) }}</text>
        </view>

        <view class="bill-row">
          <text class="bill-row-label">整单优惠</text>
          <view class="disc-chips">
            <view class="ui-chip disc-chip" :class="{ 'is-on': discountMode === 'none' }" @click="setDiscount('none')">无</view>
            <view class="ui-chip disc-chip" :class="{ 'is-on': discountMode === 'rate' && rateInput === '90' }" @click="setRate('90')">9折</view>
            <view class="ui-chip disc-chip" :class="{ 'is-on': discountMode === 'rate' && rateInput === '80' }" @click="setRate('80')">8折</view>
            <view class="ui-chip disc-chip" :class="{ 'is-on': discountMode === 'cut' }" @click="setDiscount('cut')">直减</view>
          </view>
        </view>

        <view v-if="discountMode === 'rate'" class="bill-row">
          <text class="bill-row-label">折扣率（90 = 9 折）</text>
          <input class="bill-input ui-num" type="number" v-model="rateInput" />
        </view>
        <view v-if="discountMode === 'cut'" class="bill-row">
          <text class="bill-row-label">直减金额 ¥</text>
          <input class="bill-input ui-num" type="digit" v-model="cutInput" placeholder="0.00" placeholder-class="ui-ph" />
        </view>

        <view class="bill-row">
          <text class="bill-row-label">抹零（去尾到角）</text>
          <switch :checked="roundOffOn" color="#2563EB" style="transform: scale(0.8)" @change="e => roundOffOn = e.detail.value" />
        </view>

        <view v-if="discountCents > 0" class="bill-row bill-row--save">
          <text class="bill-row-label">已优惠</text>
          <text class="ui-num bill-save">-¥{{ fmt(fromCents(discountCents)) }}</text>
        </view>
      </view>

      <view class="ui-sect">
        <text class="ui-sect-title">收款方式</text>
        <text class="ui-sect-meta">选一种完成收款</text>
      </view>

      <view class="pay-grid">
        <view
          v-for="p in payOptions" :key="p.key"
          class="pay-tile" :class="{ 'is-on': payType === p.key }"
          hover-class="card-press" :hover-stay-time="80"
          @click="payType = p.key"
        >
          <view class="pay-icon"><uni-icons :type="p.icon" size="18" :color="payType === p.key ? '#FFFFFF' : '#2563EB'" /></view>
          <text class="pay-name">{{ p.name }}</text>
        </view>
      </view>

      <!-- 现金：实收 + 快捷整钞 + 找零 -->
      <view v-if="payType === 'cash'" class="ui-card cash">
        <view class="cash-head">
          <text class="ui-label">实收现金 ¥</text>
          <input class="cash-input ui-num" type="digit" v-model="cashInput" placeholder="选填" placeholder-class="ui-ph" />
        </view>
        <view class="cash-chips">
          <view v-for="c in cashChips" :key="c" class="ui-chip" @click="cashInput = String(c)">¥{{ c }}</view>
        </view>
        <view v-if="cashShort" class="cash-result cash-result--warn">
          <text>实收不足，还差</text>
          <text class="ui-num cash-result-num">¥{{ fmt(changeOwe) }}</text>
        </view>
        <view v-else-if="cashInput !== ''" class="cash-result">
          <text>需找零</text>
          <text class="ui-num cash-result-num">¥{{ fmt(changeYuan) }}</text>
        </view>
      </view>

      <!-- 赊账：必填客户名，结算后记入赊账本 -->
      <view v-if="payType === 'credit'" class="ui-card cash">
        <text class="ui-label">客户名</text>
        <input class="ui-input cash-credit" v-model="creditName" placeholder="谁欠的，必填" placeholder-class="ui-ph" />
      </view>

      <view class="ui-sect">
        <text class="ui-sect-title">小票预览</text>
        <text class="ui-sect-meta">收款后可生成图片</text>
      </view>

      <view class="ui-card receipt">
        <view class="receipt-title">TillSense 收银小票</view>
        <view class="receipt-meta ui-num">{{ receiptTime }}</view>
        <view class="receipt-rule"></view>
        <view v-for="(i, idx) in cart" :key="idx" class="receipt-line">
          <text class="ui-grow ui-truncate">{{ i.name }}{{ i.unitType === 'weight' ? ` ×${i.qty}斤` : ` ×${i.qty}` }}</text>
          <text class="ui-num">{{ fmt(lineTotal(i)) }}</text>
        </view>
        <view class="receipt-rule"></view>
        <view class="receipt-line receipt-total">
          <text>合计</text>
          <text class="ui-num">¥{{ fmt(fromCents(payableCents)) }}</text>
        </view>
        <view class="receipt-line receipt-pay">
          <text>支付方式</text>
          <text>{{ payName }}</text>
        </view>
      </view>
    </view>

    <!-- 底部收款条 -->
    <view class="checkout-foot">
      <view class="foot-sum">
        <view class="foot-label">应收</view>
        <view class="foot-amount ui-amount">¥{{ fmt(fromCents(payableCents)) }}</view>
      </view>
      <view class="ui-btn ui-btn--lg foot-btn" :class="{ 'is-off': payableCents <= 0 || settling }" @click="confirmSettle">
        {{ settling ? '结算中…' : '确认收款' }}
      </view>
    </view>

    <!-- 收款成功面板：小票生成/保存保留原有能力 -->
    <view v-if="showSuccess" class="mask">
      <view class="sheet" @click.stop>
        <view class="ok-icon"><uni-icons type="checkmarkempty" size="26" color="#FFFFFF" /></view>
        <text class="ok-title">已收款</text>
        <text class="ok-amount ui-amount">¥{{ lastReceipt ? lastReceipt.total.replace('¥', '') : '' }}</text>
        <text class="sheet-sub center">小票为图片，可长按保存或转发微信</text>
        <view class="sheet-btns col">
          <view class="ui-btn ui-btn--block ui-btn--lg" @click="generateReceipt">生成小票</view>
          <view class="ui-btn ui-btn--line ui-btn--block ui-btn--lg" @click="saveReceipt">保存到相册</view>
          <view class="ok-done" @click="closeSuccess">完成</view>
        </view>
      </view>
    </view>

    <!-- 隐藏小票画布：离屏绘制 -->
    <canvas canvas-id="receiptCanvas" class="receipt-canvas" :style="{ width: '300px', height: receiptH + 'px' }" />
  </view>
</template>

<script>
import { select, transaction } from '@/utils/db.js'
import { fmt, toCents, fromCents } from '@/utils/money.js'
import { buildSettleSqls, lineCents } from '@/utils/checkout.js'
import { roundOffToJiao, applyOrderDiscount } from '@/utils/discount.js'
import { buildReceiptData } from '@/utils/receipt.js'
import { buildOpLogSql } from '@/utils/oplog.js'
import { buildCreditCreateSqls } from '@/utils/credit.js'

const CART_KEY = 'ts_checkout_cart'
const DONE_KEY = 'ts_checkout_done'

const PAY_OPTIONS = [
  { key: 'cash', name: '现金', icon: 'wallet' },
  { key: 'wechat', name: '微信', icon: 'chat' },
  { key: 'alipay', name: '支付宝', icon: 'paperplane' },
  { key: 'credit', name: '赊账', icon: 'person' }
]

export default {
  data() {
    return {
      cart: [], payOptions: PAY_OPTIONS, payType: 'cash', settling: false,
      discountMode: 'none', rateInput: '90', cutInput: '', roundOffOn: true,
      cashInput: '', creditName: '',
      showSuccess: false, lastReceipt: null, receiptTempPath: '', receiptH: 400,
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
      uni.showToast({ title: '购物车为空，请先选商品', icon: 'none' })
      setTimeout(() => uni.navigateBack(), 600)
      return
    }
    this.cart = payload.cart
    const d = new Date()
    const p = n => String(n).padStart(2, '0')
    this.receiptTime = `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`
  },
  computed: {
    subtotalCents() {
      return this.cart.reduce((s, i) => s + lineCents(i), 0)
    },
    itemCount() {
      return this.cart.reduce((s, i) => s + i.qty, 0)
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
    setDiscount(mode) {
      this.discountMode = mode
      if (mode === 'none') { this.rateInput = '90'; this.cutInput = '' }
    },
    setRate(rate) {
      this.discountMode = 'rate'
      this.rateInput = rate
    },
    goBack() {
      uni.navigateBack()
    },
    async confirmSettle() {
      if (!this.cart.length) return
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
            uni.showToast({ title: '赊账记账失败，请到赊账本手工登记', icon: 'none' })
          }
        }
        this.lastReceipt = buildReceiptData(rows[0], snapshot)
        this.receiptTempPath = ''
        // 通知收银页清空购物车，避免返回后重复结算
        uni.setStorageSync(DONE_KEY, Date.now())
        uni.removeStorageSync(CART_KEY)
        this.showSuccess = true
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
/* 账单卡 */
.bill { padding: 28rpx; }
.bill-top { display: flex; align-items: flex-start; justify-content: space-between; gap: 20rpx; }
.bill-label { font-size: 22rpx; color: $c-ink-500; letter-spacing: 0.04em; }
.bill-amount { font-size: 64rpx; line-height: 1.08; color: $c-ink-900; margin-top: 2rpx; }
.bill-sub { font-size: 22rpx; color: $c-ink-400; margin-top: 6rpx; }
.bill-badge {
  flex-shrink: 0; padding: 8rpx 18rpx; border-radius: $r-full;
  background: $c-primary-50; border: 1rpx solid $c-primary-100;
  color: $c-primary-700; font-size: 22rpx; font-weight: 600;
}
.bill-line { margin: 22rpx 0 6rpx; }
.bill-row { display: flex; align-items: center; justify-content: space-between; gap: 20rpx; padding: 14rpx 0; }
.bill-row-label { font-size: 26rpx; color: $c-ink-500; flex-shrink: 0; }
.bill-row-value { font-size: 26rpx; font-weight: 600; color: $c-ink-900; }
.bill-input {
  flex: 0 0 200rpx; height: 64rpx; background: $c-paper-soft; border: 1rpx solid $c-line;
  border-radius: $r-sm; text-align: center; font-size: 28rpx; color: $c-ink-900;
}
.disc-chips { display: flex; gap: 10rpx; }
.disc-chip { height: 52rpx; padding: 0 20rpx; font-size: 22rpx; }
.bill-row--save .bill-row-label { color: $c-ink-700; font-weight: 600; }
.bill-save { font-size: 28rpx; font-weight: 700; color: $c-success; }

/* 收款方式 */
.pay-grid { display: flex; flex-wrap: wrap; gap: 16rpx; }
.pay-tile {
  width: calc(50% - 8rpx); box-sizing: border-box;
  display: flex; align-items: center; gap: 16rpx;
  padding: 20rpx 22rpx; border: 1rpx solid $c-line; border-radius: $r-lg; background: #fff;
  box-shadow: $shadow-card; transition: transform 120ms ease;
}
.pay-icon {
  width: 64rpx; height: 64rpx; border-radius: $r-sm; flex-shrink: 0;
  background: $c-primary-50; border: 1rpx solid $c-primary-100;
  display: flex; align-items: center; justify-content: center;
}
.pay-name { font-size: 28rpx; font-weight: 600; color: $c-ink-900; }
.pay-tile.is-on { border-color: $c-primary-500; background: $c-primary-50; box-shadow: none; }
.pay-tile.is-on .pay-icon { background: $c-primary-500; border-color: $c-primary-500; }

/* 现金 / 赊账 */
.cash { padding: 24rpx; display: flex; flex-direction: column; gap: 16rpx; }
.cash-head { display: flex; align-items: center; gap: 16rpx; }
.cash-head .ui-label { flex-shrink: 0; }
.cash-input {
  flex: 1 1 auto; height: 80rpx; padding: 0 24rpx; text-align: right;
  background: $c-paper-soft; border: 1rpx solid $c-line; border-radius: $r-md;
  font-size: 34rpx; font-weight: 700; color: $c-ink-900;
}
.cash-chips { display: flex; gap: 12rpx; flex-wrap: wrap; }
.cash-result {
  display: flex; align-items: baseline; justify-content: space-between;
  padding-top: 12rpx; border-top: 1rpx dashed $c-line;
  font-size: 24rpx; color: $c-ink-500;
}
.cash-result-num { font-size: 36rpx; font-weight: 700; color: $c-primary-600; }
.cash-result--warn .cash-result-num { color: $c-error; }
.cash-credit { margin-top: 8rpx; }

/* 小票预览：等宽纸张感，不做图片 */
.receipt { padding: 28rpx 24rpx; background: $c-paper-soft; box-shadow: none; }
.receipt-title { text-align: center; font-size: 26rpx; font-weight: 700; letter-spacing: 0.12em; color: $c-ink-900; }
.receipt-meta { text-align: center; font-size: 20rpx; color: $c-ink-400; margin-top: 6rpx; }
.receipt-rule { border-top: 1rpx dashed $c-ink-300; margin: 16rpx 0; }
.receipt-line { display: flex; align-items: center; justify-content: space-between; gap: 16rpx; font-size: 22rpx; color: $c-ink-700; padding: 4rpx 0; }
.receipt-total { font-size: 26rpx; font-weight: 700; color: $c-ink-900; }
.receipt-pay { color: $c-ink-500; }

/* 底部收款条：固定吸底，收款动作始终可见 */
.checkout-foot {
  position: fixed; left: 0; right: 0; bottom: 0; z-index: 20;
  display: flex; align-items: center; gap: 24rpx;
  padding: 16rpx 28rpx calc(16rpx + env(safe-area-inset-bottom));
  border-top: 1rpx solid $c-line; background: #fff;
}
.checkout-body { padding-bottom: calc(180rpx + env(safe-area-inset-bottom)); }
.foot-sum { flex: 1 1 auto; min-width: 0; }
.foot-label { font-size: 22rpx; color: $c-ink-500; }
.foot-amount { font-size: 46rpx; line-height: 1.1; color: $c-ink-900; }
.foot-btn { min-width: 280rpx; flex-shrink: 0; }
.foot-btn.is-off { opacity: 0.45; }

/* 成功面板 */
.ok-icon {
  align-self: center; width: 88rpx; height: 88rpx; border-radius: $r-full;
  background: $c-success; display: flex; align-items: center; justify-content: center;
  margin-bottom: 12rpx;
}
.ok-title { text-align: center; font-size: 30rpx; color: $c-ink-500; letter-spacing: 0.06em; }
.ok-amount { text-align: center; font-size: 68rpx; line-height: 1.1; color: $c-ink-900; margin: 8rpx 0 12rpx; }
.ok-done { text-align: center; padding-top: 24rpx; font-size: 28rpx; color: $c-ink-500; }
.receipt-canvas { position: fixed; left: 9999px; top: 0; }
</style>
