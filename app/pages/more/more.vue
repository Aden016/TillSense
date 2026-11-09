<template>
  <view class="page">
    <view class="masthead">
      <text class="masthead-title">功 能</text>
      <text class="masthead-sub">按场景分组 · 全部本地离线</text>
    </view>

    <!-- 分组：按使用频率与场景划分，组内行卡样式完全一致 -->
    <view v-for="g in groups" :key="g.title" class="section">
      <text class="sec-title">{{ g.title }}</text>
      <view class="card group-card">
        <view
          v-for="(item, i) in g.items" :key="item.name"
          class="nav-row fade-up"
          :style="{ animationDelay: `${i * 30}ms` }"
          hover-class="row-hover"
          :hover-stay-time="80"
          @click="go(item.url)"
        >
          <view class="nav-icon">
            <uni-icons :type="item.icon" size="20" color="#1D4ED8" />
          </view>
          <view class="nav-text">
            <text class="nav-name">{{ item.name }}</text>
            <text class="nav-desc">{{ item.desc }}</text>
          </view>
          <uni-icons type="right" size="16" color="rgba(107, 114, 128, 0.5)" />
        </view>
      </view>
    </view>
  </view>
</template>

<script>
/** 功能中心：全 App 次要功能的唯一入口，从收银台右上角“更多”进入 */
export default {
  data() {
    return {
      groups: [
        {
          title: '日常经营',
          items: [
            { name: '赊账本', desc: '记录赊账与还款催收', icon: 'wallet', url: '/pages/ledger/ledger' },
            { name: '预约订货', desc: '登记预订与到货提醒', icon: 'calendar', url: '/pages/reservations/reservations' },
            { name: '订单记录', desc: '查流水 · 退货 / 作废', icon: 'list', url: '/pages/orders/orders' }
          ]
        },
        {
          title: '商品与供货',
          items: [
            { name: '供应商', desc: '进货记录与欠款汇总', icon: 'shop', url: '/pages/suppliers/suppliers' },
            { name: '导入导出', desc: 'CSV 批量建档 / 盘点 / 备份', icon: 'download', url: '/pages/data/data' }
          ]
        },
        {
          title: '分析工具',
          items: [
            { name: '利润计算器', desc: '算毛利率和保本销量', icon: 'tune', url: '/pages/tools/simulator' }
          ]
        }
      ]
    }
  },
  methods: {
    go(url) {
      uni.navigateTo({ url })
    }
  }
}
</script>

<style lang="scss" scoped>
.sec-title { display: block; margin: 28rpx 4rpx 0; font-size: 26rpx; font-weight: 600; color: $c-ink-500; }
.group-card { padding: 8rpx 24rpx; }

/* 功能行卡：图标块 + 名称/描述 + 箭头，按压态整行变色反馈（hover-class 用全局 row-hover） */
.nav-row {
  display: flex; align-items: center; gap: 20rpx;
  padding: 24rpx 0;
  border-bottom: $line;
  transition: background-color 120ms ease;
}
.nav-row:last-child { border-bottom: none; }

.nav-icon {
  width: 72rpx; height: 72rpx; flex: 0 0 72rpx;
  background: $c-primary-50; border: 1rpx solid $c-primary-100; border-radius: $radius;
  display: flex; align-items: center; justify-content: center;
}
.nav-text { flex: 1; display: flex; flex-direction: column; gap: 6rpx; min-width: 0; }
.nav-name { font-size: 30rpx; font-weight: 600; color: $color-ink; }
.nav-desc { font-size: 24rpx; color: $c-ink-500; }
</style>
