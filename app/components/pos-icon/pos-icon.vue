<template>
  <view class="pos-icon" :style="style"></view>
</template>

<script>
import { ICON_PATHS } from '@/utils/icons.js'

/* 设计稿使用 lucide 图标（CDN），这里改为本地 SVG + CSS mask：
   颜色跟随 currentColor，尺寸按设计稿 px 基准换算 rpx，离线可用 */
const cache = {}

function maskUrl(name) {
  if (cache[name]) return cache[name]
  const inner = ICON_PATHS[name] || ''
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="#000" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${inner}</svg>`
  const url = `url("data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}")`
  cache[name] = url
  return url
}

export default {
  name: 'pos-icon',
  props: {
    name: { type: String, required: true },
    /** 设计稿 px 尺寸（自动换算 rpx） */
    size: { type: [Number, String], default: 20 },
    color: { type: String, default: 'currentColor' }
  },
  computed: {
    style() {
      const url = maskUrl(this.name)
      const px = Number(this.size) || 20
      return {
        width: `${(px * 1.92).toFixed(2)}rpx`,
        height: `${(px * 1.92).toFixed(2)}rpx`,
        '-webkit-mask-image': url,
        'mask-image': url,
        'background-color': this.color
      }
    }
  }
}
</script>

<style lang="scss" scoped>
.pos-icon {
  display: block;
  flex-shrink: 0;
  -webkit-mask-size: contain;
  mask-size: contain;
  -webkit-mask-repeat: no-repeat;
  mask-repeat: no-repeat;
  -webkit-mask-position: center;
  mask-position: center;
}
</style>
