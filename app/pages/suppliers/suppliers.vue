<template>
  <view class="page">
    <view class="masthead">
      <text class="masthead-title">供应商</text>
    </view>

    <view v-if="rows.length" class="card list-card">
      <view v-for="(s, i) in rows" :key="s.supplier" class="s-row fade-up" :style="{ animationDelay: `${i * 30}ms` }" hover-class="row-hover" :hover-stay-time="80" @click="toggle(s)">
        <view class="s-left">
          <text class="s-name">{{ s.supplier }}</text>
          <text class="s-sub num">{{ supplierMeta(s) }}</text>
        </view>
        <text class="s-total num">¥{{ fmt(s.total) }}</text>
      </view>

      <!-- 展开：该供应商关联的商品与最近进货明细 -->
      <view v-if="expanded && (linkedProducts.length || detail.length)" class="s-detail">
        <view v-if="linkedProducts.length" class="d-section">
          <text class="d-section-title">关联商品</text>
          <view v-for="p in linkedProducts" :key="p.id" class="d-row">
            <text class="d-name">{{ p.name }}</text>
            <text class="d-sub num">库存 {{ p.stock }}{{ unitOf(p) }}</text>
          </view>
        </view>
        <view v-if="detail.length" class="d-section">
          <text class="d-section-title">最近进货</text>
          <view v-for="p in detail" :key="`purchase-${p.id}`" class="d-row">
            <text class="d-name">{{ p.name }}</text>
            <text class="d-sub num">×{{ p.qty }} @ ¥{{ fmt(p.cost) }}</text>
            <text class="d-time">{{ fmtTime(p.created_at) }}</text>
          </view>
        </view>
      </view>
    </view>
    <text v-else class="empty">暂无供应商 · 新建商品或商品入库时填写供应商</text>
  </view>
</template>

<script>
import { select, esc } from '@/utils/db.js'
import { fmt } from '@/utils/money.js'

export default {
  data() {
    return { rows: [], linkedProducts: [], detail: [], expanded: null }
  },
  onShow() {
    this.load()
  },
  methods: {
    fmt,
    fmtTime(ts) {
      if (!ts) return ''
      const d = new Date(ts)
      const p = n => String(n).padStart(2, '0')
      return `${d.getMonth() + 1}-${p(d.getDate())}`
    },
    supplierMeta(s) {
      const products = `${s.product_count} 个商品`
      return s.times > 0 ? `${products} · ${s.times} 次进货` : `${products} · 库存估值`
    },
    async load() {
      try {
        this.rows = await select(
          `SELECT supplier, SUM(times) AS times, SUM(total) AS total,
             SUM(product_count) AS product_count
           FROM (
             SELECT TRIM(p.supplier) AS supplier, 0 AS times,
               IFNULL(SUM(
                 CASE WHEN NOT EXISTS (
                   SELECT 1 FROM purchases pu WHERE pu.product_id = p.id
                 ) THEN IFNULL(p.stock, 0) * IFNULL(p.cost, 0)
                 ELSE 0 END
               ), 0) AS total,
               COUNT(*) AS product_count
             FROM products p
             WHERE p.supplier IS NOT NULL AND TRIM(p.supplier) != ''
             GROUP BY TRIM(p.supplier)
             UNION ALL
             SELECT TRIM(supplier) AS supplier, COUNT(*) AS times,
               IFNULL(SUM(qty * cost), 0) AS total, 0 AS product_count
             FROM purchases
             WHERE supplier IS NOT NULL AND TRIM(supplier) != ''
             GROUP BY TRIM(supplier)
           )
           GROUP BY supplier
           ORDER BY product_count DESC, total DESC, supplier`
        )
      } catch (e) {
        console.error('加载供应商失败', e)
      }
    },
    async toggle(s) {
      if (this.expanded === s.supplier) {
        this.expanded = null
        this.linkedProducts = []
        this.detail = []
        return
      }
      this.expanded = s.supplier
      this.linkedProducts = []
      this.detail = []
      try {
        const supplier = esc(s.supplier)
        const [linkedProducts, detail] = await Promise.all([
          select(`SELECT id, name, stock, unit, unit_type FROM products
                  WHERE TRIM(supplier) = ${supplier}
                  ORDER BY is_active DESC, id DESC LIMIT 20`),
          select(`SELECT pu.id, pu.qty, pu.cost, pu.created_at, p.name FROM purchases pu
                  LEFT JOIN products p ON p.id = pu.product_id
                  WHERE TRIM(pu.supplier) = ${supplier}
                  ORDER BY pu.id DESC LIMIT 20`)
        ])
        this.linkedProducts = linkedProducts
        this.detail = detail
      } catch (e) {
        console.error('加载供应商明细失败', e)
      }
    },
    unitOf(p) {
      if (p.unit_type === 'weight') return ' 斤'
      return p.unit ? ` ${p.unit}` : ''
    }
  }
}
</script>

<style lang="scss" scoped>
.list-card { padding: 8rpx 24rpx; }
.s-row { display: flex; align-items: center; gap: 20rpx; padding: 24rpx 0; }
.s-row + .s-row { border-top: 1rpx solid rgba(45, 45, 45, 0.08); }
.s-left { flex: 1; display: flex; flex-direction: column; }
.s-name { font-size: 30rpx; font-weight: 600; color: $color-ink; }
.s-sub { font-size: 24rpx; color: rgba(45, 45, 45, 0.5); margin-top: 4rpx; }
.s-total { font-size: 32rpx; font-weight: 700; color: $color-coal; }

.s-detail { border-top: $line; padding: 8rpx 0 16rpx; }
.d-section + .d-section { margin-top: 16rpx; padding-top: 16rpx; border-top: 1rpx dashed rgba(45, 45, 45, 0.08); }
.d-section-title { display: block; font-size: 22rpx; font-weight: 600; color: rgba(45, 45, 45, 0.5); padding: 8rpx 0 4rpx; }
.d-row { display: flex; align-items: center; gap: 16rpx; padding: 14rpx 0; font-size: 26rpx; }
.d-name { flex: 1; color: $color-ink; }
.d-sub { color: rgba(45, 45, 45, 0.65); }
.d-time { font-size: 22rpx; color: rgba(45, 45, 45, 0.4); }
</style>
