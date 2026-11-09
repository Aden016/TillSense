<template>
  <view class="page">
    <view class="masthead">
      <text class="masthead-title">扫 码</text>
      <text class="masthead-sub">对准商品条形码即可</text>
    </view>

    <view class="scan-body">
      <view class="card actions">
        <view v-if="!scanning" class="rescan-btn" @click="rescan">重新扫码</view>
        <view class="manual-link" @click="openManual">扫码失败？手动输入条码</view>
        <text v-if="scanning" class="scanning-tip">正在准备扫码…</text>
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
    this._mode = query && query.auto === 'landscape' ? 'landscape' : 'portrait'
    const plusScreen = typeof plus !== 'undefined' && plus ? plus.screen : null
    this.canLockOrientation = !!(plusScreen && typeof plusScreen.lockOrientation === 'function')
    this.restorePortrait()
    // 进页即扫：收银页默认竖屏，功能中心入口可带 ?auto=landscape
    this.$nextTick(() => this.startScan(this._mode))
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
      const landscape = mode === 'landscape' && this.canLockOrientation
      if (mode === 'landscape' && !this.canLockOrientation) {
        // 设备不支持横屏时自动降级为竖屏，不让扫码功能不可用
        showToast({ title: '当前设备不支持横屏，已用竖屏扫码', icon: 'none' })
      }
      this.scanning = true
      if (this.canLockOrientation) {
        plus.screen.lockOrientation(landscape ? 'landscape-primary' : 'portrait-primary')
      }
      // 给系统完成方向切换后再打开原生扫码界面
      setTimeout(() => this.openScanner(landscape), landscape ? 250 : 0)
    },
    rescan() {
      this.startScan(this._mode || 'portrait')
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
.actions { padding: 40rpx 32rpx; display: flex; flex-direction: column; align-items: center; gap: 20rpx; }
.rescan-btn {
  width: 100%;
  height: 92rpx;
  line-height: 92rpx;
  text-align: center;
  border-radius: $radius;
  background: $color-coal;
  color: #fff;
  font-size: 30rpx;
  font-weight: 600;
}
.rescan-btn:active { opacity: 0.88; }
.manual-link {
  padding: 12rpx;
  text-align: center;
  font-size: 27rpx;
  font-weight: 600;
  color: rgba(45, 45, 45, 0.62);
}
.scanning-tip {
  display: block;
  text-align: center;
  font-size: 24rpx;
  color: $color-coal;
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
