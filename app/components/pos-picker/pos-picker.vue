<template>
  <view v-if="modelValue" class="ov-mask" @touchmove.stop.prevent @click="cancel">
    <view class="ov-sheet" @click.stop>
      <!-- 头部：取消 / 标题 / 确定（仅 date 滚轮模式需要确定键） -->
      <view class="pp-head">
        <text class="pp-head__btn pp-head__cancel" @click="cancel">取消</text>
        <text class="ov-title">{{ title }}</text>
        <text v-if="mode === 'date'" class="pp-head__btn pp-head__confirm" @click="confirm">确定</text>
        <text v-else class="pp-head__btn"></text>
      </view>

      <!-- selector：选项列表，点选即确认；选中项蓝底高亮 + 对勾 -->
      <scroll-view v-if="mode === 'selector'" scroll-y class="pp-list">
        <view
          v-for="(opt, i) in range" :key="i"
          class="ov-item ov-item--left" :class="{ 'is-selected': i === selIndex }"
          hover-class="row-hover" :hover-stay-time="80"
          @click="pick(i)"
        >
          <text>{{ opt }}</text>
          <pos-icon v-if="i === selIndex" name="check" :size="18" color="#2563EB" />
        </view>
      </scroll-view>

      <!-- date：年 / 月 / 日三列滚轮 -->
      <picker-view v-else class="pp-wheel" :value="wheelIndex" @change="onWheelChange">
        <picker-view-column v-for="(col, c) in wheelCols" :key="c">
          <view v-for="opt in col" :key="opt" class="pp-wheel__item">
            <text class="pp-wheel__label pos-num">{{ opt }}</text>
          </view>
        </picker-view-column>
      </picker-view>
    </view>
  </view>
</template>

<script>
/**
 * 底部半屏选择器：替代原生 <picker>（系统弹窗样式无法定制）
 * - mode="selector"：选项列表（单列 range），点选即确认，confirm 回传选中项文本
 * - mode="date"：年/月/日滚轮，confirm 回传 'YYYY-MM-DD'
 * v-model 控制显隐；@confirm(value) / @cancel
 * 视觉规格走 App.vue 全局 .ov-* 浮层基件
 */
export default {
  name: 'pos-picker',
  props: {
    /** v-model 控制显隐 */
    modelValue: { type: Boolean, default: false },
    mode: { type: String, default: 'selector' },
    title: { type: String, default: '请选择' },
    /** selector 模式的选项数组 */
    range: { type: Array, default: () => [] },
    /** selector 模式传当前索引；date 模式传 'YYYY-MM-DD' 或空（默认今天） */
    value: { type: [Number, String], default: null }
  },
  data() {
    return { selIndex: 0, wheelIndex: [0, 0, 0], wheelCols: [] }
  },
  watch: {
    modelValue: {
      immediate: true,
      handler(v) {
        if (v) this.$nextTick(() => this.initValue())
      }
    }
  },
  methods: {
    initValue() {
      if (this.mode === 'selector') {
        const i = Number(this.value)
        this.selIndex = i >= 0 && i < this.range.length ? i : 0
      } else {
        const d = this.parseDate(this.value) || new Date()
        const y = d.getFullYear()
        const m = d.getMonth()
        const day = d.getDate()
        this.yearFrom = y - 10
        this.wheelCols = this.buildCols(y, m)
        this.wheelIndex = [10, m, day - 1]
      }
    },
    parseDate(v) {
      if (!v) return null
      const m = String(v).match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/)
      if (!m) return null
      return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]))
    },
    buildCols(year, month) {
      const days = new Date(year, month + 1, 0).getDate()
      const years = []
      for (let y = year - 10; y <= year + 10; y++) years.push(`${y}年`)
      const months = []
      for (let i = 1; i <= 12; i++) months.push(`${i}月`)
      const ds = []
      for (let i = 1; i <= days; i++) ds.push(`${i}日`)
      return [years, months, ds]
    },
    onWheelChange(e) {
      const v = e.detail.value
      const oldYear = this.yearFrom + this.wheelIndex[0]
      const oldMonth = this.wheelIndex[1]
      this.wheelIndex = v
      // 年或月变化后天数不同：重建日列并把日索引收敛到合法范围
      if (this.wheelIndex[0] !== oldYear - this.yearFrom || this.wheelIndex[1] !== oldMonth) {
        const y = this.yearFrom + this.wheelIndex[0]
        const m = this.wheelIndex[1]
        const dayMax = new Date(y, m + 1, 0).getDate()
        const day = Math.min(this.wheelIndex[2] + 1, dayMax)
        this.wheelCols = this.buildCols(y, m)
        this.$nextTick(() => { this.wheelIndex = [this.wheelIndex[0], this.wheelIndex[1], day - 1] })
      }
    },
    /** selector 点选即确认（收银场景效率优先，无需再按确定） */
    pick(i) {
      this.selIndex = i
      this.confirm()
    },
    confirm() {
      if (this.mode === 'selector') {
        const val = this.range[this.selIndex]
        this.$emit('confirm', val != null ? String(val) : '')
      } else {
        const y = this.yearFrom + this.wheelIndex[0]
        const m = this.wheelIndex[1] + 1
        const d = this.wheelIndex[2] + 1
        const p = n => String(n).padStart(2, '0')
        this.$emit('confirm', `${y}-${p(m)}-${p(d)}`)
      }
      this.$emit('update:modelValue', false)
    },
    cancel() {
      this.$emit('cancel')
      this.$emit('update:modelValue', false)
    }
  }
}
</script>

<style lang="scss" scoped>
/* 遮罩 / 面板 / 选项行样式来自 App.vue 全局 .ov-* 浮层基件；
   此处只保留头部与滚轮局部 */
.pp-head {
  display: flex; align-items: center; justify-content: space-between;
  padding: 32rpx 32rpx 12rpx;
}
.pp-head__btn { font-size: 30rpx; font-weight: 500; width: 96rpx; }
.pp-head__cancel { color: var(--pos-ink-500, $c-ink-500); }
.pp-head__confirm { color: var(--pos-primary-600, $c-primary-600); font-weight: 700; text-align: right; }

.pp-list { max-height: 640rpx; padding-bottom: 12rpx; }

/* date 滚轮 */
.pp-wheel { height: 400rpx; }
.pp-wheel__item {
  display: flex; align-items: center; justify-content: center;
  height: 88rpx;
}
.pp-wheel__label { font-size: 29rpx; color: var(--pos-ink-900, $c-ink-900); }
</style>
