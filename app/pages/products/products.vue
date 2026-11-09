<template>
  <view class="screen">
    <view class="topbar">
      <view class="topbar-left">
        <view class="topbar-titles">
          <view class="page-title">商品</view>
          <view class="page-sub">{{ products.length }} 个在售 · {{ lowCount }} 个待补货</view>
        </view>
      </view>
      <view class="ui-row top-actions">
        <view class="ui-iconbtn" hover-class="card-press" @click="toggleSearch">
          <uni-icons type="search" size="18" color="#374151" />
        </view>
        <view class="ui-iconbtn ui-iconbtn--primary" hover-class="card-press" @click="addNew">
          <uni-icons type="plus" size="18" color="#FFFFFF" />
        </view>
      </view>
    </view>

    <view class="screen-body">
      <input
        v-if="showSearch" class="ui-input search" focus
        v-model="keyword" placeholder="搜名称 / 条码 / 分类" placeholder-class="ui-ph"
      />

      <scroll-view scroll-x class="cats" :show-scrollbar="false">
        <view class="ui-row cats-row">
          <view class="ui-chip" :class="{ 'is-on': !category }" @click="category = ''">全部 {{ products.length }}</view>
          <view
            v-for="c in categories" :key="c.name"
            class="ui-chip" :class="{ 'is-on': category === c.name }"
            @click="category = category === c.name ? '' : c.name"
          >{{ c.name }} {{ c.count }}</view>
        </view>
      </scroll-view>

      <!-- 库存预警：直连建议页补货清单 -->
      <view v-if="lowCount" class="ui-card alert" hover-class="card-press" @click="goAdvice">
        <view class="alert-icon"><uni-icons type="info" size="16" color="#D97706" /></view>
        <view class="ui-grow">
          <view class="alert-title">{{ lowCount }} 个商品库存偏低</view>
          <view class="alert-sub">建议今天补货，避免收银时断货</view>
        </view>
        <text class="alert-go">补货</text>
        <uni-icons type="right" size="12" color="#D97706" />
      </view>

      <view class="ui-sect">
        <text class="ui-sect-title">{{ category || '全部商品' }}</text>
        <text class="ui-sect-meta">{{ filtered.length }} 个</text>
      </view>

      <view v-if="!filtered.length" class="empty">
        {{ keyword || category ? '没有匹配的商品' : '还没有商品，点右上角 + 新建' }}
      </view>

      <view v-else class="ui-card ui-card--flat list">
        <template v-for="(p, idx) in filtered" :key="p.id">
          <view class="ui-divider" v-if="idx > 0"></view>
          <view class="prod" hover-class="row-hover" :hover-stay-time="80" @click="edit(p)">
            <view class="ui-thumb">{{ p.name.slice(0, 1) }}</view>
            <view class="ui-grow prod-main">
              <view class="prod-name ui-truncate">{{ p.name }}</view>
              <view class="prod-meta ui-num">
                <text v-if="p.shelf_no">{{ p.shelf_no }} · </text>
                <text>库存 {{ p.stock }}{{ p.unit_type === 'weight' ? ' 斤' : '' }}</text>
                <text v-if="p.category"> · {{ p.category }}</text>
              </view>
              <view v-if="tagsOf(p).length" class="prod-tags">
                <text
                  v-for="t in tagsOf(p)" :key="t.text"
                  class="ui-tag" :class="t.cls"
                >{{ t.text }}</text>
              </view>
            </view>
            <view class="prod-right">
              <view class="prod-price ui-amount">¥{{ fmt(p.price) }}</view>
              <view class="prod-margin ui-num">毛利率 {{ marginOf(p) }}%</view>
              <view class="prod-in" @click.stop="openStockin(p)">入库</view>
            </view>
          </view>
        </template>
      </view>
    </view>

    <!-- 采购入库：沿用原有数量 + 进价 + 供应商录入 -->
    <view v-if="stockinTarget" class="mask" @click="stockinTarget = null">
      <view class="sheet" @click.stop>
        <text class="sheet-title">{{ stockinTarget.name }} · 采购入库</text>
        <text class="sheet-sub ui-num">当前库存 {{ stockinTarget.stock }} · 最新进价 ¥{{ fmt(stockinTarget.cost) }}</text>
        <input class="sheet-input ui-num" type="digit" focus v-model="stockinQty" placeholder="入库数量（称重可小数）" placeholder-class="ui-ph" />
        <input class="sheet-input ui-num" type="digit" v-model="stockinCost" placeholder="本次进价" placeholder-class="ui-ph" />
        <input class="sheet-input" v-model="stockinSupplier" placeholder="供应商（选填）" placeholder-class="ui-ph" />
        <view class="sheet-btns">
          <view class="ui-btn ui-btn--line" @click="stockinTarget = null">取消</view>
          <view class="ui-btn" @click="confirmStockin">确认入库</view>
        </view>
      </view>
    </view>
  </view>
</template>

<script>
import { select, transaction } from '@/utils/db.js'
import { buildPurchaseSqls } from '@/utils/purchase.js'
import { shelfStatus } from '@/utils/shelflife.js'
import { fmt } from '@/utils/money.js'

export default {
  data() {
    return {
      products: [], keyword: '', category: '', showSearch: false,
      stockinTarget: null, stockinQty: '', stockinCost: '', stockinSupplier: ''
    }
  },
  onShow() {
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
    lowCount() {
      return this.products.filter(p => this.lowStockOf(p)).length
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
      if (shelf === 'expired') tags.push({ text: '已过期', cls: 'ui-tag--error' })
      else if (shelf === 'soon') tags.push({ text: '临期', cls: 'ui-tag--warning' })
      if (this.lowStockOf(p)) tags.push({ text: '待补货', cls: 'ui-tag--neutral' })
      return tags.slice(0, 2)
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
.top-actions { gap: 16rpx; }
.search { height: 80rpx; font-size: 26rpx; }
.cats { flex-shrink: 0; margin: 0 -28rpx; padding: 0 28rpx; box-sizing: border-box; }
.cats-row { gap: 12rpx; padding: 2rpx 0 4rpx; }
.cats .ui-chip { flex-shrink: 0; }

/* 库存预警条 */
.alert { display: flex; align-items: center; gap: 16rpx; padding: 20rpx 24rpx; border-color: #FCE7C2; background: #FFFBF3; }
.alert-icon {
  width: 56rpx; height: 56rpx; border-radius: $r-sm; flex-shrink: 0;
  background: #FFF4E5; display: flex; align-items: center; justify-content: center;
}
.alert-title { font-size: 26rpx; font-weight: 600; color: #8A5A12; }
.alert-sub { font-size: 21rpx; color: #A97B33; margin-top: 2rpx; }
.alert-go { font-size: 24rpx; font-weight: 700; color: $c-warning; flex-shrink: 0; }

/* 商品行 */
.list { overflow: hidden; }
.prod { display: flex; align-items: center; gap: 18rpx; padding: 20rpx 24rpx; }
.prod-main { display: flex; flex-direction: column; gap: 4rpx; }
.prod-name { font-size: 28rpx; font-weight: 600; color: $c-ink-900; line-height: 1.3; }
.prod-meta { font-size: 21rpx; color: $c-ink-400; line-height: 1.3; }
.prod-tags { display: flex; gap: 8rpx; margin-top: 2rpx; }
.prod-tags .ui-tag { height: 32rpx; font-size: 18rpx; padding: 0 10rpx; }
.prod-right { display: flex; flex-direction: column; align-items: flex-end; gap: 2rpx; flex-shrink: 0; }
.prod-price { font-size: 32rpx; color: $c-ink-900; line-height: 1.2; }
.prod-margin { font-size: 19rpx; color: $c-ink-400; line-height: 1.2; }
.prod-in {
  margin-top: 4rpx; height: 40rpx; padding: 0 16rpx; border-radius: $r-sm;
  background: $c-primary-50; border: 1rpx solid $c-primary-100; color: $c-primary-700;
  font-size: 21rpx; font-weight: 600; display: flex; align-items: center;
}

/* 页内 sheet 输入 */
.sheet-input {
  margin-top: 20rpx; height: 88rpx; background: $c-paper-soft; border-radius: $r-md;
  padding: 0 24rpx; font-size: 34rpx; color: $c-ink-900; text-align: center;
}
</style>
