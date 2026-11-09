<template>
  <view class="screen">
    <view class="topbar">
      <view class="topbar-left">
        <view class="ui-iconbtn" hover-class="card-press" @click="goBack">
          <uni-icons type="left" size="18" color="#16181D" />
        </view>
        <view class="topbar-titles">
          <view class="page-title">{{ form.id ? '编辑商品' : '新建商品' }}</view>
          <view class="page-sub">{{ form.id ? `商品 #${form.id}` : '条形码 / 名称 / 售价为必填' }}</view>
        </view>
      </view>
    </view>

    <view class="screen-body">
      <!-- 条码：扫码带入或手输 -->
      <view class="ui-card">
        <view class="ui-label">条形码</view>
        <view class="barcode-row">
          <input class="ui-input ui-input--num barcode-input" v-model="form.barcode" placeholder="扫码带入或手输" placeholder-class="ui-ph" />
          <view class="ui-btn ui-btn--sm barcode-scan" @click="scanCode">
            <uni-icons type="scan" size="14" color="#FFFFFF" />
            扫码
          </view>
        </view>
        <view class="hint">扫不出时可手输；按斤商品还需填写秤码编码（PLU）</view>
      </view>

      <!-- 基本信息 -->
      <view class="ui-card form-card">
        <view class="ui-field">
          <text class="ui-label">商品名称</text>
          <input class="ui-input" v-model="form.name" placeholder="如：冰红茶 500ml" placeholder-class="ui-ph" />
        </view>

        <view class="ui-field">
          <text class="ui-label">分类</text>
          <scroll-view v-if="categories.length" scroll-x class="cat-scroll" :show-scrollbar="false">
            <view class="cat-row">
              <view
                v-for="c in categories" :key="c"
                class="ui-chip" :class="{ 'is-on': form.category === c }"
                @click="form.category = form.category === c ? '' : c"
              >{{ c }}</view>
            </view>
          </scroll-view>
          <input class="ui-input" v-model="form.category" placeholder="输入或选择分类，如 饮料 / 零食" placeholder-class="ui-ph" />
        </view>

        <view class="ui-field">
          <text class="ui-label">货架号</text>
          <input class="ui-input" v-model="form.shelf_no" placeholder="如 A2-3，方便找货" placeholder-class="ui-ph" />
        </view>
      </view>

      <!-- 价格 -->
      <view class="ui-card">
        <view class="price-grid">
          <view class="price-cell">
            <text class="ui-label">进货价（元）</text>
            <input class="price-input ui-num" type="digit" v-model="form.cost" placeholder="0.00" placeholder-class="ui-ph" />
          </view>
          <view class="price-cell">
            <text class="ui-label">售价（元）</text>
            <input class="price-input ui-num price-input--main" type="digit" v-model="form.price" placeholder="0.00" placeholder-class="ui-ph" />
          </view>
        </view>
        <view class="margin-line">
          <text class="ui-muted">毛利率</text>
          <text class="margin-num ui-num" :class="{ 'is-bad': marginValue < 0 }">{{ marginValue }}%</text>
          <text class="margin-gap ui-muted ui-num">毛利 ¥{{ fmt(profitPerUnit) }}/{{ form.unit_type === 'weight' ? '斤' : '件' }}</text>
        </view>
      </view>

      <!-- 库存与计价 -->
      <view class="ui-card form-card">
        <view class="ui-field">
          <text class="ui-label">库存（{{ form.unit_type === 'weight' ? '斤' : '件' }}）</text>
          <view class="stock-row">
            <view class="stock-step" @click="stepStock(-1)"><uni-icons type="minus" size="14" color="#374151" /></view>
            <input class="ui-input ui-input--num stock-input" type="digit" v-model="form.stock" placeholder="0" placeholder-class="ui-ph" />
            <view class="stock-step" @click="stepStock(1)"><uni-icons type="plus" size="14" color="#1D4ED8" /></view>
          </view>
        </view>

        <view class="ui-field">
          <text class="ui-label">计价方式</text>
          <view class="seg-row">
            <view class="ui-chip" :class="{ 'is-on': form.unit_type !== 'weight' }" @click="form.unit_type = 'fixed'">按件</view>
            <view class="ui-chip" :class="{ 'is-on': form.unit_type === 'weight' }" @click="form.unit_type = 'weight'">按斤（称重）</view>
          </view>
        </view>

        <!-- 秤码编码（功能 8）：秤签扫码后按 PLU 带出重量 -->
        <view v-if="form.unit_type === 'weight'" class="ui-field">
          <text class="ui-label">秤码编码（PLU）</text>
          <input class="ui-input ui-input--num" type="number" v-model="form.plu" placeholder="电子秤里设置的商品编码，选填" placeholder-class="ui-ph" />
        </view>

        <view class="ui-field">
          <text class="ui-label">低库存阈值</text>
          <input class="ui-input ui-input--num" type="number" v-model="form.low_stock_threshold" placeholder="默认 5，低于该值提示补货" placeholder-class="ui-ph" />
        </view>
      </view>

      <!-- 更多设置 -->
      <view class="ui-card form-card">
        <view class="switch-row">
          <view class="ui-grow">
            <view class="switch-title">显示在收银台快捷键</view>
            <view class="switch-sub">常卖商品建议打开</view>
          </view>
          <switch :checked="form.is_quick == 1" color="#2563EB" style="transform: scale(0.8)" @change="onQuickChange" />
        </view>

        <view class="ui-field">
          <text class="ui-label">供应商</text>
          <input class="ui-input" v-model="form.supplier" placeholder="选填，记清进货渠道" placeholder-class="ui-ph" />
        </view>

        <view class="switch-row">
          <view class="ui-grow">
            <view class="switch-title">记录保质期</view>
            <view class="switch-sub">临期 7 天会在商品页提示</view>
          </view>
          <switch :checked="keepExpire" color="#2563EB" style="transform: scale(0.8)" @change="onExpireToggle" />
        </view>
        <view v-if="keepExpire" class="ui-field">
          <picker mode="date" :value="form.expire_date || ''" @change="e => form.expire_date = e.detail.value">
            <view class="date-value">{{ form.expire_date || '选择到期日期' }}</view>
          </picker>
        </view>
      </view>

      <!-- 最近进价（功能 14） -->
      <view v-if="purchases.length" class="ui-card">
        <view class="ui-label">最近进价</view>
        <view v-for="pu in purchases" :key="pu.id" class="pc-row">
          <text class="pc-sub ui-num">+{{ pu.qty }} @ ¥{{ fmt(pu.cost) }}</text>
          <text v-if="pu.supplier" class="pc-sub ui-truncate">{{ pu.supplier }}</text>
          <text class="pc-time ui-num">{{ fmtTime(pu.created_at) }}</text>
        </view>
      </view>

      <!-- 底部操作 -->
      <view class="actions">
        <view v-if="!form.id" class="ui-btn ui-btn--line ui-btn--lg actions-more" @click="save(true)">保存并继续</view>
        <view class="ui-btn ui-btn--lg actions-save" @click="save(false)">保存</view>
      </view>
      <view v-if="form.id" class="remove" @click="remove">删除（停售，保留历史销售记录）</view>
      <view class="bottom-gap"></view>
    </view>
  </view>
</template>

<script>
import { select, exec, esc } from '@/utils/db.js'
import { fmt } from '@/utils/money.js'

const EMPTY_FORM = () => ({
  id: null, barcode: '', name: '', price: '', cost: '', stock: '', low_stock_threshold: '',
  unit_type: 'fixed', plu: '', is_quick: 0, supplier: '', category: '', shelf_no: '', expire_date: ''
})

export default {
  data() {
    return {
      form: EMPTY_FORM(),
      purchases: [],
      categories: [],
      keepExpire: false
    }
  },
  onLoad(query) {
    this.loadCategories()
    if (query.barcode) this.form.barcode = query.barcode
    if (query.id) this.loadById(Number(query.id))
  },
  computed: {
    /** 毛利率（%）：售价为 0 时不显示负值误导 */
    marginValue() {
      const price = Number(this.form.price) || 0
      const cost = Number(this.form.cost) || 0
      if (price <= 0) return 0
      return Math.round((price - cost) / price * 100)
    },
    profitPerUnit() {
      return Math.max(0, (Number(this.form.price) || 0) - (Number(this.form.cost) || 0))
    }
  },
  methods: {
    fmt,
    goBack() {
      uni.navigateBack()
    },
    fmtTime(ts) {
      if (!ts) return ''
      const d = new Date(ts)
      const p = n => String(n).padStart(2, '0')
      return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
    },
    async loadCategories() {
      try {
        const rows = await select(`SELECT DISTINCT category FROM products WHERE is_active = 1 AND category IS NOT NULL AND category != ''`)
        this.categories = rows.map(r => r.category)
      } catch (e) {
        console.error('加载分类失败', e)
      }
    },
    async loadById(id) {
      const rows = await select(`SELECT * FROM products WHERE id = ${id}`)
      if (rows.length) {
        this.form = { ...EMPTY_FORM(), ...rows[0] }
        this.keepExpire = !!rows[0].expire_date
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
    scanCode() {
      uni.scanCode({
        success: res => { this.form.barcode = String(res.result || '').trim() },
        fail: () => {}
      })
    },
    stepStock(d) {
      const s = (Number(this.form.stock) || 0) + d
      this.form.stock = Math.max(0, s)
    },
    onQuickChange(e) {
      this.form.is_quick = e.detail.value ? 1 : 0
    },
    onExpireToggle(e) {
      this.keepExpire = e.detail.value
      if (!this.keepExpire) this.form.expire_date = ''
    },
    /**
     * 保存商品（保持原逻辑：条码唯一、PLU 唯一、阈值兜底 5）
     * @param {boolean} again 保存后不返回，清空表单继续新建
     */
    async save(again) {
      const f = this.form
      if (!f.barcode || !f.name || !f.price) {
        uni.showToast({ title: '条码/名称/售价必填', icon: 'none' })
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
        // 秤码编码：去空格 + 唯一性校验（重复会让秤签加错商品）
        const plu = String(f.plu || '').trim()
        if (plu) {
          const dupPlu = await select(`SELECT id, name FROM products WHERE plu = ${esc(plu)} AND is_active = 1 AND id != ${f.id != null ? f.id : 0}`)
          if (dupPlu.length) {
            uni.showToast({ title: `秤码编码已被「${dupPlu[0].name}」使用`, icon: 'none' })
            return
          }
        }
        if (f.id) {
          await exec(`UPDATE products SET barcode=${esc(f.barcode)}, name=${esc(f.name)},
            price=${Number(f.price)}, cost=${Number(f.cost) || 0}, stock=${Number(f.stock) || 0},
            low_stock_threshold=${threshold}, unit_type=${esc(f.unit_type || 'fixed')},
            plu=${esc(plu || null)},
            is_quick=${f.is_quick ? 1 : 0},
            supplier=${esc(f.supplier || null)}, category=${esc(f.category || null)},
            shelf_no=${esc(f.shelf_no || null)}, expire_date=${esc(f.expire_date || null)},
            updated_at=${now} WHERE id=${f.id}`)
        } else {
          await exec(`INSERT INTO products (barcode, name, price, cost, stock, low_stock_threshold, unit_type, plu, is_quick, supplier, category, shelf_no, expire_date, created_at, updated_at)
            VALUES (${esc(f.barcode)}, ${esc(f.name)}, ${Number(f.price)}, ${Number(f.cost) || 0},
            ${Number(f.stock) || 0}, ${threshold}, ${esc(f.unit_type || 'fixed')}, ${esc(plu || null)}, ${f.is_quick ? 1 : 0},
            ${esc(f.supplier || null)}, ${esc(f.category || null)}, ${esc(f.shelf_no || null)}, ${esc(f.expire_date || null)}, ${now}, ${now})`)
        }
        uni.showToast({ title: '已保存', icon: 'success' })
        if (again) {
          // 保留分类/计价方式，方便连续录同一类商品
          this.form = { ...EMPTY_FORM(), category: f.category, unit_type: f.unit_type, supplier: f.supplier }
          this.keepExpire = false
          return
        }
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
    }
  }
}
</script>

<style lang="scss" scoped>
.barcode-row { display: flex; align-items: center; gap: 16rpx; margin-top: 10rpx; }
.barcode-input { flex: 1 1 auto; height: 96rpx; font-size: 34rpx; letter-spacing: 0.04em; }
.barcode-scan { height: 96rpx; border-radius: $r-md; padding: 0 28rpx; flex-shrink: 0; }
.hint { font-size: 21rpx; color: $c-ink-400; margin-top: 12rpx; line-height: 1.4; }

.form-card { display: flex; flex-direction: column; gap: 24rpx; }
.form-card .ui-input { height: 80rpx; }
.cat-scroll { margin: 0 -4rpx; }
.cat-row { display: flex; gap: 12rpx; padding: 2rpx 4rpx; }
.cat-row .ui-chip { flex-shrink: 0; height: 56rpx; }

/* 价格两栏 */
.price-grid { display: flex; gap: 20rpx; }
.price-cell { flex: 1 1 0; min-width: 0; display: flex; flex-direction: column; gap: 10rpx; }
.price-input {
  height: 100rpx; border: 1rpx solid $c-line; border-radius: $r-md; padding: 0 22rpx;
  font-size: 40rpx; font-weight: 700; color: $c-ink-900; background: #fff;
}
.price-input--main { color: $c-primary-600; border-color: $c-primary-200; background: $c-primary-50; }
.margin-line {
  display: flex; align-items: baseline; gap: 12rpx; margin-top: 20rpx;
  padding-top: 18rpx; border-top: 1rpx dashed $c-line; font-size: 23rpx;
}
.margin-num { font-size: 30rpx; font-weight: 700; color: $c-success; }
.margin-num.is-bad { color: $c-error; }
.margin-gap { margin-left: auto; font-size: 22rpx; }

/* 库存步进 */
.stock-row { display: flex; align-items: center; gap: 16rpx; }
.stock-input { flex: 1 1 auto; text-align: center; height: 80rpx; font-size: 32rpx; font-weight: 700; }
.stock-step {
  width: 80rpx; height: 80rpx; flex-shrink: 0; border-radius: $r-md;
  border: 1rpx solid $c-line; background: $c-paper-soft;
  display: flex; align-items: center; justify-content: center;
}
.seg-row { display: flex; gap: 12rpx; }

/* 开关行 */
.switch-row { display: flex; align-items: center; gap: 16rpx; }
.switch-title { font-size: 26rpx; font-weight: 500; color: $c-ink-900; }
.switch-sub { font-size: 21rpx; color: $c-ink-400; margin-top: 2rpx; }
.date-value {
  height: 80rpx; line-height: 80rpx; padding: 0 24rpx; border: 1rpx solid $c-line;
  border-radius: $r-md; font-size: 26rpx; color: $c-ink-900;
}

/* 最近进价 */
.pc-row { display: flex; align-items: center; gap: 16rpx; padding: 12rpx 0; border-top: 1rpx solid $c-line-soft; }
.pc-row:first-of-type { border-top: none; }
.pc-sub { font-size: 24rpx; color: $c-ink-700; }
.pc-sub:first-child { min-width: 200rpx; flex-shrink: 0; }
.pc-time { margin-left: auto; font-size: 21rpx; color: $c-ink-400; flex-shrink: 0; }

/* 底部操作 */
.actions { display: flex; gap: 16rpx; margin-top: 8rpx; }
.actions-more { flex: 0 0 240rpx; }
.actions-save { flex: 1 1 auto; }
.remove {
  text-align: center; padding: 24rpx 0 8rpx; font-size: 24rpx; color: $c-error;
}
.bottom-gap { height: 24rpx; }
</style>
