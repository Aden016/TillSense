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
        <input v-model="form.stock" type="number" placeholder="0" />
      </view>
      <view class="field">
        <text class="label">低库存阈值</text>
        <input v-model="form.low_stock_threshold" type="number" placeholder="默认 5" />
      </view>
      <button type="primary" @click="save">保存</button>
      <button v-if="form.id" type="warn" @click="remove">删除（停售）</button>
    </view>
  </view>
</template>

<script>
import { select, exec, esc } from '@/utils/db.js'

export default {
  data() {
    return {
      form: { id: null, barcode: '', name: '', price: '', cost: '', stock: '', low_stock_threshold: '' }
    }
  },
  onLoad(query) {
    if (query.barcode) this.form.barcode = query.barcode
    if (query.id) this.loadById(Number(query.id))
  },
  methods: {
    async loadById(id) {
      const rows = await select(`SELECT * FROM products WHERE id = ${id}`)
      if (rows.length) this.form = { ...rows[0] }
    },
    async save() {
      const f = this.form
      if (!f.barcode || !f.name || !f.price) {
        uni.showToast({ title: '条码/名称/售价必填', icon: 'none' })
        return
      }
      try {
        // 查重（排除自己）
        const dup = await select(`SELECT id FROM products WHERE barcode = ${esc(f.barcode)} AND id != ${f.id ?? 0}`)
        if (dup.length) {
          uni.showToast({ title: '条码已存在', icon: 'none' })
          return
        }
        const now = Date.now()
        const threshold = Number(f.low_stock_threshold) || 5
        if (f.id) {
          await exec(`UPDATE products SET barcode=${esc(f.barcode)}, name=${esc(f.name)},
            price=${Number(f.price)}, cost=${Number(f.cost) || 0}, stock=${Number(f.stock) || 0},
            low_stock_threshold=${threshold}, updated_at=${now} WHERE id=${f.id}`)
        } else {
          await exec(`INSERT INTO products (barcode, name, price, cost, stock, low_stock_threshold, created_at, updated_at)
            VALUES (${esc(f.barcode)}, ${esc(f.name)}, ${Number(f.price)}, ${Number(f.cost) || 0},
            ${Number(f.stock) || 0}, ${threshold}, ${now}, ${now})`)
        }
        uni.showToast({ title: '已保存', icon: 'success' })
        setTimeout(() => uni.navigateBack(), 600)
      } catch (e) {
        console.error('保存失败', e)
        uni.showToast({ title: '保存失败', icon: 'none' })
      }
    },
    async remove() {
      // 有销售记录的商品不做物理删除，仅停售（is_active=0）
      await exec(`UPDATE products SET is_active = 0, updated_at = ${Date.now()} WHERE id = ${this.form.id}`)
      uni.showToast({ title: '已停售', icon: 'success' })
      setTimeout(() => uni.navigateBack(), 600)
    }
  }
}
</script>

<style scoped>
.form { background: #fff; border-radius: 12rpx; padding: 24rpx; display: flex; flex-direction: column; gap: 24rpx; }
.field { display: flex; align-items: center; gap: 20rpx; }
.label { width: 160rpx; font-size: 28rpx; color: #333; }
</style>
