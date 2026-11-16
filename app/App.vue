<script>
import { initDB } from '@/utils/db.js'
import { seedDemoData } from '@/utils/seed.js'

export default {
  onLaunch() {
    // #ifdef APP-PLUS
    initDB()
      .then(() => seedDemoData())
      .then(seeded => {
        if (seeded) console.log('[TillSense] 首次启动：已灌入演示数据')
        else console.log('[TillSense] 数据库就绪')
      })
      .catch(err => {
        console.error('[TillSense] 数据库初始化失败', err)
        uni.showToast({ title: '数据库初始化失败，请重启 App', icon: 'none' })
      })
    // #endif
  }
}
</script>

<style lang="scss">
/* ===================== 内嵌字体（正式风格，随离线包发布，免费商用） =====================
   中文正文/常规层级：霞鹜新晰黑 Regular（IPA 许可，许可文本见 static/fonts/LICENSE-LXGWNeoXiHei*.md）
   中文标题/加粗层级：思源黑体 Bold（OFL），挂载到同 family 的 700 字重面，
   使 font-weight 600/700 的标题与强调文本直接命中真实 Bold，避免 webview 合成加粗 */
@font-face {
  font-family: 'LXGW Neo XiHei';
  src: url('/static/fonts/LXGWNeoXiHei.ttf');
  font-weight: 400;
}
/* 辅助层级（500）：新晰黑无 Medium 字重面，500 语义面回落 Regular，
   chip/label 等辅助文字靠颜色与字号区分层级（强调用字重或颜色，不加合成粗体） */
@font-face {
  font-family: 'LXGW Neo XiHei';
  src: url('/static/fonts/LXGWNeoXiHei.ttf');
  font-weight: 500;
}
@font-face {
  font-family: 'LXGW Neo XiHei';
  src: url('/static/fonts/SourceHanSansSC-Bold.otf');
  font-weight: 700;
}
@font-face {
  font-family: 'Barlow';
  src: url('/static/fonts/Barlow-Regular.ttf');
  font-weight: 400;
}
@font-face {
  font-family: 'Barlow';
  src: url('/static/fonts/Barlow-Bold.ttf');
  font-weight: 700;
}

/* ===================== 基础版面 ===================== */
page,
.pos-app {
  /* 设计稿设计令牌（colors_and_type.css 原值），页面内通过 var(--pos-*) 引用 */
  --pos-primary-50: #EFF4FF;
  --pos-primary-100: #DCE7FF;
  --pos-primary-200: #BBD0FF;
  --pos-primary-300: #93B4FF;
  --pos-primary-400: #5B8DEF;
  --pos-primary-500: #2563EB;
  --pos-primary-600: #1D4ED8;
  --pos-primary-700: #1E40AF;
  --pos-primary-800: #1E3A8A;
  --pos-primary-900: #172554;
  --pos-ink-900: #16181D;
  --pos-ink-800: #262A33;
  --pos-ink-700: #374151;
  --pos-ink-500: #6B7280;
  --pos-ink-400: #87919F;
  --pos-ink-300: #CBD2DA;
  --pos-paper: #FFFFFF;
  --pos-paper-soft: #F7F8FA;
  --pos-line: rgba(22, 24, 29, 0.14);
  --pos-line-soft: #F1F2F4;
  --pos-state-success: #16A34A;
  --pos-state-warning: #D97706;
  --pos-state-error: #E5484D;
  --pos-background: var(--pos-paper);
  --pos-foreground: var(--pos-ink-900);
  --pos-card: #FFFFFF;
  --pos-card-foreground: var(--pos-ink-900);
  --pos-primary: var(--pos-primary-500);
  --pos-primary-foreground: #FFFFFF;
  --pos-muted: #F7F8FA;
  --pos-muted-foreground: var(--pos-ink-500);
  --pos-border: var(--pos-line);
  --pos-input: var(--pos-line);
  --pos-on-ink: #FFFFFF;
  --pos-on-ink-muted: rgba(255, 255, 255, 0.66);
  --pos-on-ink-line: rgba(255, 255, 255, 0.18);
  --pos-radius-small: 12rpx;
  --pos-radius-medium: 23rpx;
  --pos-radius-large: 31rpx;
  --pos-radius-full: 999rpx;
  /* 阴影分级（与 uni.scss $shadow-* 同源）：宁淡勿重，多层叠加 */
  --pos-shadow-card: 0 1rpx 2rpx rgba(22, 24, 29, 0.04), 0 2rpx 4rpx rgba(22, 24, 29, 0.05), 0 4rpx 12rpx rgba(22, 24, 29, 0.05);
  --pos-shadow-float: 0 2rpx 4rpx rgba(22, 24, 29, 0.05), 0 8rpx 16rpx rgba(22, 24, 29, 0.07), 0 20rpx 40rpx rgba(22, 24, 29, 0.09);
  --pos-shadow-overlay: 0 4rpx 8rpx rgba(22, 24, 29, 0.06), 0 16rpx 32rpx rgba(22, 24, 29, 0.09), 0 32rpx 64rpx rgba(22, 24, 29, 0.12);

  background-color: $c-paper;
  color: $c-ink-900;
  font-family: $font-cn;
  /* 30rpx≈15.6px = Material Body 1(15sp)+1rpx 新晰黑字面率补偿；行距 1.53 = 23dp/15sp */
  font-size: 30rpx;
  line-height: 1.53;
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
.page-title { font-size: 41rpx; font-weight: 600; line-height: 1.22; letter-spacing: 0.005em; color: $c-ink-900; }
.page-sub { font-size: 25rpx; color: $c-ink-500; margin-top: 4rpx; }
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
.ui-sect-title { font-size: 33rpx; font-weight: 600; letter-spacing: 0.005em; color: $c-ink-700; }
.ui-sect-meta { font-size: 25rpx; color: $c-ink-500; font-variant-numeric: tabular-nums; }
.ui-divider { height: 1rpx; background: rgba(22, 24, 29, 0.14); }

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
  border-radius: $r-sm;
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
.ui-btn--lg { height: 100rpx; font-size: 30rpx; }
.ui-btn--line { background: #fff; border-color: $c-line; color: $c-ink-900; }
.ui-btn--soft { background: $c-primary-50; border-color: $c-primary-100; color: $c-primary-700; }
.ui-btn--ghost { background: $c-paper-soft; color: $c-ink-900; }
.ui-btn--sm { height: 64rpx; padding: 0 24rpx; border-radius: $r-sm; font-size: 25rpx; position: relative; }
/* 触控热区 44pt=84rpx：::after 透明外扩（视觉不变），64+24=88rpx 达标 */
.ui-btn--sm::after { content: ''; position: absolute; inset: -12rpx; }
.ui-iconbtn {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 80rpx;
  height: 80rpx;
  border-radius: $r-sm;
  border: 1rpx solid $c-line;
  background: #fff;
  color: $c-ink-700;
  flex-shrink: 0;
  box-sizing: border-box;
  position: relative;
}
/* 触控热区 44pt=84rpx：::after 透明外扩（视觉不变），80+8=88rpx 达标 */
.ui-iconbtn::after { content: ''; position: absolute; inset: -4rpx; }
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
  font-size: 25rpx;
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
  font-size: 25rpx;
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
  font-size: 25rpx;
}
.ui-step__btn--plus { color: $c-primary-600; }
.ui-step__value {
  min-width: 44rpx;
  text-align: center;
  font-size: 25rpx;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  color: $c-ink-900;
}

/* ===================== 表单 ===================== */
.ui-field { display: flex; flex-direction: column; gap: 10rpx; }
.ui-label { font-size: 25rpx; font-weight: 500; color: $c-ink-500; letter-spacing: 0.02em; }
.ui-input {
  width: 100%;
  height: 88rpx;
  padding: 0 26rpx;
  border: 1rpx solid $c-line;
  border-radius: $r-sm;
  background: #fff;
  color: $c-ink-900;
  font-size: 30rpx;
  font-variant-numeric: tabular-nums;
  box-sizing: border-box;
}
.ui-input--num { font-family: $font-number; font-weight: 600; }
.ui-ph { color: $c-ink-400; }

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
.masthead-title { font-size: 41rpx; font-weight: 700; color: $color-ink; letter-spacing: 0.005em; }
.masthead-sub { display: block; font-size: 25rpx; color: $c-ink-500; margin-top: 8rpx; letter-spacing: 0.02em; }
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
.empty { color: $c-ink-500; text-align: center; padding: 80rpx 0; font-size: 27rpx; letter-spacing: 0.02em; }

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
  background: #fff; border-radius: 31rpx 31rpx 0 0;
  padding: 40rpx;
  padding-bottom: calc(40rpx + env(safe-area-inset-bottom));
  display: flex; flex-direction: column;
  animation: sheetIn 0.26s $ease-standard both;
}
@keyframes sheetIn {
  from { opacity: 0; transform: translateY(80rpx); }
  to { opacity: 1; transform: translateY(0); }
}
.sheet-title { font-size: 33rpx; font-weight: 700; color: $c-ink-900; }
.sheet-sub { font-size: 25rpx; color: $c-ink-500; margin-top: 12rpx; }
.sheet-sub.center { text-align: center; }
.sheet-btns { display: flex; gap: 20rpx; margin-top: 32rpx; }
.sheet-btns .btn-ink, .sheet-btns .btn-bone { flex: 1; height: 92rpx; line-height: 92rpx; text-align: center; font-size: 30rpx; }
.sheet-btns.col { flex-direction: column; }

/* =====================================================================
   pos 设计系统（1:1 移植 09_/shop-pos-blue 设计稿）
   设计基准：390px 宽；1px = 1.92rpx，尺寸全部按此换算
   ===================================================================== */
.pos-app {
  width: 100%;
  min-height: 100vh;
  background: var(--pos-background);
  color: var(--pos-foreground);
  display: flex;
  flex-direction: column;
  font-size: 30rpx;
  line-height: 1.6;
  box-sizing: border-box;
}
.pos-app--safe {
  /* 安全区兜底：--status-bar-height 取不到时退回系统安全区，二者取较大值避免 iOS 双重叠加 */
  padding-top: max(var(--status-bar-height, 0px), env(safe-area-inset-top, 0px));
}

.pos-topbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 23rpx;
  padding: 31rpx 31rpx 23rpx; /* 顶部 16px：状态栏之下留呼吸空间 */
  flex-shrink: 0;
  box-sizing: border-box;
}
.pos-topbar__left { min-width: 0; display: flex; align-items: center; gap: 19rpx; }
.pos-topbar__titles { min-width: 0; }
.pos-page-title {
  font-size: 41rpx;
  font-weight: 600;
  line-height: 1.22;
  letter-spacing: -0.01em;
  color: var(--pos-ink-900);
  margin: 0;
}
.pos-page-sub {
  font-size: 25rpx;
  color: var(--pos-ink-500);
  margin-top: 4rpx;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.pos-body {
  flex: 1 1 auto;
  padding: 0 31rpx 31rpx;
  display: flex;
  flex-direction: column;
  gap: 31rpx; /* 区块之间 16px，遵循 4px 间距刻度 */
  box-sizing: border-box;
}

.pos-card {
  background: var(--pos-card);
  border: 1rpx solid var(--pos-border);
  border-radius: var(--pos-radius-medium); /* 卡片 12px，内小外大 */
  box-shadow: var(--pos-shadow-card); /* 微浮 Raised：多层淡阴影 */
  color: var(--pos-card-foreground);
  box-sizing: border-box;
  overflow: hidden;
}
.pos-card--flat { box-shadow: none; }
.pos-card--ink { background: var(--pos-ink-900); border-color: var(--pos-ink-900); color: #FFFFFF; }

/* 今日营业额模块（收银台/经营页共用）：样式提取自收银台墨色卡，两页像素级一致 */
.pos-rev { position: relative; padding: 19rpx 61rpx 21rpx 27rpx; }
.pos-rev__top { display: flex; align-items: flex-start; justify-content: space-between; gap: 23rpx; }
.pos-rev__label { font-size: 25rpx; letter-spacing: 0.005em; color: var(--pos-on-ink-muted); margin-bottom: 6rpx; }
.pos-rev__amount { font-size: 56rpx; line-height: 1.05; color: var(--pos-on-ink); white-space: nowrap; }
.pos-rev__goal { text-align: right; flex-shrink: 0; padding-top: 4rpx; }
.pos-rev__goal-num { font-size: 41rpx; font-weight: 700; line-height: 1.1; color: var(--pos-primary-200); }
.pos-rev__goal-unit { font-size: 25rpx; margin-left: 2rpx; }
.pos-rev__goal-label { font-size: 25rpx; color: var(--pos-on-ink-muted); letter-spacing: 0.005em; }
.pos-rev__bar { height: 10rpx; border-radius: 999rpx; background: var(--pos-on-ink-line); margin-top: 19rpx; overflow: hidden; }
.pos-rev__bar-fill { height: 100%; border-radius: 999rpx; background: var(--pos-primary-400); transition: width 0.3s ease; }
.pos-rev__foot {
  display: flex; align-items: center; justify-content: space-between; gap: 15rpx;
  margin-top: 13rpx; font-size: 25rpx; color: var(--pos-on-ink-muted);
  font-variant-numeric: tabular-nums;
}
.pos-rev__gap { color: var(--pos-primary-300); font-size: 25rpx; font-weight: 700; }
/* 制定日目标触发控件：纯右箭头，无边框/背景/文字，固定于卡片右侧垂直居中（两页共用） */
.pos-rev__arrow {
  position: absolute; top: 50%; right: 8rpx; transform: translateY(-50%);
  width: 61rpx; height: 61rpx;
  display: flex; align-items: center; justify-content: center;
  color: var(--pos-on-ink-muted);
}
/* 触控热区 44pt=84rpx：::after 透明外扩（视觉不变），61+24=85rpx 达标 */
.pos-rev__arrow::after { content: ''; position: absolute; inset: -12rpx; }

.pos-sect-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 19rpx;
  margin: 4rpx 4rpx 0;
}
.pos-sect-title { font-size: 33rpx; font-weight: 600; letter-spacing: 0.005em; color: var(--pos-ink-700); }
.pos-sect-meta { font-size: 25rpx; color: var(--pos-ink-500); font-variant-numeric: tabular-nums; }
.pos-divider { height: 1rpx; background: rgba(22, 24, 29, 0.14); }

.pos-amount {
  font-family: $font-number;
  font-variant-numeric: tabular-nums;
  font-weight: 700;
  letter-spacing: -0.02em;
}
.pos-currency { font-size: 0.62em; font-weight: 600; margin-right: 2rpx; }
.pos-amount--xl { font-size: 84rpx; line-height: 1; }
.pos-amount--lg { font-size: 58rpx; line-height: 1.05; }
.pos-amount--md { font-size: 38rpx; line-height: 1.1; }

.pos-btn {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 15rpx;
  height: 96rpx;
  padding: 0 35rpx;
  border: 1rpx solid transparent;
  border-radius: var(--pos-radius-small);
  background: var(--pos-primary);
  color: var(--pos-primary-foreground);
  font-size: 30rpx;
  font-weight: 600;
  white-space: nowrap;
  box-sizing: border-box;
  transition: background-color 0.18s ease, transform 0.12s ease;
}
.pos-btn::after { border: none; }
.pos-btn:active { transform: scale(0.985); }
.pos-btn--block { width: 100%; }
.pos-btn--lg { height: 108rpx; font-size: 33rpx; border-radius: var(--pos-radius-small); }
.pos-btn--ghost { background: var(--pos-muted); color: var(--pos-ink-900); }
.pos-btn--line { background: var(--pos-card); border-color: var(--pos-border); color: var(--pos-ink-900); }
.pos-btn--soft { background: var(--pos-primary-50); color: var(--pos-primary-700); border-color: var(--pos-primary-100); }

.pos-iconbtn {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 77rpx;
  height: 77rpx;
  border-radius: var(--pos-radius-small);
  border: 1rpx solid var(--pos-border);
  background: var(--pos-card);
  color: var(--pos-ink-700);
  flex-shrink: 0;
  box-sizing: border-box;
  position: relative;
}
/* 触控热区 44pt=84rpx：::after 透明外扩（视觉不变），77+8=85rpx 达标 */
.pos-iconbtn::after { content: ''; position: absolute; inset: -4rpx; }
.pos-iconbtn--primary { background: var(--pos-primary); border-color: var(--pos-primary); color: var(--pos-primary-foreground); }

.pos-chip {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8rpx;
  height: 58rpx;
  padding: 0 23rpx;
  border-radius: 999rpx;
  border: 1rpx solid var(--pos-border);
  background: var(--pos-card);
  color: var(--pos-ink-500);
  font-size: 25rpx;
  font-weight: 500;
  white-space: nowrap;
  box-sizing: border-box;
}
.pos-chip--on {
  background: var(--pos-primary-50);
  border-color: var(--pos-primary-200);
  color: var(--pos-primary-700);
  font-weight: 600;
}

.pos-tag {
  display: inline-flex;
  align-items: center;
  height: 38rpx;
  padding: 0 13rpx;
  border-radius: 12rpx;
  font-size: 25rpx;
  font-weight: 600;
  letter-spacing: 0.02em;
  white-space: nowrap;
}
.pos-tag--error { background: #FDECEE; color: var(--pos-state-error); }
.pos-tag--warning { background: #FFF4E5; color: var(--pos-state-warning); }
.pos-tag--success { background: #E8F7EE; color: var(--pos-state-success); }
.pos-tag--neutral { background: var(--pos-muted); color: var(--pos-ink-500); }

.pos-thumb {
  width: 84rpx;
  height: 84rpx;
  border-radius: var(--pos-radius-small);
  background: var(--pos-paper-soft);
  border: 1rpx solid var(--pos-line-soft);
  object-fit: cover;
  flex-shrink: 0;
  display: block;
  box-sizing: border-box;
}
.pos-thumb--none {
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--pos-primary-400);
  background: var(--pos-primary-50);
}

.pos-step {
  display: inline-flex;
  align-items: center;
  height: 61rpx;
  border: 1rpx solid var(--pos-border);
  border-radius: 999rpx;
  background: var(--pos-card);
  flex-shrink: 0;
}
.pos-step__btn {
  width: 61rpx;
  height: 61rpx;
  display: flex;
  align-items: center;
  justify-content: center;
  background: transparent;
  color: var(--pos-ink-700);
  position: relative;
}
/* 触控热区 44pt=84rpx：::after 透明外扩（视觉不变），61+24=85rpx 达标 */
.pos-step__btn::after { content: ''; position: absolute; inset: -12rpx; }
.pos-step__btn--plus { color: var(--pos-primary-600); }
.pos-step__value {
  min-width: 50rpx;
  text-align: center;
  font-size: 25rpx;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  color: var(--pos-ink-900);
}

.pos-field { display: flex; flex-direction: column; gap: 12rpx; }
.pos-label { font-size: 25rpx; font-weight: 500; color: var(--pos-ink-500); letter-spacing: 0.02em; }
.pos-input {
  width: 100%;
  height: 92rpx;
  padding: 0 27rpx;
  border: 1rpx solid var(--pos-input);
  border-radius: var(--pos-radius-small);
  background: var(--pos-card);
  color: var(--pos-ink-900);
  font-size: 30rpx;
  font-variant-numeric: tabular-nums;
  box-sizing: border-box;
}
.pos-input--num { font-family: $font-number; font-weight: 600; }
.pos-ph { color: var(--pos-ink-400); }

.pos-progress { height: 12rpx; border-radius: 999rpx; background: var(--pos-line-soft); overflow: hidden; }

.pos-grow { flex: 1 1 auto; min-width: 0; }
.pos-truncate { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.pos-muted { color: var(--pos-ink-500); }
.pos-num { font-family: $font-number; font-variant-numeric: tabular-nums; }

/* ===================== 底部导航（自绘，替代原生 tabBar 以还原设计稿图标） ===================== */
.pos-nav {
  position: fixed;
  left: 0;
  right: 0;
  bottom: 0;
  z-index: 60;
  border-top: 1rpx solid var(--pos-border);
  background: var(--pos-card);
  padding-bottom: env(safe-area-inset-bottom);
}
.pos-nav__grid {
  display: flex;
  height: 108rpx;
  max-width: 750rpx;
  margin: 0 auto;
}
.pos-nav__item {
  flex: 1 1 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 6rpx;
  color: var(--pos-ink-500);
  font-size: 25rpx;
  line-height: 1;
}
.pos-nav__item.is-active { color: var(--pos-primary-600); font-weight: 600; }

/* 有底部导航的页面，内容需要给导航留出高度 */
.pos-has-nav { padding-bottom: calc(108rpx + env(safe-area-inset-bottom) + 16rpx); }

/* =====================================================================
   浮层基件 .ov-*（pos-feedback / pos-picker / 页内预览共用）
   规格唯一来源：遮罩 rgba(22,24,29,.45) · 底部面板顶角 32rpx · 居中卡
   圆角 var(--pos-radius-large) · 选项行高 108rpx · 按钮 88rpx/19rpx 圆角 ·
   动效复用 maskIn / sheetIn，弹窗用 dialogIn（弹簧曲线）
   ===================================================================== */
.ov-mask {
  position: fixed; left: 0; right: 0; top: 0; bottom: 0;
  z-index: 999;
  background: rgba(22, 24, 29, 0.45);
  display: flex; flex-direction: column; justify-content: flex-end;
  animation: maskIn 0.2s ease both;
}
.ov-mask--center {
  justify-content: center; align-items: center;
  padding: 0 47rpx;
}
.ov-sheet {
  background: var(--pos-card);
  border-radius: 31rpx 31rpx 0 0;
  padding-bottom: calc(20rpx + env(safe-area-inset-bottom));
  animation: sheetIn 0.26s $ease-standard both;
}
.ov-dialog {
  width: 100%;
  max-width: 600rpx;
  background: var(--pos-card);
  border-radius: var(--pos-radius-large);
  box-shadow: $shadow-overlay; /* 弹窗 = Overlay 层（配合 .ov-mask 遮罩） */
  padding: 40rpx 32rpx 32rpx;
  animation: dialogIn 0.24s $ease-spring both;
}
@keyframes dialogIn {
  from { opacity: 0; transform: scale(0.9); }
  to { opacity: 1; transform: scale(1); }
}
.ov-title {
  font-size: 33rpx; font-weight: 700; line-height: 1.35;
  color: var(--pos-ink-900); text-align: center;
}
.ov-item {
  display: flex; align-items: center; justify-content: center;
  height: 108rpx; margin: 0 24rpx;
  font-size: 30rpx; font-weight: 500; color: var(--pos-ink-900);
  border-bottom: 1rpx solid rgba(22, 24, 29, 0.14);
}
.ov-item:last-child { border-bottom: none; }
/* 选择器变体：文案居左 + 选中态蓝底高亮 */
.ov-item--left { justify-content: space-between; padding: 0 16rpx; border-radius: 8rpx; } /* 嵌套圆角：31 - 24 ≈ 8 */
.ov-item.is-selected {
  background: var(--pos-primary-50);
  border-bottom-color: transparent;
  color: var(--pos-primary-700); font-weight: 700;
}
.ov-btn {
  flex: 1 1 0;
  height: 88rpx;
  display: flex; align-items: center; justify-content: center;
  border-radius: var(--pos-radius-small); font-size: 30rpx; font-weight: 600;
  transition: transform 0.12s ease;
}
.ov-btn:active { transform: scale(0.985); }
.ov-btn--primary { background: var(--pos-primary); color: #FFFFFF; }
.ov-btn--ghost { background: var(--pos-paper-soft); color: var(--pos-ink-900); }
.ov-cancel {
  height: 108rpx; margin: 12rpx 24rpx 0;
  display: flex; align-items: center; justify-content: center;
  border-radius: var(--pos-radius-small);
  background: var(--pos-paper-soft);
  font-size: 30rpx; font-weight: 600; color: var(--pos-ink-700);
}
</style>
