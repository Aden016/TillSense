<template>
  <view v-if="modelValue" class="pp-mask" @touchmove.stop.prevent @click="cancel">
    <view class="pp-sheet" @click.stop>
      <!-- 头部：取消 / 标题 / 确定 -->
      <view class="pp-head">
        <text class="pp-head__btn pp-head__cancel" @click="cancel">取消</text>
        <text class="pp-head__title">{{ title }}</text>
        <text class="pp-head__btn pp-head__confirm" @click="confirm">确定</text>
      </view>

      <!-- selector：选项列表，选中项高亮 + 对勾 -->
      <scroll-view v-if="mode === 'selector'" scroll-y class="pp-list">
        <view
          v-for="(opt, i) in range" :key="i"
          class="pp-list__item" :class="{ 'is-selected': i === selIndex }"
          hover-class="row-hover" :hover-stay-time="80"
          @click="selIndex = i"
        >
          <text class="pp-list__label">{{ opt }}</text>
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
 * - mode="selector"：选项列表（单列 range），confirm 回传选中项文本
 * - mode="date"：年/月/日滚轮，confirm 回传 'YYYY-MM-DD'
 * v-model 控制显隐；@confirm(value) / @cancel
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
.pp-mask {
  position: fixed; left: 0; right: 0; top: 0; bottom: 0;
  z-index: 999;
  background: rgba(22, 24, 29, 0.45);
  display: flex; flex-direction: column; justify-content: flex-end;
  animation: ppMaskIn 0.2s ease both;
}
@keyframes ppMaskIn {
  from { opacity: 0; }
  to { opacity: 1; }
}
.pp-sheet {
  background: var(--pos-card, #fff);
  border-radius: 32rpx 32rpx 0 0;
  padding-bottom: calc(20rpx + env(safe-area-inset-bottom));
  animation: ppSheetIn 0.26s $ease-standard both;
}
@keyframes ppSheetIn {
  from { opacity: 0; transform: translateY(120rpx); }
  to { opacity: 1; transform: translateY(0); }
}
.pp-head {
  display: flex; align-items: center; justify-content: space-between;
  padding: 32rpx 32rpx 12rpx;
}
.pp-head__title { font-size: 31rpx; font-weight: 700; color: var(--pos-ink-900, $c-ink-900); }
.pp-head__btn { font-size: 27rpx; font-weight: 500; width: 96rpx; }
.pp-head__cancel { color: var(--pos-ink-500, $c-ink-500); }
.pp-head__confirm { color: var(--pos-primary-600, $c-primary-600); font-weight: 700; text-align: right; }

/* selector 选项列表 */
.pp-list { max-height: 640rpx; padding: 0 24rpx 12rpx; }
.pp-list__item {
  height: 100rpx;
  display: flex; align-items: center; justify-content: space-between;
  padding: 0 16rpx;
  border-radius: 15rpx;
  border-bottom: 1rpx solid var(--pos-line-soft, $c-line-soft);
}
.pp-list__item:last-child { border-bottom: none; }
.pp-list__item.is-selected {
  background: var(--pos-primary-50, $c-primary-50);
  border-bottom-color: transparent;
}
.pp-list__item.is-selected .pp-list__label { color: var(--pos-primary-700, $c-primary-700); font-weight: 700; }
.pp-list__label { font-size: 29rpx; color: var(--pos-ink-900, $c-ink-900); }

/* date 滚轮 */
.pp-wheel { height: 400rpx; }
.pp-wheel__item {
  display: flex; align-items: center; justify-content: center;
  height: 88rpx;
}
.pp-wheel__label { font-size: 29rpx; color: var(--pos-ink-900, $c-ink-900); }
</style>
