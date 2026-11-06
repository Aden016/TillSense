<template>
  <view class="page">
    <view class="masthead">
      <text class="masthead-title">商 品</text>
      <text class="masthead-sub">共 {{ products.length }} 件在售</text>
    </view>

    <input class="search" v-model="keyword" placeholder="搜索名称" placeholder-class="ph" />

    <view class="card add" @click="addNew">＋ 新建商品</view>

    <view class="card data-entry" @click="goData">
      <text class="de-text">导入导出 · CSV 批量建档 / 盘点</text>
      <text class="de-arrow">›</text>
    </view>

    <view class="card data-entry" @click="goSuppliers">
      <text class="de-text">供应商 · 进货记录汇总</text>
      <text class="de-arrow">›</text>
    </view>

    <view v-if="!filtered.length" class="empty">还没有商品，点上面按钮或直接扫码建档</view>

    <view
      v-for="(p, idx) in filtered" :key="p.id"
      class="card p-card fade-up" :style="{ animationDelay: `${idx * 30}ms` }"
      @click="edit(p)"
    >
      <view class="p-head">
        <text class="name">{{ p.name }}</text>
        <text class="price num">¥{{ fmt(p.price) }}</text>
      </view>
      <view class="p-foot">
        <text class="sub num">{{ p.barcode }}</text>
        <text class="sub num" :class="{ low: p.stock <= p.low_stock_threshold }">库存 {{ p.stock }}</text>
        <text class="stockin" @click.stop="openStockin(p)">入库</text>
      </view>
    </view>

    <!-- 采购入库：底部 sheet 输数量+进价 -->
    <view v-if="stockinTarget" class="mask" @click="stockinTarget = null">
      <view class="sheet" @click.stop>
        <text class="sheet-title">{{ stockinTarget.name }} · 采购入库</text>
        <text class="sheet-sub num">当前库存 {{ stockinTarget.stock }} · 最新进价 ¥{{ fmt(stockinTarget.cost) }}</text>
        <input class="sheet-input num" type="digit" focus v-model="stockinQty" placeholder="入库数量（称重可小数）" />
        <input class="sheet-input num" type="digit" v-model="stockinCost" placeholder="本次进价" />
        <input class="sheet-input" v-model="stockinSupplier" placeholder="供应商（选填）" />
        <view class="sheet-btns">
          <view class="btn-bone" @click="stockinTarget = null">取消</view>
          <view class="btn-ink" @click="confirmStockin">确认入库</view>
        </view>
      </view>
    </view>
  </view>
</template>

<script>
import { select, transaction } from '@/utils/db.js'
import { buildPurchaseSqls } from '@/utils/purchase.js'
import { fmt } from '@/utils/money.js'

export default {
  data() {
    return {
      products: [], keyword: '',
      stockinTarget: null, stockinQty: '', stockinCost: '', stockinSupplier: ''
    }
  },
  computed: {
    filtered() {
      const k = this.keyword.trim()
      if (!k) return this.products
      return this.products.filter(p => p.name.includes(k))
    }
  },
  onShow() {
    this.load()
  },
  methods: {
    fmt,
    async load() {
      try {
        this.products = await select('SELECT * FROM products WHERE is_active = 1 ORDER BY id DESC')
      } catch (e) {
        console.error('加载商品失败', e)
      }
    },
    addNew() {
      uni.navigateTo({ url: '/pages/products/edit' })
    },
    goData() {
      uni.navigateTo({ url: '/pages/data/data' })
    },
    goSuppliers() {
      uni.navigateTo({ url: '/pages/suppliers/suppliers' })
    },
    edit(p) {
      uni.navigateTo({ url: `/pages/products/edit?id=${p.id}` })
    },
    openStockin(p) {
      // 进价默认填当前进价，方便只改数量；供应商记住上次输入
      this.stockinQty = ''
      this.stockinCost = String(p.cost || '')
      this.stockinSupplier = p.supplier || this.stockinSupplier || ''
      this.stockinTarget = p
    },
    async confirmStockin() {
      const qty = Number(this.stockinQty)
      const cost = Number(this.stockinCost)
      if (!(qty > 0)) {
        uni.showToast({ title: '请输入入库数量', icon: 'none' })
        return
      }
      if (!(cost >= 0)) {
        uni.showToast({ title: '请输入进价', icon: 'none' })
        return
      }
      try {
        await transaction(buildPurchaseSqls(this.stockinTarget, { qty, cost, supplier: this.stockinSupplier }, Date.now()))
        uni.showToast({ title: '已入库', icon: 'success' })
        this.stockinTarget = null
        this.load()
      } catch (e) {
        console.error('入库失败', e)
        uni.showToast({ title: e.message || '入库失败', icon: 'none' })
      }
    }
  }
}
</script>

<style lang="scss" scoped>
.search {
  background: #fff; border-radius: $radius; box-shadow: $shadow;
  height: 80rpx; padding: 0 24rpx; font-size: 28rpx; color: $color-ink; margin-top: 20rpx;
}
.ph { color: rgba(45, 45, 45, 0.35); }
.add {
  text-align: center; height: 88rpx; line-height: 88rpx;
  font-size: 30rpx; font-weight: 600; color: $color-coal;
}
.data-entry { display: flex; justify-content: space-between; align-items: center; }
.de-text { font-size: 28rpx; font-weight: 600; color: $color-ink; }
.de-arrow { font-size: 36rpx; color: rgba(45, 45, 45, 0.35); }
.p-card { padding: 24rpx; }
.p-head { display: flex; justify-content: space-between; align-items: baseline; }
.name { font-size: 30rpx; font-weight: 600; color: $color-ink; }
.price { font-size: 32rpx; font-weight: 700; color: $color-coal; }
.p-foot {
  display: flex; justify-content: space-between; margin-top: 16rpx;
  padding-top: 16rpx; border-top: $line;
}
.sub { font-size: 24rpx; color: rgba(45, 45, 45, 0.55); }
.sub.low { color: $color-coal; font-weight: 600; }
.stockin {
  padding: 6rpx 20rpx; border-radius: 999rpx;
  background: $color-bone; font-size: 24rpx; color: $color-coal; font-weight: 600;
}

/* 底部半屏面板（与 cashier 同款） */
.mask {
  position: fixed; left: 0; right: 0; top: 0; bottom: 0;
  background: rgba(13, 13, 13, 0.45); z-index: 100;
  display: flex; flex-direction: column; justify-content: flex-end;
}
.sheet {
  background: #fff; border-radius: 32rpx 32rpx 0 0;
  padding: 40rpx;
  padding-bottom: calc(40rpx + env(safe-area-inset-bottom));
  display: flex; flex-direction: column;
}
.sheet-title { font-size: 34rpx; font-weight: 700; color: $color-ink; }
.sheet-sub { font-size: 24rpx; color: rgba(45, 45, 45, 0.55); margin-top: 12rpx; }
.sheet-input {
  margin-top: 24rpx; height: 96rpx; background: $color-bone; border-radius: $radius;
  padding: 0 24rpx; font-size: 36rpx; color: $color-ink; text-align: center;
}
.sheet-btns { display: flex; gap: 20rpx; margin-top: 32rpx; }
.sheet-btns .btn-ink, .sheet-btns .btn-bone { flex: 1; height: 92rpx; line-height: 92rpx; text-align: center; font-size: 30rpx; }
</style>
