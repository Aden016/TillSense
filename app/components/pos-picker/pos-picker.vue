<template>
  <view v-if="modelValue" class="ov-mask" @touchmove.stop.prevent @click="cancel">
    <view class="ov-sheet" @click.stop>
      <!-- 头部：取消 / 标题 / 确定（仅 date 滚轮模式需要确定键） -->
      <view class="pp-head">
        <text class="pp-head__btn pp-head__cancel" @click="cancel">取消</text>
        <view class="pp-head__center">
          <text class="ov-title">{{ title }}</text>
          <text v-if="mode === 'date'" class="pp-date-preview pos-num">{{ datePreview }}</text>
        </view>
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
      <view v-else class="pp-wheel-wrap">
        <view class="pp-wheel__selection"></view>
        <picker-view class="pp-wheel" :value="wheelIndex" indicator-style="height: 88rpx;" @change="onWheelChange">
          <picker-view-column>
            <view v-for="opt in yearOptions" :key="opt" class="pp-wheel__item">
              <text class="pp-wheel__label pos-num">{{ opt }}</text>
            </view>
          </picker-view-column>
          <picker-view-column>
            <view v-for="opt in monthOptions" :key="opt" class="pp-wheel__item">
              <text class="pp-wheel__label pos-num">{{ opt }}</text>
            </view>
          </picker-view-column>
          <picker-view-column>
            <view v-for="opt in dayOptions" :key="opt" class="pp-wheel__item">
              <text class="pp-wheel__label pos-num">{{ opt }}</text>
            </view>
          </picker-view-column>
        </picker-view>
      </view>
    </view>
  </view>
</template>

<script>
import {
  applyDateWheelChange,
  createDatePickerState,
  formatDateFromWheel
} from '@/utils/date-picker.js'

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
    return {
      selIndex: 0,
      wheelIndex: [0, 0, 0],
      yearOptions: [],
      monthOptions: [],
      dayOptions: [],
      yearFrom: 0,
      yearTo: 0
    }
  },
  computed: {
    datePreview() {
      if (this.mode !== 'date') return ''
      return formatDateFromWheel(this.yearFrom, this.wheelIndex)
    }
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
        const state = createDatePickerState(this.value, new Date())
        this.yearFrom = state.yearFrom
        this.yearTo = state.yearTo
        this.yearOptions = state.yearOptions
        this.monthOptions = state.monthOptions
        this.dayOptions = state.dayOptions
        this.wheelIndex = state.wheelIndex
      }
    },
    onWheelChange(e) {
      const next = Array.isArray(e.detail.value) ? e.detail.value.slice(0, 3).map(Number) : [0, 0, 0]
      const state = applyDateWheelChange({
        yearFrom: this.yearFrom,
        yearTo: this.yearTo,
        next
      })
      this.dayOptions = state.dayOptions
      this.wheelIndex = state.wheelIndex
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
        this.$emit('confirm', formatDateFromWheel(this.yearFrom, this.wheelIndex))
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
.pp-head__center {
  flex: 1 1 auto;
  min-width: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4rpx;
}
.pp-date-preview {
  font-size: 25rpx;
  color: var(--pos-primary-700, $c-primary-700);
  font-weight: 600;
}

.pp-list { max-height: 640rpx; padding-bottom: 12rpx; }

/* date 滚轮 */
.pp-wheel-wrap {
  position: relative;
  height: 400rpx;
  padding: 0 28rpx;
  box-sizing: border-box;
}
.pp-wheel { height: 400rpx; }
.pp-wheel__selection {
  position: absolute;
  z-index: 2;
  left: 28rpx;
  right: 28rpx;
  top: 156rpx;
  height: 88rpx;
  border-top: 1rpx solid var(--pos-primary-200, $c-primary-200);
  border-bottom: 1rpx solid var(--pos-primary-200, $c-primary-200);
  border-radius: 12rpx;
  background: rgba(37, 99, 235, 0.06);
  pointer-events: none;
}
.pp-wheel__item {
  display: flex; align-items: center; justify-content: center;
  height: 88rpx;
}
.pp-wheel__label { font-size: 30rpx; color: var(--pos-ink-900, $c-ink-900); }
</style>
