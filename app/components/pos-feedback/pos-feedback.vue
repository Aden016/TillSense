<template>
  <view class="pf-root">
    <!-- 确认弹窗：居中卡片，支持 editable 输入变体 -->
    <view v-if="dialog" class="pf-mask pf-mask--center" @touchmove.stop.prevent>
      <view class="pf-dialog" @click.stop>
        <view class="pf-dialog__title">{{ dialog.title }}</view>
        <scroll-view v-if="dialog.content" scroll-y class="pf-dialog__body">
          <text class="pf-dialog__content">{{ dialog.content }}</text>
        </scroll-view>
        <input
          v-if="dialog.editable"
          v-model="inputValue"
          class="pf-dialog__input"
          :focus="autoFocus"
          :placeholder="dialog.placeholderText"
          placeholder-class="pf-dialog__ph"
          :cursor-spacing="120"
          @confirm="confirmDialog"
        />
        <view class="pf-dialog__btns">
          <view v-if="dialog.showCancel" class="pf-btn pf-btn--ghost" hover-class="card-press" :hover-stay-time="80" @click="cancelDialog">{{ dialog.cancelText }}</view>
          <view class="pf-btn pf-btn--primary" hover-class="card-press" :hover-stay-time="80" @click="confirmDialog">{{ dialog.confirmText }}</view>
        </view>
      </view>
    </view>

    <!-- 底部操作菜单：iOS 风格上滑面板 -->
    <view v-if="sheet" class="pf-mask" @touchmove.stop.prevent @click="cancelSheet">
      <view class="pf-sheet" @click.stop>
        <scroll-view scroll-y class="pf-sheet__list">
          <view
            v-for="(item, i) in sheet.itemList" :key="i"
            class="pf-sheet__item" hover-class="row-hover" :hover-stay-time="80"
            @click="pickSheet(i)"
          >{{ item }}</view>
        </scroll-view>
        <view class="pf-sheet__cancel" hover-class="row-hover" :hover-stay-time="80" @click="cancelSheet">取消</view>
      </view>
    </view>

    <!-- 轻提示：深色胶囊，success 带对勾 -->
    <view v-if="toast" class="pf-toast-wrap" @touchmove.stop.prevent>
      <view class="pf-toast">
        <view v-if="toast.icon === 'success'" class="pf-toast__icon">
          <pos-icon name="check" :size="13" color="#FFFFFF" />
        </view>
        <text class="pf-toast__text">{{ toast.title }}</text>
      </view>
    </view>

    <!-- 加载中：深色圆角块 + 旋转圆环 -->
    <view v-if="loading" class="pf-mask pf-mask--center" :class="{ 'pf-mask--clear': !loading.mask }" @touchmove.stop.prevent>
      <view class="pf-loading">
        <view class="pf-loading__ring"></view>
        <text v-if="loading.title" class="pf-loading__text">{{ loading.title }}</text>
      </view>
    </view>
  </view>
</template>

<script>
import {
  feedbackState, subscribeFeedback, isMine,
  closeDialog, closeSheet
} from '@/utils/feedback.js'

export default {
  name: 'pos-feedback',
  data() {
    return {
      /** 本页路由：只渲染由本页发起的浮层，避免 tab 常驻页之间串显 */
      route: '',
      dialog: null,
      toast: null,
      sheet: null,
      loading: null,
      inputValue: '',
      autoFocus: false
    }
  },
  mounted() {
    try {
      const pages = typeof getCurrentPages === 'function' ? getCurrentPages() : []
      const top = pages[pages.length - 1]
      this.route = top ? top.route : ''
    } catch (e) {
      this.route = ''
    }
    this._unsub = subscribeFeedback(state => this.sync(state))
    this.sync(feedbackState)
  },
  beforeDestroy() {
    if (this._unsub) this._unsub()
  },
  beforeUnmount() {
    if (this._unsub) this._unsub()
  },
  methods: {
    sync(state) {
      this.dialog = isMine(state.dialog) ? state.dialog : null
      this.toast = isMine(state.toast) ? state.toast : null
      this.sheet = isMine(state.sheet) ? state.sheet : null
      this.loading = isMine(state.loading) ? state.loading : null
      if (this.dialog && this.dialog.editable) {
        // editable 弹窗每次打开重置输入框并自动聚焦（对齐 uni.showModal 行为）
        if (this._lastDialogId !== this.dialog.id) {
          this._lastDialogId = this.dialog.id
          this.inputValue = ''
          this.autoFocus = false
          this.$nextTick(() => { this.autoFocus = true })
        }
      } else {
        this._lastDialogId = null
        this.autoFocus = false
      }
    },
    confirmDialog() {
      closeDialog(true, this.inputValue)
    },
    cancelDialog() {
      closeDialog(false, this.inputValue)
    },
    pickSheet(i) {
      closeSheet(i)
    },
    cancelSheet() {
      closeSheet(null)
    }
  }
}
</script>

<style lang="scss" scoped>
.pf-root { position: relative; z-index: 999; }

/* ============ 遮罩 ============ */
.pf-mask {
  position: fixed; left: 0; right: 0; top: 0; bottom: 0;
  background: rgba(22, 24, 29, 0.45);
  display: flex; flex-direction: column; justify-content: flex-end;
  animation: pfMaskIn 0.2s ease both;
}
.pf-mask--center { justify-content: center; align-items: center; padding: 0 47rpx; }
.pf-mask--clear { background: transparent; pointer-events: none; }
@keyframes pfMaskIn {
  from { opacity: 0; }
  to { opacity: 1; }
}

/* ============ 确认弹窗 ============ */
.pf-dialog {
  width: 100%;
  max-width: 600rpx;
  background: var(--pos-card, #fff);
  border-radius: var(--pos-radius-large, 31rpx);
  box-shadow: $shadow-float;
  padding: 40rpx 32rpx 32rpx;
  display: flex; flex-direction: column;
  animation: pfPopIn 0.24s $ease-spring both;
}
@keyframes pfPopIn {
  from { opacity: 0; transform: scale(0.9); }
  to { opacity: 1; transform: scale(1); }
}
.pf-dialog__title {
  font-size: 34rpx; font-weight: 700; color: var(--pos-ink-900, $c-ink-900);
  text-align: center; line-height: 1.35;
}
.pf-dialog__body { max-height: 320rpx; margin-top: 16rpx; }
.pf-dialog__content {
  font-size: 27rpx; color: var(--pos-ink-500, $c-ink-500);
  text-align: center; line-height: 1.5; word-break: break-all;
}
.pf-dialog__input {
  margin-top: 28rpx;
  height: 92rpx; padding: 0 27rpx;
  border: 1rpx solid var(--pos-input, $c-line);
  border-radius: 19rpx;
  background: var(--pos-paper-soft, $c-paper-soft);
  font-size: 30rpx; font-weight: 600;
  color: var(--pos-ink-900, $c-ink-900);
  font-variant-numeric: tabular-nums;
  box-sizing: border-box;
}
.pf-dialog__ph { color: var(--pos-ink-300, $c-ink-300); }
.pf-dialog__btns { display: flex; gap: 20rpx; margin-top: 36rpx; }
.pf-btn {
  flex: 1 1 0; height: 88rpx;
  display: flex; align-items: center; justify-content: center;
  border-radius: 19rpx; font-size: 30rpx; font-weight: 600;
  transition: transform 0.12s ease;
}
.pf-btn--primary { background: var(--pos-primary, $c-primary-500); color: #fff; }
.pf-btn--ghost { background: var(--pos-paper-soft, $c-paper-soft); color: var(--pos-ink-900, $c-ink-900); }

/* ============ 底部操作菜单 ============ */
.pf-sheet {
  background: var(--pos-card, #fff);
  border-radius: 32rpx 32rpx 0 0;
  padding-bottom: calc(16rpx + env(safe-area-inset-bottom));
  animation: pfSheetIn 0.26s $ease-standard both;
}
@keyframes pfSheetIn {
  from { opacity: 0; transform: translateY(120rpx); }
  to { opacity: 1; transform: translateY(0); }
}
.pf-sheet__list { max-height: 640rpx; }
.pf-sheet__item {
  height: 108rpx; margin: 0 24rpx;
  display: flex; align-items: center; justify-content: center;
  font-size: 30rpx; font-weight: 500; color: var(--pos-ink-900, $c-ink-900);
  border-bottom: 1rpx solid var(--pos-line-soft, $c-line-soft);
}
.pf-sheet__list .pf-sheet__item:last-child { border-bottom: none; }
.pf-sheet__cancel {
  margin: 12rpx 24rpx 0;
  height: 108rpx;
  display: flex; align-items: center; justify-content: center;
  border-radius: 19rpx;
  background: var(--pos-paper-soft, $c-paper-soft);
  font-size: 30rpx; font-weight: 600; color: var(--pos-ink-700, $c-ink-700);
}

/* ============ 轻提示 ============ */
.pf-toast-wrap {
  position: fixed; left: 0; right: 0; top: 0; bottom: 0;
  display: flex; align-items: center; justify-content: center;
  pointer-events: none;
}
.pf-toast {
  max-width: 70%;
  display: flex; align-items: center; gap: 12rpx;
  padding: 20rpx 32rpx;
  background: rgba(22, 24, 29, 0.88);
  border-radius: var(--pos-radius-full, 999rpx);
  animation: pfToastIn 0.22s $ease-spring both;
}
@keyframes pfToastIn {
  from { opacity: 0; transform: scale(0.92); }
  to { opacity: 1; transform: scale(1); }
}
.pf-toast__icon {
  width: 36rpx; height: 36rpx; flex-shrink: 0;
  border-radius: 999rpx;
  background: var(--pos-state-success, $c-success);
  display: flex; align-items: center; justify-content: center;
}
.pf-toast__text {
  font-size: 27rpx; color: #fff; line-height: 1.4;
  word-break: break-all;
}

/* ============ 加载中 ============ */
.pf-loading {
  display: flex; flex-direction: column; align-items: center;
  gap: 20rpx;
  min-width: 180rpx;
  padding: 36rpx 40rpx;
  background: rgba(22, 24, 29, 0.88);
  border-radius: 24rpx;
  animation: pfPopIn 0.2s ease both;
}
.pf-loading__ring {
  width: 52rpx; height: 52rpx;
  border: 5rpx solid rgba(255, 255, 255, 0.25);
  border-top-color: #fff;
  border-radius: 50%;
  animation: pfSpin 0.8s linear infinite;
}
@keyframes pfSpin {
  to { transform: rotate(360deg); }
}
.pf-loading__text { font-size: 25rpx; color: #fff; }
</style>
