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

      </view>

      <view class="pos-sect-head">
        <text class="pos-sect-title">支付方式</text>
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
              <text class="pos-currency">¥</text>{{ cashInput === '' ? exactYuan : fmt(Number(cashInput)) }}
            </view>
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
        <text class="pos-label">客户名（必填）</text>
        <input class="pos-input credit__input" v-model="creditName" placeholder="谁欠的" placeholder-class="pos-ph" />
      </view>

      <!-- 订单明细：确认前核对，填充吸底条上方留白 -->
      <view class="pos-card detail">
        <view class="pos-sect-head detail__head">
          <text class="pos-sect-title">订单明细</text>
          <text class="pos-sect-meta pos-num">共 {{ itemCount }} 件</text>
        </view>
        <scroll-view scroll-y class="detail__list">
          <template v-for="(item, idx) in cart" :key="item.barcode">
            <view class="pos-divider" v-if="idx > 0"></view>
            <view class="detail-row">
              <image v-if="item.image" class="pos-thumb detail-thumb" :src="item.image" mode="aspectFill" />
              <view v-else class="pos-thumb pos-thumb--none detail-thumb">
                <pos-icon name="package" :size="20" />
              </view>
              <view class="pos-grow">
                <view class="detail-name">
                  {{ item.name }}
                  <text v-if="item.price !== item.priceOrig" class="pos-tag pos-tag--neutral detail-mod">改价</text>
                </view>
                <view class="detail-spec pos-num">
                  <template v-if="item.unitType === 'weight'">¥{{ fmt(item.price) }}/斤 × {{ item.qty }}斤</template>
                  <template v-else>{{ specLine(item) }}</template>
                </view>
              </view>
              <view class="detail-amount pos-amount">¥{{ fmt(fromCents(lineCents(item))) }}</view>
            </view>
          </template>
        </scroll-view>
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
import { showModal, showToast, showLoading, hideLoading } from '@/utils/feedback.js'
import { select, exec, esc, transaction } from '@/utils/db.js'
import { fmt, toCents, fromCents } from '@/utils/money.js'
import { buildSettleSqls, lineCents } from '@/utils/checkout.js'
import { roundOffToJiao } from '@/utils/discount.js'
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
      cart: [], holdId: null, payOptions: PAY_OPTIONS, payType: 'cash', settling: false,
      cashInput: '', creditName: '', creditCount: 0,
      showSuccess: false, lastReceipt: null, receiptTempPath: '', receiptH: 400, receiptPreview: false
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
    this.holdId = Number(payload.holdId) || null
    this.loadMeta()
  },
  computed: {
    subtotalCents() {
      return this.cart.reduce((s, i) => s + lineCents(i), 0)
    },
    itemCount() {
      return this.cart.reduce((s, i) => s + i.qty, 0)
    },
    /** 结算口径：无折扣/抹零/改价入口，仅按默认规则抹到角 */
    payableCents() {
      return Math.max(0, roundOffToJiao(this.subtotalCents))
    },
    /** 本单优惠合计（分）：无折扣入口后即抹零差额 */
    discountCents() {
      return this.subtotalCents - this.payableCents
    },
    /** 收到现金：未输入时默认整钞（= 应收金额），显示与支付口径一致 */
    cashCents() {
      return this.cashInput === '' ? this.payableCents : Math.max(0, toCents(Number(this.cashInput)))
    },
    /** 整钞金额（元）：cashInput 为空时的默认展示值 */
    exactYuan() {
      return fromCents(this.payableCents)
    },
    cashShort() {
      return this.cashCents < this.payableCents
    },
    changeYuan() {
      return this.cashShort ? 0 : fromCents(this.cashCents - this.payableCents)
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
    lineCents,
    /** 规格行文案，与收银台 specLine 同构：普通商品「规格 单位装 · ¥单价」 */
    specLine(item) {
      const spec = item.spec ? `${item.spec} ` : ''
      const unit = item.unit || '件'
      return `${spec}${unit}装 · ¥${fmt(item.price)}`
    },
    /** 未结清赊账数：赊账支付徽标 */
    async loadMeta() {
      try {
        const credits = await select("SELECT COUNT(*) AS c FROM credit_ledger WHERE status = 'open'")
        this.creditCount = Number(credits[0] && credits[0].c) || 0
      } catch (e) {
        console.error('加载结算信息失败', e)
      }
    },
    goBack() {
      uni.navigateBack()
    },
    editCash() {
      showModal({
        title: '收到现金',
        editable: true,
        placeholderText: this.cashInput || this.exactYuan,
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
        const now = Date.now()
        const cartJson = esc(JSON.stringify(this.cart))
        const total = fromCents(this.subtotalCents)
        if (this.holdId) {
          await exec(`UPDATE holds SET cart = ${cartJson}, total = ${total}, created_at = ${now} WHERE id = ${this.holdId}`)
        } else {
          await exec(`INSERT INTO holds (cart, total, created_at) VALUES (${cartJson}, ${total}, ${now})`)
        }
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
        // 挂单取回后只有收款成功才删除，退出结算页或结算失败时仍可再次取单
        if (this.holdId) sqls.push(`DELETE FROM holds WHERE id = ${this.holdId}`)
        await transaction(sqls) // 失败整体回滚，购物车保留
        const rows = await select('SELECT * FROM orders ORDER BY id DESC LIMIT 1')
        // 赊账记账（功能 29）：结算成功后单独事务，失败提示重试（订单已成立，不回滚）
        if (this.payType === 'credit') {
          try {
            await transaction(buildCreditCreateSqls(this.creditName, rows[0].total, `订单#${rows[0].id}`, rows[0].id, now))
          } catch (e2) {
            console.error('赊账记账失败', e2)
            showToast({ title: '赊账记账失败，请重试', icon: 'none' })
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
.co-topbar { padding: 31rpx 27rpx 15rpx; }
.co-body { padding: 0 27rpx 15rpx; gap: 15rpx; padding-bottom: calc(180rpx + env(safe-area-inset-bottom)); }

.hold-btn {
  display: flex; align-items: center; gap: 8rpx; height: 64rpx; padding: 0 20rpx;
  border: 1rpx solid var(--pos-border); border-radius: 999rpx;
  background: var(--pos-card); color: var(--pos-ink-700); font-size: 25rpx; flex-shrink: 0;
}

.bill { padding: 25rpx 27rpx 11rpx; }
.bill__head { display: flex; align-items: baseline; justify-content: space-between; gap: 19rpx; }
.bill__label { font-size: 25rpx; color: var(--pos-ink-500); letter-spacing: 0.005em; }
.bill__meta { font-size: 25rpx; color: var(--pos-ink-500); }
.bill__main { display: flex; align-items: baseline; gap: 15rpx; margin: 4rpx 0 19rpx; }
.bill__amount { font-size: 77rpx; line-height: 1.05; color: var(--pos-ink-900); }
.bill__orig { font-size: 25rpx; color: var(--pos-ink-500); text-decoration: line-through; }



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
  font-size: 25rpx; font-weight: 600; display: inline-flex; align-items: center; justify-content: center;
}
.pay__check { flex-shrink: 0; }

.cash { padding: 23rpx 27rpx; }
.cash__head { display: flex; align-items: center; justify-content: space-between; gap: 15rpx; margin-bottom: 15rpx; }
.cash__row {
  display: flex; align-items: flex-end; justify-content: space-between; gap: 19rpx;
  padding-bottom: 17rpx; border-bottom: 1rpx dashed var(--pos-line-soft);
}
.cash__field { display: flex; flex-direction: column; gap: 2rpx; min-width: 0; }
.cash__label { font-size: 25rpx; color: var(--pos-ink-500); }
.cash__value { font-size: 47rpx; line-height: 1.1; color: var(--pos-ink-900); }
.cash__change {
  display: flex; align-items: center; justify-content: space-between; gap: 19rpx;
  margin-top: 19rpx; padding: 19rpx 23rpx;
  border-radius: var(--pos-radius-medium); background: var(--pos-primary-50);
}
.cash__change--short { background: #FDECEE; }
.cash__change-label { font-size: 25rpx; font-weight: 600; color: var(--pos-primary-700); }
.cash__change-num { font-size: 47rpx; line-height: 1; color: var(--pos-primary-700); }
.cash__change--short .cash__change-label,
.cash__change--short .cash__change-num { color: var(--pos-state-error); }
.cash__chips { display: flex; gap: 13rpx; margin-top: 19rpx; }
.cash__chip {
  flex: 1 1 0; justify-content: center; height: 61rpx; padding: 0 12rpx;
  font-family: $font-number; font-weight: 600;
  position: relative;
}
/* 纵向扩展热区（61+24=85rpx 达标）；不做横向外扩，避免与相邻面额 chip 热区重叠误触 */
.cash__chip::after { content: ''; position: absolute; top: -12rpx; bottom: -12rpx; left: 0; right: 0; }

.credit { padding: 23rpx; }
.credit__input { margin-top: 12rpx; }

.detail { padding: 25rpx 27rpx; }
.detail__head { margin-bottom: 8rpx; }
.detail__list { max-height: 480rpx; }
.detail-row { display: flex; align-items: center; gap: 17rpx; padding: 8rpx 0; min-height: 88rpx; }
.detail-thumb { width: 73rpx; height: 73rpx; border-radius: 12rpx; flex-shrink: 0; }
.detail-name {
  font-size: 30rpx; font-weight: 600; color: var(--pos-ink-900); line-height: 1.3;
  display: flex; align-items: center; gap: 8rpx;
}
.detail-mod { height: 40rpx; font-size: 25rpx; padding: 0 12rpx; }
.detail-spec { font-size: 25rpx; color: var(--pos-ink-500); line-height: 1.3; margin-top: 2rpx; }
.detail-amount { font-size: 30rpx; font-weight: 600; color: var(--pos-ink-900); flex-shrink: 0; }

.co-foot {
  position: fixed; left: 27rpx; right: 27rpx; z-index: 55;
  bottom: calc(19rpx + env(safe-area-inset-bottom));
  display: flex; align-items: center; gap: 23rpx;
  padding: 15rpx 19rpx;
  background: var(--pos-card); border: 1rpx solid var(--pos-border);
  border-radius: var(--pos-radius-large); box-shadow: var(--pos-shadow-float); /* 固定结算条悬浮于内容之上 = Floating 层 */
  box-sizing: border-box;
}
.co-foot__sum { min-width: 0; flex: 1 1 auto; }
.co-foot__label { display: block; font-size: 25rpx; color: var(--pos-ink-500); line-height: 1.2; }
.co-foot__amount { font-size: 41rpx; line-height: 1.15; color: var(--pos-ink-900); }
.co-foot__btn { min-width: 288rpx; height: 88rpx; flex-shrink: 0; }
.co-foot__btn.is-off { opacity: 0.5; }

.ok-icon {
  width: 96rpx; height: 96rpx; border-radius: 999rpx; background: $c-primary-500;
  display: flex; align-items: center; justify-content: center; margin: 0 auto 20rpx;
}
.ok-title { font-size: 33rpx; font-weight: 600; color: $c-ink-900; text-align: center; display: block; }
.ok-amount { font-size: 56rpx; color: $c-ink-900; text-align: center; display: block; margin: 8rpx 0 12rpx; }
.ok-done { text-align: center; font-size: 25rpx; color: $c-ink-500; padding: 20rpx 0; }
.receipt-canvas { position: fixed; left: -9999px; top: 0; }

/* 小票预览浮层（遮罩/按钮走全局 .ov-* 基件） */
.rp-card {
  width: 100%; max-width: 600rpx;
  background: var(--pos-card); border-radius: var(--pos-radius-large);
  box-shadow: $shadow-overlay; /* 小票预览弹窗 = Overlay 层 */
  padding: 40rpx 32rpx 32rpx;
  animation: dialogIn 0.24s $ease-spring both;
}
.rp-img {
  width: 100%; height: 720rpx; margin-top: 24rpx;
  border: 1rpx solid var(--pos-line); border-radius: 8rpx; /* 嵌套圆角：外 31 - 内边距 32 → 取最小 8 */
  background: var(--pos-paper-soft);
}
.rp-btns { display: flex; gap: 20rpx; margin-top: 32rpx; }
</style>
