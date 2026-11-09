<template>
  <view class="page">
    <view class="masthead">
      <text class="masthead-title">扫 码</text>
      <text class="masthead-sub">选择扫码方向，点击后直接进入扫码</text>
    </view>

    <view class="scan-body">
      <view class="card actions">
        <view class="scan-option portrait" @click="startScan('portrait')">
          <text class="option-title">竖屏扫码</text>
          <text class="option-sub">点击后立即进入竖屏扫码</text>
        </view>
        <view class="scan-option landscape" @click="startScan('landscape')">
          <text class="option-title">横屏扫码</text>
          <text class="option-sub">点击后立即进入横屏扫码</text>
        </view>
        <view class="manual-link" @click="openManual">扫码失败？手动输入条码</view>
        <text v-if="scanning" class="scanning-tip">正在准备扫码…</text>
        <text class="mode-note">
          横屏仅在本次扫码过程中生效；取消或完成后自动恢复竖屏。
        </text>
      </view>
    </view>

    <view v-if="showManual" class="mask" @click="showManual = false">
      <view class="sheet" @click.stop>
        <text class="sheet-title">手动输入条码</text>
        <input class="sheet-input" focus v-model="manualCode" placeholder="条形码" />
        <view class="sheet-btns">
          <view class="btn-bone" @click="showManual = false">取消</view>
          <view class="btn-ink" @click="confirmManual">确认</view>
        </view>
      </view>
    </view>

    <pos-feedback />
  </view>
</template>

<script>
import { showToast } from '@/utils/feedback.js'

export default {
  data() {
    return {
      canLockOrientation: false,
      scanning: false,
      showManual: false,
      manualCode: ''
    }
  },
  onLoad(query) {
    this._unloaded = false
    const plusScreen = typeof plus !== 'undefined' && plus ? plus.screen : null
    this.canLockOrientation = !!(plusScreen && typeof plusScreen.lockOrientation === 'function')
    this.restorePortrait()
    // 带直扫参数时跳过选择页：收银页默认竖屏直扫，功能中心横屏直扫
    const auto = query && query.auto
    if (auto === 'portrait' || auto === 'landscape') {
      this.$nextTick(() => this.startScan(auto))
    }
  },
  onUnload() {
    this._unloaded = true
    this.restorePortrait()
  },
  methods: {
    restorePortrait() {
      if (!this.canLockOrientation) return
      try {
        plus.screen.lockOrientation('portrait-primary')
      } catch (e) {
        console.error('恢复竖屏失败', e)
      }
    },
    startScan(mode) {
      if (this.scanning) return
      const landscape = mode === 'landscape'
      if (landscape && !this.canLockOrientation) {
        showToast({ title: '当前设备不支持横屏扫码', icon: 'none' })
        return
      }
      this.scanning = true
      if (this.canLockOrientation) {
        plus.screen.lockOrientation(landscape ? 'landscape-primary' : 'portrait-primary')
      }
      // 给系统完成方向切换后再打开原生扫码界面
      setTimeout(() => this.openScanner(landscape), landscape ? 250 : 0)
    },
    openScanner(landscape) {
      if (this._unloaded) return
      uni.scanCode({
        onlyFromCamera: true,
        scanType: ['barCode', 'qrCode'],
        success: res => this.finishScan(res.result),
        fail: e => {
          const msg = String((e && e.errMsg) || '')
          if (!msg.includes('cancel')) {
            showToast({ title: '扫码失败，请重试', icon: 'none' })
          }
        },
        complete: () => {
          this.scanning = false
          // 取消/失败返回扫码页时立即恢复竖屏；成功返回会由页面卸载再次兜底
          if (landscape) this.restorePortrait()
        }
      })
    },
    openManual() {
      this.manualCode = ''
      this.showManual = true
    },
    confirmManual() {
      const code = String(this.manualCode || '').trim()
      if (!code) {
        showToast({ title: '请输入条码', icon: 'none' })
        return
      }
      this.showManual = false
      this.finishScan(code)
    },
    finishScan(code) {
      const value = String(code || '').trim()
      if (!value) {
        showToast({ title: '未识别到条码', icon: 'none' })
        return
      }
      const channel = this.getOpenerEventChannel && this.getOpenerEventChannel()
      if (channel && typeof channel.emit === 'function') {
        channel.emit('scanResult', value)
      }
      uni.navigateBack()
    }
  }
}
</script>

<style lang="scss" scoped>
.scan-body { margin-top: 28rpx; }
.actions { padding: 28rpx 24rpx; }
.scan-option {
  min-height: 180rpx;
  border-radius: 24rpx;
  padding: 32rpx 28rpx;
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 10rpx;
  transition: transform 120ms ease;
}
.scan-option:active { transform: scale(0.98); }
.scan-option + .scan-option { margin-top: 22rpx; }
.scan-option.portrait { background: $color-coal; color: #fff; }
.scan-option.landscape { background: $color-bone; color: $color-coal; }
.option-title { font-size: 40rpx; font-weight: 700; }
.option-sub { font-size: 25rpx; opacity: 0.66; }
.manual-link {
  margin-top: 28rpx;
  padding: 22rpx;
  text-align: center;
  font-size: 27rpx;
  font-weight: 600;
  color: rgba(45, 45, 45, 0.62);
}
.scanning-tip {
  display: block;
  margin-top: 12rpx;
  text-align: center;
  font-size: 24rpx;
  color: $color-coal;
}
.mode-note {
  display: block;
  margin-top: 24rpx;
  text-align: center;
  font-size: 23rpx;
  line-height: 1.6;
  color: rgba(45, 45, 45, 0.45);
}
.mask {
  position: fixed;
  left: 0;
  right: 0;
  top: 0;
  bottom: 0;
  background: rgba(13, 13, 13, 0.45);
  z-index: 100;
  display: flex;
  flex-direction: column;
  justify-content: flex-end;
}
.sheet {
  background: #fff;
  border-radius: 32rpx 32rpx 0 0;
  padding: 40rpx;
  padding-bottom: calc(40rpx + env(safe-area-inset-bottom));
  display: flex;
  flex-direction: column;
}
.sheet-title { font-size: 34rpx; font-weight: 700; color: $color-ink; }
.sheet-input {
  margin-top: 24rpx;
  height: 96rpx;
  background: $color-bone;
  border-radius: $radius;
  padding: 0 24rpx;
  font-size: 38rpx;
  color: $color-ink;
  text-align: center;
}
.sheet-btns { display: flex; gap: 20rpx; margin-top: 32rpx; }
.sheet-btns .btn-ink,
.sheet-btns .btn-bone {
  flex: 1;
  height: 92rpx;
  line-height: 92rpx;
  text-align: center;
  font-size: 30rpx;
}

</style>
