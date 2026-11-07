<template>
  <view class="page">
    <view class="form">
      <view class="field">
        <text class="label">条码</text>
        <input v-model="form.barcode" placeholder="扫码带入或手输" />
      </view>
      <view class="field">
        <text class="label">名称</text>
        <input v-model="form.name" placeholder="商品名称" />
      </view>
      <view class="field">
        <text class="label">售价</text>
        <input v-model="form.price" type="digit" placeholder="0.00" />
      </view>
      <view class="field">
        <text class="label">成本价</text>
        <input v-model="form.cost" type="digit" placeholder="0.00" />
      </view>
      <view class="field">
        <text class="label">库存</text>
        <view class="step" @click="stepStock(-1)">−</view>
        <input v-model="form.stock" type="number" placeholder="0" />
        <view class="step" @click="stepStock(1)">＋</view>
      </view>
      <view class="field">
        <text class="label">低库存阈值</text>
        <input v-model="form.low_stock_threshold" type="number" placeholder="默认 5" />
      </view>
      <view class="field">
        <text class="label">计价方式</text>
        <view class="seg">
          <view class="seg-item" :class="{ on: form.unit_type !== 'weight' }" @click="form.unit_type = 'fixed'">按件</view>
          <view class="seg-item" :class="{ on: form.unit_type === 'weight' }" @click="form.unit_type = 'weight'">按斤</view>
        </view>
      </view>
      <!-- 秤码编码（功能 8）：按斤商品在电子秤里设置的 PLU，秤签条码扫入后按此自动带重量 -->
      <view v-if="form.unit_type === 'weight'" class="field">
        <text class="label">秤码编码</text>
        <input v-model="form.plu" type="number" placeholder="电子秤里的商品编码（PLU），选填" />
      </view>
      <view class="field">
        <text class="label">快捷键</text>
        <switch :checked="form.is_quick == 1" style="transform: scale(0.8)" @change="onQuickChange" />
      </view>
      <view class="field">
        <text class="label">供应商</text>
        <input v-model="form.supplier" placeholder="选填（功能 30）" />
      </view>
      <view class="field">
        <text class="label">分类</text>
        <input v-model="form.category" placeholder="如：饮料 / 零食（功能 16）" />
      </view>
      <view class="field">
        <text class="label">货架号</text>
        <input v-model="form.shelf_no" placeholder="如：A2-3（功能 16）" />
      </view>
      <view class="field">
        <text class="label">到期日期</text>
        <picker mode="date" :value="form.expire_date || ''" @change="e => form.expire_date = e.detail.value">
          <view class="picker-value num">{{ form.expire_date || '选填（食品类建议填写，功能 13）' }}</view>
        </picker>
        <text v-if="form.expire_date" class="clear-date" @click="form.expire_date = ''">清除</text>
      </view>
      <button class="save-btn" @click="save">保 存</button>
      <button v-if="form.id" class="remove-btn" @click="remove">删除（停售）</button>

      <!-- 最近进价（功能 14）：同商品不同批次进价，算毛利更准 -->
      <view v-if="purchases.length" class="purchases">
        <text class="pc-title">最近进价</text>
        <view v-for="pu in purchases" :key="pu.id" class="pc-row">
          <text class="pc-sub num">+{{ pu.qty }} @ ¥{{ fmt(pu.cost) }}</text>
          <text v-if="pu.supplier" class="pc-sub">{{ pu.supplier }}</text>
          <text class="pc-time">{{ fmtTime(pu.created_at) }}</text>
        </view>
      </view>
    </view>
  </view>
</template>

<script>
import { select, exec, esc, transaction } from '@/utils/db.js'
import { fmt } from '@/utils/money.js'
import { buildStockAdjustmentSqls } from '@/utils/stocktake.js'

export default {
  data() {
    return {
      form: { id: null, barcode: '', name: '', price: '', cost: '', stock: '', low_stock_threshold: '', unit_type: 'fixed', plu: '', is_quick: 0, supplier: '', category: '', shelf_no: '', expire_date: '' },
      purchases: [],
      originalStock: null
    }
  },
  onLoad(query) {
    if (query.barcode) this.form.barcode = query.barcode
    if (query.id) this.loadById(Number(query.id))
  },
  methods: {
    fmt,
    fmtTime(ts) {
      if (!ts) return ''
      const d = new Date(ts)
      const p = n => String(n).padStart(2, '0')
      return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
    },
    async loadById(id) {
      const rows = await select(`SELECT * FROM products WHERE id = ${id}`)
      if (rows.length) {
        this.form = { unit_type: 'fixed', is_quick: 0, ...rows[0] }
        this.originalStock = Number(rows[0].stock) || 0
      }
      try {
        // 最近 5 次进货批次（功能 14）
        this.purchases = await select(
          `SELECT id, qty, cost, supplier, created_at FROM purchases
           WHERE product_id = ${id} ORDER BY id DESC LIMIT 5`
        )
      } catch (e) {
        console.error('加载进货记录失败', e)
      }
    },
    async save() {
      const f = this.form
      if (!f.barcode || !f.name || !f.price) {
        uni.showToast({ title: '条码/名称/售价必填', icon: 'none' })
        return
      }
      const nextStock = Number(f.stock)
      if (!Number.isFinite(nextStock) || nextStock < 0) {
        uni.showToast({ title: '库存须为非负数字', icon: 'none' })
        return
      }
      try {
        // 查重（排除自己）
        const dup = await select(`SELECT id FROM products WHERE barcode = ${esc(f.barcode)} AND id != ${f.id != null ? f.id : 0}`)
        if (dup.length) {
          uni.showToast({ title: '条码已存在', icon: 'none' })
          return
        }
        const now = Date.now()
        // 阈值显式校验：仅接受非负整数，否则回退默认 5（避免 0 被 || 强转、负数放行）
        const n = Number(f.low_stock_threshold)
        const threshold = Number.isInteger(n) && n >= 0 ? n : 5
        // 秤码编码：去前导零由秤型决定，此处仅做去空格 + 唯一性校验（扫秤码按 PLU 关联，重复会加错商品）
        const plu = String(f.plu || '').trim()
        if (plu) {
          const dupPlu = await select(`SELECT id, name FROM products WHERE plu = ${esc(plu)} AND is_active = 1 AND id != ${f.id != null ? f.id : 0}`)
          if (dupPlu.length) {
            uni.showToast({ title: `秤码编码已被「${dupPlu[0].name}」使用`, icon: 'none' })
            return
          }
        }
        if (f.id) {
          const updateSql = `UPDATE products SET barcode=${esc(f.barcode)}, name=${esc(f.name)},
            price=${Number(f.price)}, cost=${Number(f.cost) || 0},
            low_stock_threshold=${threshold}, unit_type=${esc(f.unit_type || 'fixed')},
            plu=${esc(plu || null)},
            is_quick=${f.is_quick ? 1 : 0},
            supplier=${esc(f.supplier || null)}, category=${esc(f.category || null)},
            shelf_no=${esc(f.shelf_no || null)}, expire_date=${esc(f.expire_date || null)},
            updated_at=${now} WHERE id=${f.id}`
          const stockSqls = buildStockAdjustmentSqls(
            { id: f.id, name: f.name },
            this.originalStock == null ? nextStock : this.originalStock,
            nextStock,
            now,
            { reason: '商品编辑页修改库存' }
          )
          await transaction([updateSql, ...stockSqls])
          this.originalStock = nextStock
        } else {
          await exec(`INSERT INTO products (barcode, name, price, cost, stock, low_stock_threshold, unit_type, plu, is_quick, supplier, category, shelf_no, expire_date, created_at, updated_at)
            VALUES (${esc(f.barcode)}, ${esc(f.name)}, ${Number(f.price)}, ${Number(f.cost) || 0},
            ${nextStock}, ${threshold}, ${esc(f.unit_type || 'fixed')}, ${esc(plu || null)}, ${f.is_quick ? 1 : 0},
            ${esc(f.supplier || null)}, ${esc(f.category || null)}, ${esc(f.shelf_no || null)}, ${esc(f.expire_date || null)}, ${now}, ${now})`)
        }
        uni.showToast({ title: '已保存', icon: 'success' })
        setTimeout(() => uni.navigateBack(), 600)
      } catch (e) {
        console.error('保存失败', e)
        uni.showToast({ title: '保存失败', icon: 'none' })
      }
    },
    remove() {
      // 有销售记录的商品不做物理删除，仅停售（is_active=0）；先二次确认
      uni.showModal({
        title: '删除商品',
        content: '将停止售卖该商品（保留历史销售记录），确认？',
        success: res => {
          if (!res.confirm) return
          this.doRemove()
        }
      })
    },
    async doRemove() {
      try {
        await exec(`UPDATE products SET is_active = 0, updated_at = ${Date.now()} WHERE id = ${this.form.id}`)
        uni.showToast({ title: '已停售', icon: 'success' })
        setTimeout(() => uni.navigateBack(), 600)
      } catch (e) {
        console.error('删除失败', e)
        uni.showToast({ title: '删除失败', icon: 'none' })
      }
    },
    stepStock(d) {
      const s = (Number(this.form.stock) || 0) + d
      this.form.stock = Math.max(0, s)
    },
    onQuickChange(e) {
      this.form.is_quick = e.detail.value ? 1 : 0
    }
  }
}
</script>

<style lang="scss" scoped>
.form {
  background: #fff; border-radius: $radius; box-shadow: $shadow;
  padding: 8rpx 24rpx; display: flex; flex-direction: column;
}
.field {
  display: flex; align-items: center; gap: 20rpx;
  padding: 26rpx 0; border-bottom: $line;
}
.field:last-child { border-bottom: none; }
.label { width: 180rpx; font-size: 28rpx; color: rgba(45, 45, 45, 0.55); }
.field input { flex: 1; font-size: 30rpx; color: $color-ink; }
.picker-value { flex: 1; font-size: 30rpx; color: $color-ink; }
.clear-date { font-size: 24rpx; color: rgba(45, 45, 45, 0.45); }

/* 最近进价（功能 14） */
.purchases { margin-top: 28rpx; padding-top: 24rpx; border-top: $line; }
.pc-title { display: block; font-size: 26rpx; font-weight: 600; color: rgba(45, 45, 45, 0.55); margin-bottom: 12rpx; }
.pc-row { display: flex; align-items: center; gap: 16rpx; padding: 10rpx 0; }
.pc-sub { font-size: 26rpx; color: rgba(45, 45, 45, 0.7); }
.pc-row .pc-sub:first-child { min-width: 220rpx; }
.pc-time { margin-left: auto; font-size: 22rpx; color: rgba(45, 45, 45, 0.4); }
.step {
  width: 64rpx; height: 64rpx; line-height: 64rpx; text-align: center;
  background: $color-bone; border-radius: 8rpx; font-size: 32rpx; color: $color-ink;
  transition: transform 120ms ease;
}
.step:active { transform: scale(0.97); }
.seg { display: flex; gap: 12rpx; }
.seg-item {
  padding: 12rpx 32rpx; border-radius: 999rpx; background: $color-bone;
  font-size: 26rpx; color: rgba(45, 45, 45, 0.6); transition: transform 120ms ease;
}
.seg-item:active { transform: scale(0.97); }
.seg-item.on { background: $color-coal; color: #fff; font-weight: 600; }
.save-btn {
  margin-top: 40rpx; height: 92rpx; line-height: 92rpx;
  text-align: center; font-size: 32rpx; background-color: $color-coal; color: #fff;
  border-radius: 24rpx; font-weight: 600;
}
.save-btn::after { border: none; }
.remove-btn {
  margin-top: 20rpx; height: 84rpx; line-height: 84rpx; text-align: center;
  background: transparent; color: rgba(45, 45, 45, 0.5);
  border: $line; border-radius: 24rpx; font-size: 28rpx;
}
.remove-btn::after { border: none; }
</style>
