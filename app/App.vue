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
/* 页头：大标题 + 灰色小副题，无装饰（标题用字间距替代手动空格） */
.masthead { padding: 16rpx 0 8rpx; }
.masthead-title { font-size: 44rpx; font-weight: 700; color: $color-ink; letter-spacing: 0.08em; }
.masthead-sub { display: block; font-size: 24rpx; color: rgba(45, 45, 45, 0.45); margin-top: 8rpx; letter-spacing: 0.02em; }
/* 数字：等宽数字对齐 */
.num { font-variant-numeric: tabular-nums; }
/* 简约卡片：白底 + 圆角 + 轻投影 */
.card {
  background: #fff; border-radius: $radius; box-shadow: $shadow;
  padding: 24rpx; margin-top: 20rpx;
  transition: transform 120ms $ease-standard, opacity 120ms $ease-standard;
}
.row-line { border-bottom: $line; }
/* 列表入场动画（staggered，配合 animation-delay） */
.fade-up { animation: fadeUp 0.2s $ease-standard both; }
@keyframes fadeUp {
  from { opacity: 0; transform: translateY(12rpx); }
  to { opacity: 1; transform: translateY(0); }
}
/* 可点击行卡按压反馈（hover-class 目标类）：整行铺浅墨底 */
.row-hover { background: $press-bg; }
/* 独立卡片按压反馈（hover-class 目标类）：轻微下压 */
.card-press { transform: scale(0.985); opacity: 0.92; }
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
.empty { color: rgba(45, 45, 45, 0.4); text-align: center; padding: 80rpx 0; font-size: 26rpx; letter-spacing: 0.02em; }
/* ===== 底部半屏面板（全局收敛：遮罩淡入 + 面板上滑入场） ===== */
.mask {
  position: fixed; left: 0; right: 0; top: 0; bottom: 0;
  background: rgba(13, 13, 13, 0.45); z-index: 100;
  display: flex; flex-direction: column; justify-content: flex-end;
  animation: maskIn 0.2s ease both;
}
@keyframes maskIn {
  from { opacity: 0; }
  to { opacity: 1; }
}
.sheet {
  background: #fff; border-radius: 32rpx 32rpx 0 0;
  padding: 40rpx;
  padding-bottom: calc(40rpx + env(safe-area-inset-bottom));
  display: flex; flex-direction: column;
  animation: sheetIn 0.26s $ease-standard both;
}
@keyframes sheetIn {
  from { opacity: 0; transform: translateY(80rpx); }
  to { opacity: 1; transform: translateY(0); }
}
.sheet-title { font-size: 34rpx; font-weight: 700; color: $color-ink; }
.sheet-sub { font-size: 24rpx; color: rgba(45, 45, 45, 0.55); margin-top: 12rpx; }
.sheet-sub.center { text-align: center; }
.sheet-btns { display: flex; gap: 20rpx; margin-top: 32rpx; }
.sheet-btns .btn-ink, .sheet-btns .btn-bone { flex: 1; height: 92rpx; line-height: 92rpx; text-align: center; font-size: 30rpx; }
.sheet-btns.col { flex-direction: column; }
</style>
