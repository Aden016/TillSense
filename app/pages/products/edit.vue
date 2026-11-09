<template>
  <view class="pos-app pos-app--safe">
    <view class="pos-topbar ed-topbar">
      <view class="pos-topbar__left">
        <view class="pos-iconbtn" hover-class="card-press" :hover-stay-time="80" @click="goBack">
          <pos-icon name="chevron-left" :size="20" />
        </view>
        <view class="pos-topbar__titles">
          <view class="pos-page-title">{{ form.id ? '编辑商品' : '新建商品' }}</view>
          <view class="pos-page-sub">录入后即可在收银台扫码售卖</view>
        </view>
      </view>
      <view class="ed-save-top" hover-class="card-press" @click="save(false)">保存</view>
    </view>

    <view class="pos-body ed-body">
      <!-- 商品照片 -->
      <view class="photo" hover-class="card-press" :hover-stay-time="80" @click="pickPhoto">
        <image v-if="form.image" class="photo__img" :src="form.image" mode="aspectFill" />
        <view v-else class="photo__empty">
          <pos-icon name="camera" :size="22" color="#2563EB" />
          <view class="photo__title">拍摄商品照片</view>
          <view class="photo__sub">正面清晰照，收银时更容易找货</view>
        </view>
        <view v-if="form.image" class="photo__retake">换一张</view>
      </view>
      <view class="photo__note">
        <text class="photo__pick" @click="chooseGallery">从图库选择</text>
        <text>选填</text>
      </view>

      <!-- 条码 -->
      <view class="pos-card ed-card">
        <view class="pos-label">商品条码</view>
        <view class="code-row">
          <input class="pos-input code-input pos-num" v-model="form.barcode" placeholder="扫码带入或手输" placeholder-class="pos-ph" />
          <view class="code-scan" hover-class="card-press" @click="scanCode">
            <pos-icon name="scan-line" :size="16" color="#1E40AF" />
            <text>扫码</text>
          </view>
        </view>
      </view>

      <!-- 基本信息 + 价格 -->
      <view class="pos-card ed-card">
        <view class="pos-field">
          <text class="pos-label">商品名称</text>
          <input class="pos-input" v-model="form.name" placeholder="如：冰红茶 500ml" placeholder-class="pos-ph" />
        </view>

        <view class="pos-field">
          <text class="pos-label">规格（选填）</text>
          <input class="pos-input" v-model="form.spec" placeholder="如：550ml 瓶装" placeholder-class="pos-ph" />
        </view>

        <view class="pos-field">
          <text class="pos-label">分类</text>
          <scroll-view scroll-x class="cat-scroll" :show-scrollbar="false">
            <view class="cat-row">
              <view
                v-for="c in allCategories" :key="c"
                class="pos-chip cat-chip" :class="{ 'pos-chip--on': form.category === c }"
                @click="form.category = form.category === c ? '' : c"
              >{{ c }}</view>
              <view class="pos-chip cat-chip cat-chip--add" @click="addCategory">＋ 新增</view>
            </view>
          </scroll-view>
        </view>

        <view class="price-grid">
          <view class="price-cell">
            <text class="pos-label">进价</text>
            <view class="price-box">
              <text class="price-pre pos-num">¥</text>
              <input class="price-input pos-num" type="digit" v-model="form.cost" placeholder="0.00" placeholder-class="pos-ph" />
            </view>
          </view>
          <view class="price-cell">
            <text class="pos-label">售价</text>
            <view class="price-box price-box--main">
              <text class="price-pre pos-num">¥</text>
              <input class="price-input pos-num" type="digit" v-model="form.price" placeholder="0.00" placeholder-class="pos-ph" />
            </view>
          </view>
        </view>
        <view class="margin-line">
          <text class="margin-num pos-num" :class="{ 'is-bad': marginValue < 0 }">毛利 ¥{{ fmt(profitPerUnit) }} · 毛利率 {{ marginValue }}%</text>
        </view>
      </view>

      <!-- 库存 + 货架 + 临期 -->
      <view class="pos-card ed-card">
        <view class="pos-field">
          <text class="pos-label">初始库存</text>
          <view class="stock-row">
            <view class="stock-step" @click="stepStock(-1)"><pos-icon name="minus" :size="14" /></view>
            <input class="pos-input stock-input pos-num" type="digit" v-model="form.stock" placeholder="0" placeholder-class="pos-ph" />
            <view class="stock-step" @click="stepStock(1)"><pos-icon name="plus" :size="14" color="#1D4ED8" /></view>
            <picker mode="selector" :range="units" :value="unitIndex" @change="onUnitChange">
              <view class="unit-picker">
                <text>{{ form.unit_type === 'weight' ? '斤' : (form.unit || '件') }}</text>
                <pos-icon name="chevron-down" :size="14" />
              </view>
            </picker>
          </view>
        </view>

        <view class="pos-field">
          <text class="pos-label">货架号</text>
          <input class="pos-input" v-model="form.shelf_no" placeholder="如 A2-3，方便找货" placeholder-class="pos-ph" />
        </view>

        <view class="switch-row">
          <view class="pos-grow">
            <view class="switch-title">临期提醒</view>
            <view class="switch-sub">到期前 {{ form.expire_warn_days || 30 }} 天在商品列表标黄</view>
          </view>
          <switch :checked="keepExpire" color="#2563EB" style="transform: scale(0.8)" @change="onExpireToggle" />
        </view>
        <view v-if="keepExpire" class="expire-row">
          <picker mode="date" :value="form.expire_date || ''" @change="e => form.expire_date = e.detail.value">
            <view class="date-value">{{ form.expire_date || '选择到期日期' }}</view>
          </picker>
          <view class="warn-days">
            <text class="pos-label">提前</text>
            <input class="warn-input pos-num" type="number" v-model="form.expire_warn_days" placeholder="30" placeholder-class="pos-ph" />
            <text class="pos-label">天</text>
          </view>
        </view>
      </view>

      <!-- 更多设置：保留原有 PLU / 阈值 / 快捷 / 供应商能力 -->
      <view class="pos-card ed-card">
        <view class="more-title">更多设置</view>
        <view class="switch-row">
          <view class="pos-grow">
            <view class="switch-title">显示在收银台快捷键</view>
            <view class="switch-sub">常卖商品建议打开</view>
          </view>
          <switch :checked="form.is_quick == 1" color="#2563EB" style="transform: scale(0.8)" @change="onQuickChange" />
        </view>

        <view v-if="form.unit_type === 'weight'" class="pos-field">
          <text class="pos-label">秤码编码（PLU）</text>
          <input class="pos-input pos-num" type="number" v-model="form.plu" placeholder="电子秤里设置的商品编码" placeholder-class="pos-ph" />
        </view>

        <view class="pos-field">
          <text class="pos-label">低库存阈值</text>
          <input class="pos-input pos-num" type="number" v-model="form.low_stock_threshold" placeholder="默认 5，低于该值提示补货" placeholder-class="pos-ph" />
        </view>

        <view class="pos-field">
          <text class="pos-label">供应商</text>
          <input class="pos-input" v-model="form.supplier" placeholder="选填，记清进货渠道" placeholder-class="pos-ph" />
        </view>
      </view>

      <!-- 最近进价（功能 14） -->
      <view v-if="purchases.length" class="pos-card ed-card">
        <view class="pos-label">最近进价</view>
        <view v-for="pu in purchases" :key="pu.id" class="pc-row">
          <text class="pc-sub pos-num">+{{ pu.qty }} @ ¥{{ fmt(pu.cost) }}</text>
          <text v-if="pu.supplier" class="pc-sub pos-truncate">{{ pu.supplier }}</text>
          <text class="pc-time pos-num">{{ fmtTime(pu.created_at) }}</text>
        </view>
      </view>

      <view v-if="form.id" class="remove" @click="remove">删除（停售，保留历史销售记录）</view>
    </view>

    <!-- 吸底操作 -->
    <view class="ed-foot">
      <view v-if="!form.id" class="pos-btn pos-btn--line ed-foot__again" @click="save(true)">保存并继续</view>
      <view class="pos-btn pos-btn--lg ed-foot__save" @click="save(false)">
        <pos-icon name="check" :size="18" color="#FFFFFF" />
        保存商品
      </view>
    </view>
  </view>
</template>

<script>
import { select, exec, esc } from '@/utils/db.js'
import { fmt } from '@/utils/money.js'
import { persistImage } from '@/utils/photo.js'

const DEFAULT_CATEGORIES = ['饮料', '零食', '日用', '烟酒']
const UNITS = ['件', '瓶', '包', '袋', '盒', '罐', '个', '斤']
/* 设计稿自带商品实拍图，作为内置图库供直接选用（避免用占位符凑图） */
const GALLERY = [
  { label: '矿泉水', path: '/static/products/product-water.jpg' },
  { label: '抽纸', path: '/static/products/product-tissue.jpg' },
  { label: '泡面', path: '/static/products/product-noodles.jpg' },
  { label: '火腿肠', path: '/static/products/product-sausage.jpg' },
  { label: '香烟', path: '/static/products/product-cigarette.jpg' },
  { label: '购物袋', path: '/static/products/product-bag.jpg' },
  { label: '打火机', path: '/static/products/product-lighter.jpg' }
]

const EMPTY_FORM = () => ({
  id: null, barcode: '', name: '', price: '', cost: '', stock: '', low_stock_threshold: '',
  unit_type: 'fixed', plu: '', is_quick: 0, supplier: '', category: '', shelf_no: '',
  expire_date: '', spec: '', unit: '件', image: '', expire_warn_days: 30
})

export default {
  data() {
    return {
      form: EMPTY_FORM(),
      purchases: [],
      categories: [],
      keepExpire: false,
      units: UNITS,
      gallery: GALLERY,
      uploading: false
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
    },
    /** 常用分类 + 已有分类去重 */
    allCategories() {
      const set = []
      DEFAULT_CATEGORIES.concat(this.categories).forEach(c => {
        if (c && !set.includes(c)) set.push(c)
      })
      return set
    },
    unitIndex() {
      const u = this.form.unit_type === 'weight' ? '斤' : (this.form.unit || '件')
      const i = this.units.indexOf(u)
      return i >= 0 ? i : 0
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
    /** 拍摄/选择商品照片并持久化到应用私有目录 */
    pickPhoto() {
      if (this.uploading) return
      uni.chooseImage({
        count: 1,
        sizeType: ['compressed'],
        sourceType: ['camera', 'album'],
        success: async res => {
          const path = res.tempFilePaths && res.tempFilePaths[0]
          if (!path) return
          this.uploading = true
          try {
            this.form.image = await persistImage(path)
          } catch (e) {
            console.error('保存商品照片失败', e)
            uni.showToast({ title: '照片保存失败', icon: 'none' })
          } finally {
            this.uploading = false
          }
        },
        fail: () => {}
      })
    },
    /** 从设计稿内置图库选图 */
    chooseGallery() {
      uni.showActionSheet({
        itemList: this.gallery.map(g => g.label),
        success: res => {
          const g = this.gallery[res.tapIndex]
          if (g) this.form.image = g.path
        }
      })
    },
    addCategory() {
      uni.showModal({
        title: '新增分类',
        editable: true,
        placeholderText: '如：生鲜',
        success: r => {
          if (!r.confirm) return
          const v = String(r.content || '').trim()
          if (!v) return
          if (!this.categories.includes(v)) this.categories.push(v)
          this.form.category = v
        }
      })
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
    onUnitChange(e) {
      const unit = this.units[Number(e.detail.value)] || '件'
      this.form.unit = unit
      this.form.unit_type = unit === '斤' ? 'weight' : 'fixed'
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
        const warnDays = Number(f.expire_warn_days)
        const expireWarn = Number.isInteger(warnDays) && warnDays > 0 ? warnDays : 30
        const unit = f.unit_type === 'weight' ? '斤' : (f.unit || '件')
        if (f.id) {
          await exec(`UPDATE products SET barcode=${esc(f.barcode)}, name=${esc(f.name)},
            price=${Number(f.price)}, cost=${Number(f.cost) || 0}, stock=${Number(f.stock) || 0},
            low_stock_threshold=${threshold}, unit_type=${esc(f.unit_type || 'fixed')},
            plu=${esc(plu || null)},
            spec=${esc(f.spec || null)}, unit=${esc(unit)}, image=${esc(f.image || null)},
            expire_warn_days=${expireWarn},
            is_quick=${f.is_quick ? 1 : 0},
            supplier=${esc(f.supplier || null)}, category=${esc(f.category || null)},
            shelf_no=${esc(f.shelf_no || null)}, expire_date=${esc(f.expire_date || null)},
            updated_at=${now} WHERE id=${f.id}`)
        } else {
          await exec(`INSERT INTO products (barcode, name, price, cost, stock, low_stock_threshold, unit_type, plu, spec, unit, image, expire_warn_days, is_quick, supplier, category, shelf_no, expire_date, created_at, updated_at)
            VALUES (${esc(f.barcode)}, ${esc(f.name)}, ${Number(f.price)}, ${Number(f.cost) || 0},
            ${Number(f.stock) || 0}, ${threshold}, ${esc(f.unit_type || 'fixed')}, ${esc(plu || null)},
            ${esc(f.spec || null)}, ${esc(unit)}, ${esc(f.image || null)}, ${expireWarn}, ${f.is_quick ? 1 : 0},
            ${esc(f.supplier || null)}, ${esc(f.category || null)}, ${esc(f.shelf_no || null)}, ${esc(f.expire_date || null)}, ${now}, ${now})`)
        }
        uni.showToast({ title: '已保存', icon: 'success' })
        if (again) {
          // 保留分类/计价方式，方便连续录同一类商品
          this.form = { ...EMPTY_FORM(), category: f.category, unit_type: f.unit_type, unit: unit, supplier: f.supplier }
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
.ed-topbar { padding: 4rpx 27rpx 15rpx; }
.ed-body { padding: 0 27rpx 15rpx; gap: 15rpx; padding-bottom: calc(180rpx + env(safe-area-inset-bottom)); }
.ed-save-top {
  height: 64rpx; padding: 0 24rpx; border-radius: 999rpx;
  border: 1rpx solid var(--pos-border); background: var(--pos-card);
  color: var(--pos-ink-700); font-size: 23rpx; font-weight: 600;
  display: flex; align-items: center; flex-shrink: 0;
}

/* 照片卡：虚线蓝框 */
.photo {
  position: relative; border: 1rpx dashed var(--pos-primary-300); border-radius: 31rpx;
  background: var(--pos-primary-50); min-height: 190rpx;
  display: flex; align-items: center; justify-content: center; overflow: hidden;
}
.photo__img { width: 100%; height: 190rpx; display: block; }
.photo__empty { display: flex; flex-direction: column; align-items: center; gap: 6rpx; padding: 24rpx; }
.photo__title { font-size: 25rpx; font-weight: 600; color: var(--pos-primary-700); }
.photo__sub { font-size: 21rpx; color: var(--pos-ink-500); }
.photo__retake {
  position: absolute; right: 15rpx; bottom: 15rpx; padding: 6rpx 16rpx; border-radius: 999rpx;
  background: rgba(22, 24, 29, 0.66); color: #FFFFFF; font-size: 19rpx;
}
.photo__note {
  display: flex; align-items: center; justify-content: space-between;
  font-size: 19rpx; color: var(--pos-ink-400); margin-top: -8rpx;
}
.photo__pick { color: var(--pos-primary-600); font-weight: 600; }

.ed-card { padding: 19rpx 23rpx 21rpx; display: flex; flex-direction: column; gap: 19rpx; }
.code-row { display: flex; align-items: center; gap: 12rpx; }
.code-input { flex: 1 1 auto; }
.code-scan {
  height: 92rpx; padding: 0 23rpx; border-radius: 19rpx; flex-shrink: 0;
  background: var(--pos-primary-50); border: 1rpx solid var(--pos-primary-100);
  color: var(--pos-primary-700); font-size: 25rpx; font-weight: 600;
  display: flex; align-items: center; gap: 8rpx;
}

.cat-scroll { margin: 0 -4rpx; white-space: nowrap; }
.cat-row { display: flex; gap: 12rpx; padding: 2rpx 4rpx; }
.cat-chip { flex-shrink: 0; }
.cat-chip--add { color: var(--pos-primary-700); border-style: dashed; }

.price-grid { display: flex; gap: 15rpx; }
.price-cell { flex: 1 1 0; min-width: 0; display: flex; flex-direction: column; gap: 10rpx; }
.price-box {
  display: flex; align-items: center; gap: 4rpx; height: 92rpx; padding: 0 19rpx;
  border: 1rpx solid var(--pos-input); border-radius: 19rpx; background: var(--pos-card);
  box-sizing: border-box;
}
.price-box--main { border-color: var(--pos-primary-200); background: var(--pos-primary-50); }
.price-pre { font-size: 25rpx; color: var(--pos-ink-400); }
.price-input { flex: 1 1 auto; height: 100%; font-size: 34rpx; font-weight: 700; color: var(--pos-ink-900); }
.price-box--main .price-input { color: var(--pos-primary-600); }
.margin-line { padding-top: 4rpx; }
.margin-num { font-size: 21rpx; font-weight: 600; color: var(--pos-state-success); }
.margin-num.is-bad { color: var(--pos-state-error); }

.stock-row { display: flex; align-items: center; gap: 12rpx; }
.stock-input { flex: 1 1 auto; text-align: center; font-size: 31rpx; font-weight: 700; }
.stock-step {
  width: 77rpx; height: 92rpx; flex-shrink: 0; border-radius: 19rpx;
  border: 1rpx solid var(--pos-border); background: var(--pos-paper-soft);
  display: flex; align-items: center; justify-content: center;
}
.unit-picker {
  display: flex; align-items: center; gap: 6rpx; height: 92rpx; padding: 0 19rpx;
  border: 1rpx solid var(--pos-input); border-radius: 19rpx; background: var(--pos-card);
  font-size: 25rpx; color: var(--pos-ink-900); box-sizing: border-box; flex-shrink: 0;
}

.switch-row { display: flex; align-items: center; gap: 15rpx; }
.switch-title { font-size: 25rpx; font-weight: 600; color: var(--pos-ink-900); }
.switch-sub { font-size: 21rpx; color: var(--pos-ink-400); margin-top: 2rpx; }
.expire-row { display: flex; align-items: center; gap: 15rpx; }
.date-value {
  height: 80rpx; line-height: 80rpx; padding: 0 23rpx; border: 1rpx solid var(--pos-border);
  border-radius: 19rpx; font-size: 25rpx; color: var(--pos-ink-900); background: var(--pos-paper-soft);
}
.warn-days { display: flex; align-items: center; gap: 6rpx; }
.warn-input {
  width: 90rpx; height: 64rpx; text-align: center; border: 1rpx solid var(--pos-border);
  border-radius: 12rpx; font-size: 25rpx; color: var(--pos-ink-900);
}

.more-title { font-size: 23rpx; font-weight: 600; color: var(--pos-ink-700); letter-spacing: 0.02em; }
.pc-row { display: flex; align-items: center; gap: 15rpx; padding: 12rpx 0; border-top: 1rpx solid var(--pos-line-soft); }
.pc-row:first-of-type { border-top: none; }
.pc-sub { font-size: 23rpx; color: var(--pos-ink-700); }
.pc-sub:first-child { min-width: 190rpx; flex-shrink: 0; }
.pc-time { margin-left: auto; font-size: 19rpx; color: var(--pos-ink-400); flex-shrink: 0; }

.remove { text-align: center; padding: 19rpx 0 8rpx; font-size: 23rpx; color: var(--pos-state-error); }

.ed-foot {
  position: fixed; left: 0; right: 0; bottom: 0; z-index: 55;
  display: flex; align-items: center; gap: 15rpx;
  padding: 15rpx 27rpx calc(15rpx + env(safe-area-inset-bottom));
  background: var(--pos-card); border-top: 1rpx solid var(--pos-border);
  box-sizing: border-box;
}
.ed-foot__again { flex: 0 0 240rpx; height: 108rpx; }
.ed-foot__save { flex: 1 1 auto; }
</style>
