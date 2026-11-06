<script>
import { initDB } from '@/utils/db.js'

export default {
  onLaunch() {
    // #ifdef APP-PLUS
    initDB()
      .then(() => console.log('[TillSense] 数据库就绪'))
      .catch(err => {
        console.error('[TillSense] 数据库初始化失败', err)
        uni.showToast({ title: '数据库初始化失败，请重启 App', icon: 'none' })
      })
    // #endif
  }
}
</script>

<style lang="scss">
page {
  background-color: $color-paper;
  color: $color-ink;
  font-family: -apple-system, 'Helvetica Neue', 'PingFang SC', 'Microsoft YaHei', sans-serif;
}
.page {
  padding: 32rpx;
  min-height: 100vh;
  box-sizing: border-box;
}
/* 页头：大标题 + 灰色小副题，无装饰 */
.masthead { padding: 16rpx 0 8rpx; }
.masthead-title { font-size: 44rpx; font-weight: 700; color: $color-ink; }
.masthead-sub { display: block; font-size: 24rpx; color: rgba(45, 45, 45, 0.45); margin-top: 8rpx; }
/* 数字：等宽数字对齐 */
.num { font-variant-numeric: tabular-nums; }
/* 简约卡片：白底 + 圆角 + 轻投影 */
.card {
  background: #fff; border-radius: $radius; box-shadow: $shadow;
  padding: 24rpx; margin-top: 20rpx;
}
.row-line { border-bottom: $line; }
/* 列表入场动画（staggered，配合 animation-delay） */
.fade-up { animation: fadeUp 0.2s cubic-bezier(0.2, 0, 0, 1) both; }
@keyframes fadeUp {
  from { opacity: 0; transform: translateY(12rpx); }
  to { opacity: 1; transform: translateY(0); }
}
/* 主按钮：深色圆角块 */
.btn-ink {
  background-color: $color-coal; color: #fff;
  border-radius: $radius-btn; font-weight: 600;
  transition: transform 120ms ease;
}
.btn-ink:active { transform: scale(0.97); }
.btn-ink::after { border: none; }
/* 次级按钮：浅块 */
.btn-bone {
  background-color: $color-bone; color: $color-ink;
  border-radius: $radius-btn;
  transition: transform 120ms ease;
}
.btn-bone:active { transform: scale(0.97); }
.btn-bone::after { border: none; }
.empty { color: rgba(45, 45, 45, 0.4); text-align: center; padding: 80rpx 0; font-size: 26rpx; }
</style>
