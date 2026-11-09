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
/* ===================== 基础版面 ===================== */
page {
  background-color: $c-paper;
  color: $c-ink-900;
  font-family: -apple-system, 'PingFang SC', 'Noto Sans SC', 'Microsoft YaHei', sans-serif;
  font-size: 28rpx;
  line-height: 1.45;
}
.num { font-variant-numeric: tabular-nums; }

/* ===================== 新设计稿页面骨架（cashier/checkout/products/analytics） ===================== */
.screen {
  min-height: 100vh;
  display: flex;
  flex-direction: column;
  background: $c-paper;
  box-sizing: border-box;
  padding-top: var(--status-bar-height);
  padding-bottom: env(safe-area-inset-bottom);
}
.screen-body {
  flex: 1 1 auto;
  padding: 0 28rpx 24rpx;
  display: flex;
  flex-direction: column;
  gap: 16rpx;
}
.topbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 20rpx;
  padding: 12rpx 28rpx 20rpx;
  flex-shrink: 0;
}
.topbar-left { display: flex; align-items: center; gap: 16rpx; min-width: 0; }
.topbar-titles { min-width: 0; }
.page-title { font-size: 42rpx; font-weight: 600; line-height: 1.22; letter-spacing: -0.01em; color: $c-ink-900; }
.page-sub { font-size: 24rpx; color: $c-ink-500; margin-top: 4rpx; }
.page-sub--truncate { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }

/* ===================== 卡片 / 分区 ===================== */
.ui-card {
  background: #fff;
  border: 1rpx solid $c-line;
  border-radius: $r-lg;
  box-shadow: $shadow-card;
  color: $c-ink-900;
  box-sizing: border-box;
}
.ui-card--flat { box-shadow: none; }
.ui-card--ink { background: $c-ink-900; border-color: $c-ink-900; color: #fff; }
.ui-sect {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 16rpx;
  margin: 6rpx 4rpx 0;
}
.ui-sect-title { font-size: 26rpx; font-weight: 600; letter-spacing: 0.02em; color: $c-ink-700; }
.ui-sect-meta { font-size: 22rpx; color: $c-ink-400; font-variant-numeric: tabular-nums; }
.ui-divider { height: 1rpx; background: $c-line-soft; }

/* ===================== 金额 ===================== */
.ui-amount {
  font-family: $font-number;
  font-variant-numeric: tabular-nums;
  font-weight: 700;
  letter-spacing: -0.02em;
}
.ui-cur { font-size: 0.62em; font-weight: 600; margin-right: 2rpx; }
.ui-amount--xl { font-size: 60rpx; line-height: 1.05; }
.ui-amount--lg { font-size: 44rpx; line-height: 1.08; }
.ui-amount--md { font-size: 34rpx; line-height: 1.15; }

/* ===================== 按钮 ===================== */
.ui-btn {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 12rpx;
  height: 88rpx;
  padding: 0 32rpx;
  border: 1rpx solid transparent;
  border-radius: $r-md;
  background: $c-primary-500;
  color: #fff;
  font-size: 30rpx;
  font-weight: 600;
  transition: transform 120ms ease, background-color 180ms ease;
  white-space: nowrap;
  box-sizing: border-box;
}
.ui-btn::after { border: none; }
.ui-btn:active { transform: scale(0.985); }
.ui-btn--block { width: 100%; }
.ui-btn--lg { height: 100rpx; font-size: 32rpx; }
.ui-btn--line { background: #fff; border-color: $c-line; color: $c-ink-900; }
.ui-btn--soft { background: $c-primary-50; border-color: $c-primary-100; color: $c-primary-700; }
.ui-btn--ghost { background: $c-paper-soft; color: $c-ink-900; }
.ui-btn--sm { height: 64rpx; padding: 0 24rpx; border-radius: $r-sm; font-size: 24rpx; }
.ui-iconbtn {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 80rpx;
  height: 80rpx;
  border-radius: $r-md;
  border: 1rpx solid $c-line;
  background: #fff;
  color: $c-ink-700;
  flex-shrink: 0;
  box-sizing: border-box;
}
.ui-iconbtn--primary { background: $c-primary-500; border-color: $c-primary-500; color: #fff; }

/* ===================== 徽标 / 标签 ===================== */
.ui-chip {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8rpx;
  height: 60rpx;
  padding: 0 24rpx;
  border-radius: $r-full;
  border: 1rpx solid $c-line;
  background: #fff;
  color: $c-ink-500;
  font-size: 24rpx;
  font-weight: 500;
  white-space: nowrap;
  box-sizing: border-box;
}
.ui-chip.is-on {
  background: $c-primary-50;
  border-color: $c-primary-200;
  color: $c-primary-700;
  font-weight: 600;
}
.ui-tag {
  display: inline-flex;
  align-items: center;
  height: 36rpx;
  padding: 0 12rpx;
  border-radius: $r-sm;
  font-size: 20rpx;
  font-weight: 600;
  letter-spacing: 0.02em;
  white-space: nowrap;
}
.ui-tag--error { background: #FDECEE; color: $c-error; }
.ui-tag--warning { background: #FFF4E5; color: $c-warning; }
.ui-tag--success { background: #E8F7EE; color: $c-success; }
.ui-tag--neutral { background: $c-paper-soft; color: $c-ink-500; }

/* ===================== 商品缩略 / 步进 ===================== */
.ui-thumb {
  width: 84rpx;
  height: 84rpx;
  border-radius: $r-md;
  background: $c-paper-soft;
  border: 1rpx solid $c-line-soft;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  color: $c-primary-600;
  font-size: 30rpx;
  font-weight: 700;
}
.ui-thumb--sm { width: 76rpx; height: 76rpx; border-radius: $r-sm; }
.ui-step {
  display: inline-flex;
  align-items: center;
  height: 52rpx;
  border: 1rpx solid $c-line;
  border-radius: $r-sm;
  background: #fff;
  overflow: hidden;
  flex-shrink: 0;
}
.ui-step__btn {
  width: 52rpx;
  height: 52rpx;
  display: flex;
  align-items: center;
  justify-content: center;
  color: $c-ink-700;
  font-size: 26rpx;
}
.ui-step__btn--plus { color: $c-primary-600; }
.ui-step__value {
  min-width: 44rpx;
  text-align: center;
  font-size: 24rpx;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  color: $c-ink-900;
}

/* ===================== 表单 ===================== */
.ui-field { display: flex; flex-direction: column; gap: 10rpx; }
.ui-label { font-size: 24rpx; font-weight: 500; color: $c-ink-500; letter-spacing: 0.02em; }
.ui-input {
  width: 100%;
  height: 88rpx;
  padding: 0 26rpx;
  border: 1rpx solid $c-line;
  border-radius: $r-md;
  background: #fff;
  color: $c-ink-900;
  font-size: 28rpx;
  font-variant-numeric: tabular-nums;
  box-sizing: border-box;
}
.ui-input--num { font-family: $font-number; font-weight: 600; }
.ui-ph { color: $c-ink-300; }

/* ===================== 进度 ===================== */
.ui-progress { height: 12rpx; border-radius: $r-full; background: $c-line-soft; overflow: hidden; }
.ui-progress__bar { height: 100%; border-radius: $r-full; background: $c-primary-500; }

/* ===================== 通用小工具 ===================== */
.ui-row { display: flex; align-items: center; gap: 16rpx; }
.ui-grow { flex: 1 1 auto; min-width: 0; }
.ui-truncate { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.ui-muted { color: $c-ink-500; }
.ui-num { font-family: $font-number; font-variant-numeric: tabular-nums; }

/* ===================== 旧页面通用样式（保留，配色随令牌切换） ===================== */
.page { padding: 32rpx; min-height: 100vh; box-sizing: border-box; }
.masthead { padding: 16rpx 0 8rpx; }
.masthead-title { font-size: 44rpx; font-weight: 700; color: $color-ink; letter-spacing: 0.08em; }
.masthead-sub { display: block; font-size: 24rpx; color: $c-ink-500; margin-top: 8rpx; letter-spacing: 0.02em; }
.card {
  background: #fff; border-radius: $r-lg; box-shadow: $shadow-card;
  border: 1rpx solid $c-line;
  padding: 24rpx; margin-top: 20rpx;
  transition: transform 120ms $ease-standard, opacity 120ms $ease-standard;
}
.row-line { border-bottom: $line; }
.fade-up { animation: fadeUp 0.2s $ease-standard both; }
@keyframes fadeUp {
  from { opacity: 0; transform: translateY(12rpx); }
  to { opacity: 1; transform: translateY(0); }
}
.row-hover { background: $press-bg; }
.card-press { transform: scale(0.985); opacity: 0.92; }
.btn-ink {
  background-color: $c-primary-500; color: #fff;
  border-radius: $radius-btn; font-weight: 600;
  transition: transform 120ms ease;
}
.btn-ink:active { transform: scale(0.97); }
.btn-ink::after { border: none; }
.btn-bone {
  background-color: $c-paper-soft; color: $c-ink-900;
  border-radius: $radius-btn;
  transition: transform 120ms ease;
}
.btn-bone:active { transform: scale(0.97); }
.btn-bone::after { border: none; }
.empty { color: $c-ink-400; text-align: center; padding: 80rpx 0; font-size: 26rpx; letter-spacing: 0.02em; }

/* ===================== 底部半屏面板 ===================== */
.mask {
  position: fixed; left: 0; right: 0; top: 0; bottom: 0;
  background: rgba(22, 24, 29, 0.45); z-index: 100;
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
.sheet-title { font-size: 34rpx; font-weight: 700; color: $c-ink-900; }
.sheet-sub { font-size: 24rpx; color: $c-ink-500; margin-top: 12rpx; }
.sheet-sub.center { text-align: center; }
.sheet-btns { display: flex; gap: 20rpx; margin-top: 32rpx; }
.sheet-btns .btn-ink, .sheet-btns .btn-bone { flex: 1; height: 92rpx; line-height: 92rpx; text-align: center; font-size: 30rpx; }
.sheet-btns.col { flex-direction: column; }
</style>
