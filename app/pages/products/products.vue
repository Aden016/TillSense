<template>
  <view class="pos-app pos-app--safe">
    <view class="pos-topbar pd-topbar">
      <view class="pos-topbar__titles">
        <view class="pos-page-title">商品</view>
        <view class="pos-page-sub">{{ products.length }} 种商品 · {{ lowCount }} 个低库存 · {{ expiringCount }} 个临期</view>
      </view>
      <view class="pd-actions">
        <view class="pos-iconbtn" hover-class="card-press" :hover-stay-time="80" @click="toggleSearch">
          <pos-icon name="search" :size="18" />
        </view>
        <view class="pd-new" hover-class="card-press" :hover-stay-time="80" @click="addNew">
          <pos-icon name="plus" :size="16" color="#1E40AF" />
          <text>新建</text>
        </view>
      </view>
    </view>

    <view class="pos-body pd-body">
      <input
        v-if="showSearch" class="pos-input pd-search" focus
        v-model="keyword" placeholder="搜名称 / 条码 / 分类" placeholder-class="pos-ph"
      />

      <scroll-view scroll-x class="cats" :show-scrollbar="false">
        <view class="cats-row">
          <view class="pos-chip cats__chip" :class="{ 'pos-chip--on': !category }" @click="category = ''">全部 {{ products.length }}</view>
          <view
            v-for="c in categories" :key="c.name"
            class="pos-chip cats__chip" :class="{ 'pos-chip--on': category === c.name }"
            @click="category = category === c.name ? '' : c.name"
          >{{ c.name }}</view>
        </view>
      </scroll-view>

      <!-- 库存预警：直连建议页补货清单 -->
      <view v-if="lowCount" class="alert" hover-class="card-press" :hover-stay-time="80" @click="goAdvice">
        <view class="alert__icon"><pos-icon name="alert-triangle" :size="16" color="#D97706" /></view>
        <view class="pos-grow alert__text">
          <view class="alert__title">{{ lowSummary }}</view>
          <view class="alert__sub">建议今天补货，避免收银时断货</view>
        </view>
        <text class="alert__go">补货</text>
        <pos-icon name="chevron-right" :size="16" color="#D97706" />
      </view>

      <view v-if="!filtered.length" class="pos-card pos-card--flat pd-empty">
        {{ keyword || category ? '没有匹配的商品' : '还没有商品，点右上角新建' }}
      </view>

      <view v-else class="pos-card pos-card--flat list">
        <template v-for="(p, idx) in filtered" :key="p.id">
          <view class="pos-divider" v-if="idx > 0"></view>
          <view class="prod" hover-class="row-hover" :hover-stay-time="80" @click="edit(p)">
            <image v-if="p.image" class="pos-thumb prod__thumb" :src="p.image" mode="aspectFill" />
            <view v-else class="pos-thumb pos-thumb--none prod__thumb"><pos-icon name="package" :size="20" /></view>
            <view class="pos-grow prod__main">
              <view class="prod__name">
                <text class="pos-truncate">{{ p.name }}</text>
                <text
                  v-for="t in tagsOf(p)" :key="t.text"
                  class="pos-tag" :class="t.cls"
                >{{ t.text }}</text>
              </view>
              <view v-if="specOf(p)" class="prod__spec">{{ specOf(p) }}</view>
              <view class="prod__meta pos-num">
                <text v-if="p.shelf_no">{{ p.shelf_no }} · </text>
                <text :class="{ 'prod__meta--low': lowStockOf(p) }">库存 {{ p.stock }}{{ p.unit_type === 'weight' ? ' 斤' : (p.unit || '') }}</text>
              </view>
            </view>
            <view class="prod__right">
              <view class="prod__price pos-amount">¥{{ fmt(p.price) }}</view>
              <view class="prod__margin pos-num">毛利 {{ marginOf(p) }}%</view>
            </view>
          </view>
        </template>
      </view>
    </view>

    <pos-nav active="products" />
  </view>
</template>

<script>
import { select } from '@/utils/db.js'
import { shelfStatus } from '@/utils/shelflife.js'
import { fmt } from '@/utils/money.js'

export default {
  data() {
    return {
      products: [], keyword: '', category: '', showSearch: false
    }
  },
  onShow() {
    uni.hideTabBar({ animation: false })
    this.load()
  },
  computed: {
    /** 搜索匹配名称/条码/分类（功能 16） */
    searched() {
      const k = this.keyword.trim()
      if (!k) return this.products
      return this.products.filter(p =>
        (p.name && p.name.includes(k)) ||
        (p.barcode && p.barcode.includes(k)) ||
        (p.category && p.category.includes(k))
      )
    },
    filtered() {
      if (!this.category) return this.searched
      return this.searched.filter(p => p.category === this.category)
    },
    categories() {
      const map = {}
      this.products.forEach(p => {
        if (!p.category) return
        map[p.category] = (map[p.category] || 0) + 1
      })
      return Object.keys(map)
        .map(name => ({ name, count: map[name] }))
        .sort((a, b) => b.count - a.count)
    },
    lowList() {
      return this.products.filter(p => this.lowStockOf(p))
    },
    lowCount() {
      return this.lowList.length
    },
    lowSummary() {
      const items = this.lowList.slice(0, 2).map(p => `${p.name}只剩 ${p.stock} ${p.unit_type === 'weight' ? '斤' : (p.unit || '个')}`)
      return items.length ? items.join('，') : '有商品库存偏低'
    },
    expiringCount() {
      return this.products.filter(p => shelfStatus(p)).length
    }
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
    toggleSearch() {
      this.showSearch = !this.showSearch
      if (!this.showSearch) this.keyword = ''
    },
    addNew() {
      uni.navigateTo({ url: '/pages/products/edit' })
    },
    edit(p) {
      uni.navigateTo({ url: `/pages/products/edit?id=${p.id}` })
    },
    goAdvice() {
      uni.navigateTo({ url: '/pages/advice/advice' })
    },
    lowStockOf(p) {
      const threshold = Number(p.low_stock_threshold == null ? 5 : p.low_stock_threshold)
      return Number(p.stock) <= threshold
    },
    /** 规格行：550ml 瓶装 */
    specOf(p) {
      if (!p.spec && !p.unit) return ''
      return `${p.spec || ''}${p.unit ? `${p.unit}装` : ''}`
    },
    /** 毛利率（%），进价为 0 或售价异常时不显示负数误导 */
    marginOf(p) {
      const price = Number(p.price) || 0
      const cost = Number(p.cost) || 0
      if (price <= 0) return 0
      return Math.round((price - cost) / price * 100)
    },
    /** 行内标签：临期/过期优先，其次库存预警，最多两个避免拥挤 */
    tagsOf(p) {
      const tags = []
      const shelf = shelfStatus(p)
      if (shelf === 'expired') tags.push({ text: '已过期', cls: 'pos-tag--error' })
      else if (shelf === 'soon') tags.push({ text: '临期', cls: 'pos-tag--warning' })
      if (this.lowStockOf(p)) tags.push({ text: '低库存', cls: 'pos-tag--error' })
      return tags.slice(0, 2)
    }
  }
}
</script>

<style lang="scss" scoped>
.pd-topbar { padding: 8rpx 31rpx 23rpx; }
.pd-body { padding: 0 31rpx 15rpx; gap: 15rpx; padding-bottom: calc(108rpx + env(safe-area-inset-bottom) + 16rpx); }
.pd-actions { display: flex; align-items: center; gap: 12rpx; flex-shrink: 0; }
.pd-new {
  display: flex; align-items: center; gap: 6rpx; height: 64rpx; padding: 0 20rpx;
  border-radius: 999rpx; background: var(--pos-primary-50); border: 1rpx solid var(--pos-primary-100);
  color: var(--pos-primary-700); font-size: 23rpx; font-weight: 600;
}
.pd-search { height: 80rpx; font-size: 26rpx; }

.cats { flex-shrink: 0; margin: 0 -31rpx; padding: 0 31rpx; box-sizing: border-box; white-space: nowrap; }
.cats-row { display: flex; gap: 12rpx; padding: 2rpx 0 4rpx; }
.cats__chip { flex-shrink: 0; }

.alert {
  display: flex; align-items: center; gap: 15rpx; padding: 17rpx 23rpx;
  border: 1rpx solid #FCE7C2; border-radius: 19rpx; background: #FFFBF3;
}
.alert__icon {
  width: 54rpx; height: 54rpx; border-radius: 12rpx; flex-shrink: 0;
  background: #FFF4E5; display: flex; align-items: center; justify-content: center;
}
.alert__text { min-width: 0; }
.alert__title { font-size: 23rpx; font-weight: 600; color: #8A5A12; line-height: 1.35; }
.alert__sub { font-size: 19rpx; color: #A97B33; margin-top: 2rpx; }
.alert__go { font-size: 23rpx; font-weight: 700; color: var(--pos-state-warning); flex-shrink: 0; }

.pd-empty { padding: 60rpx 20rpx; text-align: center; color: var(--pos-ink-400); font-size: 23rpx; }

.list { overflow: hidden; }
.prod { display: flex; align-items: center; gap: 15rpx; padding: 15rpx 23rpx; }
.prod__thumb { width: 81rpx; height: 81rpx; border-radius: 12rpx; }
.prod__main { display: flex; flex-direction: column; gap: 2rpx; }
.prod__name { display: flex; align-items: center; gap: 8rpx; min-width: 0; font-size: 26rpx; font-weight: 600; color: var(--pos-ink-900); line-height: 1.3; }
.prod__spec { font-size: 19rpx; color: var(--pos-ink-400); line-height: 1.3; }
.prod__meta { font-size: 19rpx; color: var(--pos-ink-400); line-height: 1.3; }
.prod__meta--low { color: var(--pos-state-error); font-weight: 700; }
.prod__right { display: flex; flex-direction: column; align-items: flex-end; gap: 2rpx; flex-shrink: 0; }
.prod__price { font-size: 29rpx; color: var(--pos-ink-900); line-height: 1.15; }
.prod__margin { font-size: 19rpx; color: var(--pos-ink-400); line-height: 1.2; }
</style>
