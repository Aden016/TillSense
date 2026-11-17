<template>
  <view class="pos-app pos-app--safe ar-page">
    <view class="pos-topbar ar-topbar">
      <view class="pos-topbar__left">
        <view class="pos-iconbtn" hover-class="card-press" :hover-stay-time="80" @click="goBack">
          <pos-icon name="chevron-left" :size="20" />
        </view>
        <view class="pos-topbar__titles">
          <view class="pos-page-title">补货确认</view>
          <view class="pos-page-sub">AI 建议仅供参考，请确认后修改库存</view>
        </view>
      </view>
    </view>

    <view v-if="product" class="pos-body ar-body">
      <view class="pos-card ar-hero">
        <view class="ar-hero__top">
          <view class="ar-hero__badge">
            <pos-icon name="sparkles" :size="15" color="#1D4ED8" />
            <text>AI 建议</text>
          </view>
          <text class="ar-hero__unit">{{ unit }}</text>
        </view>
        <view class="ar-hero__name">{{ product.name }}</view>
        <view class="ar-hero__flow">
          <view class="ar-flow">
            <text class="ar-flow__label">当前库存</text>
            <text class="ar-flow__value">{{ product.stock }}</text>
          </view>
          <pos-icon name="arrow-right" :size="17" color="#87919F" />
          <view class="ar-flow ar-flow--main">
            <text class="ar-flow__label">补货后</text>
            <text class="ar-flow__value">{{ afterStock }}</text>
          </view>
        </view>
      </view>

      <view class="pos-card ar-form">
        <view class="pos-field">
          <text class="pos-label">补货数量</text>
          <input class="pos-input pos-input--num" type="digit" v-model="qty" placeholder="请输入补货数量" placeholder-class="pos-ph" />
        </view>
        <view class="ar-grid">
          <view class="pos-field">
            <text class="pos-label">本次进价</text>
            <input class="pos-input pos-input--num" type="digit" v-model="cost" placeholder="0.00" placeholder-class="pos-ph" />
          </view>
          <view class="pos-field">
            <text class="pos-label">供应商</text>
            <input class="pos-input" v-model="supplier" placeholder="选填" placeholder-class="pos-ph" />
          </view>
        </view>
        <view class="ar-note">确认后将写入进货记录并增加库存，不会直接覆盖当前库存。</view>
      </view>
    </view>

    <view v-else class="ar-empty">
      <text>商品不存在或已停售</text>
    </view>

    <view v-if="product" class="ar-foot">
      <view class="pos-btn pos-btn--lg pos-btn--block" :class="{ 'is-disabled': submitting }" hover-class="card-press" @click="confirmRestock">
        <pos-icon name="check" :size="18" color="#FFFFFF" />
        确认修改库存
      </view>
    </view>
    <pos-feedback />
  </view>
</template>

<script>
import { select, transaction } from '@/utils/db.js'
import { AI_RESTOCK_RESULT_KEY, invalidateBusinessContext } from '@/utils/ai.js'
import { buildPurchaseSqls } from '@/utils/purchase.js'
import { showModal, showToast } from '@/utils/feedback.js'

export default {
  data() {
    return {
      product: null,
      qty: '',
      cost: '',
      supplier: '',
      cardKey: '',
      submitting: false
    }
  },
  computed: {
    unit() {
      if (!this.product) return '件'
      return this.product.unit_type === 'weight' ? '斤' : (this.product.unit || '件')
    },
    afterStock() {
      if (!this.product) return 0
      const add = Number(this.qty) || 0
      return Math.round((Number(this.product.stock || 0) + add) * 10) / 10
    }
  },
  onLoad(query) {
    const id = Number(query.id)
    if (!Number.isInteger(id) || id <= 0) return
    const cardKey = String(query.cardKey || '')
    try { this.cardKey = decodeURIComponent(cardKey) } catch (e) { this.cardKey = cardKey }
    this.loadProduct(id, Number(query.qty))
  },
  methods: {
    async loadProduct(id, suggestedQty) {
      try {
        const rows = await select(`SELECT * FROM products WHERE id = ${id} AND is_active = 1`)
        if (!rows.length) return
        this.product = rows[0]
        this.qty = String(suggestedQty > 0 ? suggestedQty : '')
        this.cost = String(Number(rows[0].cost) || 0)
        this.supplier = String(rows[0].supplier || '')
      } catch (e) {
        console.error('加载补货商品失败', e)
        showToast({ title: '加载失败', icon: 'none' })
      }
    },
    goBack() {
      uni.navigateBack()
    },
    confirmRestock() {
      if (this.submitting) return
      const qty = Number(this.qty)
      if (!(qty > 0)) {
        showToast({ title: '补货数量须大于 0', icon: 'none' })
        return
      }
      showModal({
        title: '确认补货',
        content: `${this.product.name} 增加 ${qty} ${this.unit}，库存将变为 ${this.afterStock} ${this.unit}。`,
        success: res => {
          if (res.confirm) this.doRestock(qty)
        }
      })
    },
    async doRestock(qty) {
      this.submitting = true
      try {
        const price = Number(this.cost)
        const cost = Number.isFinite(price) && price >= 0 ? price : (Number(this.product.cost) || 0)
        await transaction(buildPurchaseSqls(
          this.product,
          { qty, cost, supplier: String(this.supplier || '').trim() },
          Date.now()
        ))
        const rows = await select(`SELECT stock FROM products WHERE id = ${Number(this.product.id)}`)
        const newStock = rows.length ? Number(rows[0].stock) || 0 : this.afterStock
        invalidateBusinessContext()
        uni.setStorageSync(AI_RESTOCK_RESULT_KEY, {
          cardKey: this.cardKey,
          productId: Number(this.product.id),
          addedQty: qty,
          newStock,
          completedAt: Date.now()
        })
        showToast({ title: '库存已更新', icon: 'success' })
        setTimeout(() => uni.navigateBack(), 600)
      } catch (e) {
        console.error('补货失败', e)
        showToast({ title: '补货失败', icon: 'none' })
      } finally {
        this.submitting = false
      }
    }
  }
}
</script>

<style lang="scss" scoped>
.ar-topbar {
  padding-bottom: 15rpx;
}
.ar-body {
  gap: 18rpx;
  padding-bottom: calc(162rpx + env(safe-area-inset-bottom));
}
.ar-hero {
  padding: 23rpx;
  background: linear-gradient(135deg, #FFFFFF 0%, #F5F8FF 100%);
}
.ar-hero__top {
  display: flex;
  align-items: center;
  justify-content: space-between;
}
.ar-hero__badge {
  display: inline-flex;
  align-items: center;
  gap: 8rpx;
  height: 46rpx;
  padding: 0 14rpx;
  border-radius: 999rpx;
  background: var(--pos-primary-50);
  color: var(--pos-primary-700);
  font-size: 25rpx;
  font-weight: 700;
}
.ar-hero__unit {
  font-size: 25rpx;
  color: var(--pos-ink-500);
}
.ar-hero__name {
  margin-top: 18rpx;
  font-size: 34rpx;
  font-weight: 700;
  color: var(--pos-ink-900);
}
.ar-hero__flow {
  display: flex;
  align-items: center;
  gap: 18rpx;
  margin-top: 21rpx;
}
.ar-flow {
  flex: 1 1 0;
  padding: 15rpx 18rpx;
  border-radius: 16rpx;
  background: rgba(255, 255, 255, 0.86);
  border: 1rpx solid var(--pos-line-soft);
}
.ar-flow--main {
  border-color: var(--pos-primary-200);
  background: var(--pos-primary-50);
}
.ar-flow__label,
.ar-flow__value {
  display: block;
}
.ar-flow__label {
  font-size: 25rpx;
  color: var(--pos-ink-500);
}
.ar-flow__value {
  margin-top: 4rpx;
  font-size: 35rpx;
  font-weight: 700;
  color: var(--pos-ink-900);
  font-variant-numeric: tabular-nums;
}
.ar-flow--main .ar-flow__value {
  color: var(--pos-primary-700);
}
.ar-form {
  display: flex;
  flex-direction: column;
  gap: 21rpx;
  padding: 23rpx;
}
.ar-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 15rpx;
}
.ar-note {
  padding: 15rpx 17rpx;
  border-radius: 12rpx;
  background: var(--pos-paper-soft);
  color: var(--pos-ink-500);
  font-size: 25rpx;
  line-height: 1.55;
}
.ar-empty {
  padding: 100rpx 0;
  text-align: center;
  color: var(--pos-ink-500);
  font-size: 27rpx;
}
.ar-foot {
  position: fixed;
  left: 27rpx;
  right: 27rpx;
  bottom: calc(19rpx + env(safe-area-inset-bottom));
  z-index: 55;
  padding: 15rpx 19rpx;
  border: 1rpx solid var(--pos-border);
  border-radius: var(--pos-radius-large);
  background: var(--pos-card);
  box-shadow: var(--pos-shadow-float);
  box-sizing: border-box;
}
.ar-foot .pos-btn.is-disabled {
  opacity: 0.48;
}
</style>
