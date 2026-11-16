<template>
  <view class="pos-nav">
    <view class="pos-nav__grid">
      <view
        v-for="it in items" :key="it.key"
        class="pos-nav__item" :class="{ 'is-active': active === it.key }"
        @click="go(it)"
      >
        <pos-icon :name="it.icon" :size="20" />
        <text>{{ it.label }}</text>
      </view>
    </view>
  </view>
</template>

<script>
const ITEMS = [
  { key: 'cashier', label: '收银台', icon: 'scan-line', url: '/pages/cashier/cashier' },
  { key: 'products', label: '商品', icon: 'package', url: '/pages/products/products' },
  { key: 'analytics', label: '经营', icon: 'bar-chart-3', url: '/pages/analytics/analytics' },
  { key: 'ai', label: 'AI', icon: 'sparkles', url: '/pages/ai/ai' }
]

export default {
  name: 'pos-nav',
  props: {
    active: { type: String, default: 'cashier' }
  },
  data() {
    return { items: ITEMS }
  },
  methods: {
    go(it) {
      if (it.key === this.active) return
      uni.switchTab({ url: it.url })
    }
  }
}
</script>

<style lang="scss" scoped>
/* 样式在 App.vue 全局（.pos-nav），此处不重复定义 */
</style>
