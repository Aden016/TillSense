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
          hover-class="nav-row-hover"
          :hover-stay-time="80"
          @click="go(item.url)"
        >
          <view class="nav-icon">
            <uni-icons :type="item.icon" size="20" color="#0D0D0D" />
          </view>
          <view class="nav-text">
            <text class="nav-name">{{ item.name }}</text>
            <text class="nav-desc">{{ item.desc }}</text>
          </view>
          <uni-icons type="right" size="16" color="rgba(45, 45, 45, 0.3)" />
        </view>
      </view>
    </view>
  </view>
</template>

<script>
/** 功能中心：全 App 次要功能的唯一入口，按场景分组（tab 第 5 位） */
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
            { name: '库存盘点', desc: '实盘差异调整 · 自动留痕', icon: 'checkbox', url: '/pages/stocktake/stocktake' },
            { name: '供应商', desc: '进货记录与欠款汇总', icon: 'shop', url: '/pages/suppliers/suppliers' },
            { name: '导入导出', desc: 'CSV 批量建档 / 盘点 / 备份', icon: 'download', url: '/pages/data/data' }
          ]
        },
        {
          title: '数据与安全',
          items: [
            { name: '操作日志', desc: '盘点 / 库存调整 / 退货 / 改价', icon: 'list', url: '/pages/logs/logs' }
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
.sec-title { display: block; margin: 28rpx 4rpx 0; font-size: 26rpx; font-weight: 600; color: rgba(45, 45, 45, 0.5); }
.group-card { padding: 8rpx 24rpx; }

/* 功能行卡：图标块 + 名称/描述 + 箭头，按压态整行变色反馈 */
.nav-row {
  display: flex; align-items: center; gap: 20rpx;
  padding: 24rpx 0;
  border-bottom: $line;
  transition: background-color 120ms ease;
}
.nav-row:last-child { border-bottom: none; }
/* 可点击状态：按压时整行铺浅骨色，松开恢复 */
.nav-row-hover { background: rgba(232, 228, 221, 0.5); }

.nav-icon {
  width: 72rpx; height: 72rpx; flex: 0 0 72rpx;
  background: $color-bone; border-radius: $radius;
  display: flex; align-items: center; justify-content: center;
}
.nav-text { flex: 1; display: flex; flex-direction: column; gap: 6rpx; min-width: 0; }
.nav-name { font-size: 30rpx; font-weight: 600; color: $color-ink; }
.nav-desc { font-size: 24rpx; color: rgba(45, 45, 45, 0.5); }
</style>
