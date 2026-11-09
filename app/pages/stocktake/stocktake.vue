<template>
  <view class="page">
    <view class="masthead">
      <text class="masthead-title">库存盘点</text>
      <text class="masthead-sub">输入实盘数量，只保存有差异的商品</text>
    </view>

    <input class="search" v-model="keyword" placeholder="搜索名称 / 条码 / 分类" />

    <view class="summary card">
      <view class="s-item">
        <text class="s-num num">{{ products.length }}</text>
        <text class="s-label">在售商品</text>
      </view>
      <view class="s-item">
        <text class="s-num num">{{ changed.length }}</text>
        <text class="s-label">待调整</text>
      </view>
      <view class="s-item">
        <text class="s-num num">{{ netDelta }}</text>
        <text class="s-label">净差异</text>
      </view>
    </view>

    <view v-if="!filtered.length" class="empty">{{ keyword ? '没有匹配商品' : '暂无在售商品' }}</view>

    <view v-if="filtered.length" class="card list-card">
      <view v-for="p in filtered" :key="p.id" class="row">
        <view class="p-info">
          <text class="p-name">{{ p.name }}</text>
          <text class="p-sub num">{{ p.barcode }} · 系统库存 {{ fmtQty(p.stock) }}</text>
        </view>
        <view class="actual-box">
          <input
            class="actual num"
            type="digit"
            v-model="actual[p.id]"
            placeholder="实盘"
          />
          <text v-if="diffOf(p) !== 0" class="diff num" :class="{ plus: diffOf(p) > 0 }">
            {{ diffOf(p) > 0 ? '+' : '' }}{{ fmtQty(diffOf(p)) }}
          </text>
        </view>
      </view>
    </view>

    <input class="note" v-model="note" placeholder="盘点备注（选填，如：月末盘点）" />
    <view class="btn-ink save" @click="save">保存盘点差异</view>

    <view v-if="saving" class="mask">
      <view class="saving">保存中…</view>
    </view>

    <pos-feedback />
  </view>
</template>

<script>
import { select, transaction } from '@/utils/db.js'
import { buildStocktakeSqls } from '@/utils/stocktake.js'
import { showModal, showToast } from '@/utils/feedback.js'

export default {
  data() {
    return {
      products: [],
      actual: {},
      keyword: '',
      note: '',
      saving: false
    }
  },
  computed: {
    filtered() {
      const k = this.keyword.trim()
      if (!k) return this.products
      return this.products.filter(p =>
        String(p.name || '').includes(k) ||
        String(p.barcode || '').includes(k) ||
        String(p.category || '').includes(k)
      )
    },
    changed() {
      return this.products.filter(p => this.hasInput(p) && this.diffOf(p) !== 0)
    },
    netDelta() {
      const n = this.changed.reduce((s, p) => s + this.diffOf(p), 0)
      return Math.round(n * 1000) / 1000
    }
  },
  onShow() {
    this.load()
  },
  methods: {
    fmtQty(v) {
      return Number(v || 0).toFixed(3).replace(/\.?0+$/, '')
    },
    hasInput(p) {
      const raw = this.actual[p.id]
      return raw != null && String(raw).trim() !== ''
    },
    diffOf(p) {
      if (!this.hasInput(p)) return 0
      const actual = Number(this.actual[p.id])
      if (!Number.isFinite(actual)) return 0
      return Math.round((actual - (Number(p.stock) || 0)) * 1000) / 1000
    },
    async load() {
      try {
        this.products = await select('SELECT * FROM products WHERE is_active = 1 ORDER BY category, name, id')
        this.actual = {}
      } catch (e) {
        console.error('加载盘点商品失败', e)
        showToast({ title: '加载失败', icon: 'none' })
      }
    },
    async save() {
      if (this.saving) return
      const invalid = this.products.find(p => {
        if (!this.hasInput(p)) return false
        const n = Number(this.actual[p.id])
        return !Number.isFinite(n) || n < 0
      })
      if (invalid) {
        showToast({ title: `${invalid.name} 实盘数量无效`, icon: 'none' })
        return
      }
      const result = buildStocktakeSqls(this.products, this.actual, Date.now(), this.note)
      if (!result.sqls.length) {
        showToast({ title: '没有库存差异', icon: 'none' })
        return
      }
      showModal({
        title: '确认盘点',
        content: `将调整 ${result.changed} 个商品，净差异 ${this.netDelta > 0 ? '+' : ''}${this.fmtQty(this.netDelta)}，并写入操作日志。`,
        success: async r => {
          if (!r.confirm || this.saving) return
          this.saving = true
          try {
            await transaction(result.sqls)
            showToast({ title: `已调整 ${result.changed} 个商品`, icon: 'success' })
            this.note = ''
            await this.load()
          } catch (e) {
            console.error('保存盘点失败', e)
            showToast({ title: '保存盘点失败', icon: 'none' })
          } finally {
            this.saving = false
          }
        }
      })
    }
  }
}
</script>

<style lang="scss" scoped>
.search,
.note {
  margin-top: 20rpx;
  height: 88rpx;
  padding: 0 24rpx;
  border-radius: $radius;
  background: #fff;
  box-shadow: $shadow;
  font-size: 28rpx;
  color: $color-ink;
}
.note { margin-top: 24rpx; }
.summary { display: flex; justify-content: space-around; padding: 28rpx 16rpx; }
.s-item { display: flex; flex-direction: column; align-items: center; gap: 8rpx; }
.s-num { font-size: 38rpx; font-weight: 700; color: $color-coal; }
.s-label { font-size: 23rpx; color: rgba(45, 45, 45, 0.5); }
.list-card { padding: 8rpx 24rpx; }
.row {
  display: flex;
  align-items: center;
  gap: 20rpx;
  padding: 22rpx 0;
  border-bottom: $line;
}
.row:last-child { border-bottom: none; }
.p-info { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 8rpx; }
.p-name { font-size: 29rpx; font-weight: 600; color: $color-ink; }
.p-sub { font-size: 23rpx; color: rgba(45, 45, 45, 0.5); }
.actual-box { width: 210rpx; display: flex; align-items: center; justify-content: flex-end; gap: 8rpx; }
.actual {
  width: 150rpx;
  height: 72rpx;
  padding: 0 12rpx;
  border-radius: 10rpx;
  background: $color-bone;
  text-align: center;
  font-size: 30rpx;
  color: $color-ink;
}
.diff { font-size: 24rpx; color: rgba(45, 45, 45, 0.55); font-weight: 600; }
.diff.plus { color: $color-coal; }
.save {
  position: sticky;
  bottom: calc(24rpx + env(safe-area-inset-bottom));
  height: 96rpx;
  line-height: 96rpx;
  text-align: center;
  margin-top: 28rpx;
  font-size: 32rpx;
}
.mask {
  position: fixed;
  left: 0;
  right: 0;
  top: 0;
  bottom: 0;
  z-index: 100;
  background: rgba(13, 13, 13, 0.35);
  display: flex;
  align-items: center;
  justify-content: center;
}
.saving {
  padding: 28rpx 48rpx;
  border-radius: $radius;
  background: #fff;
  font-size: 28rpx;
  color: $color-ink;
}
</style>
