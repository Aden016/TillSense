<template>
  <view class="ps-switch" :class="{ 'is-on': checked, 'is-disabled': disabled }" @click="toggle">
    <view class="ps-switch__knob"></view>
  </view>
</template>

<script>
/**
 * 自绘开关：替代原生 <switch>（系统样式无法与蓝白设计稿统一）
 * @checked 当前状态；@disabled 禁用；切换时 emit('change', value)
 */
export default {
  name: 'pos-switch',
  props: {
    checked: { type: Boolean, default: false },
    disabled: { type: Boolean, default: false }
  },
  methods: {
    toggle() {
      if (this.disabled) return
      this.$emit('change', !this.checked)
    }
  }
}
</script>

<style lang="scss" scoped>
.ps-switch {
  width: 92rpx; height: 52rpx; flex-shrink: 0;
  border-radius: 999rpx;
  background: var(--pos-ink-300, $c-ink-300);
  padding: 4rpx;
  box-sizing: border-box;
  transition: background-color 0.2s $ease-standard;
}
.ps-switch.is-on { background: var(--pos-primary, $c-primary-500); }
.ps-switch.is-disabled { opacity: 0.45; }
.ps-switch__knob {
  width: 44rpx; height: 44rpx;
  border-radius: 50%;
  background: #fff;
  box-shadow: 0 2rpx 6rpx rgba(22, 24, 29, 0.12); /* 开关滑块阴影收敛到 ≤12% */
  transform: translateX(0);
  transition: transform 0.2s $ease-spring;
}
.ps-switch.is-on .ps-switch__knob { transform: translateX(40rpx); }
</style>
