<template>
  <view class="pos-app pos-app--safe">
    <view class="pos-topbar">
      <view class="pos-topbar__left">
        <view class="pos-iconbtn" hover-class="card-press" :hover-stay-time="80" @click="goBack">
          <pos-icon name="chevron-left" :size="20" />
        </view>
        <view class="pos-topbar__titles">
          <view class="pos-page-title">模型管理</view>
        </view>
      </view>
    </view>

    <!-- 列表视图 -->
    <view v-if="view === 'list'" class="pos-body md-body">
      <view class="pos-card md-card">
        <view v-if="!presets.length" class="md-empty">
          <text class="md-empty__title">还没有模型配置</text>
          <text class="md-empty__desc">添加服务商的接口地址、模型名与 API Key，AI 功能即可使用；Key 只保存在本机，不会打进安装包。</text>
        </view>
        <view
          v-for="p in presets" :key="p.id"
          class="md-row"
          hover-class="card-press"
          :hover-stay-time="80"
          @click="activate(p)"
        >
          <view class="md-row__main">
            <view class="md-row__name-line">
              <text class="md-row__name">{{ p.name }}</text>
              <view v-if="p.id === activeId" class="pos-chip pos-chip--on">使用中</view>
            </view>
            <text class="md-row__desc">{{ p.model }} · {{ maskApiKey(p.apiKey) }}</text>
          </view>
          <view class="md-row__edit" hover-class="card-press" :hover-stay-time="80" @click.stop="editPreset(p)">
            <pos-icon name="chevron-right" :size="16" color="#6B7280" />
          </view>
        </view>
      </view>

      <view class="pos-btn pos-btn--lg pos-btn--soft md-add" hover-class="card-press" @click="addPreset">
        <pos-icon name="plus" :size="18" color="#1E40AF" />
        新增配置
      </view>

      <text class="md-tip">API Key 仅保存在本机应用存储中，不会随数据导出或备份带出。</text>
    </view>

    <!-- 表单视图 -->
    <view v-else class="pos-body md-body md-body--form">
      <view class="pos-card md-card">
        <view class="pos-field">
          <text class="pos-label">配置名称</text>
          <input class="pos-input" v-model="form.name" placeholder="如：DeepSeek 官方" placeholder-class="pos-ph" />
        </view>
        <view class="pos-field">
          <text class="pos-label">接口地址</text>
          <input class="pos-input" v-model="form.baseUrl" placeholder="https://api.deepseek.com" placeholder-class="pos-ph" />
        </view>
        <view class="pos-field">
          <text class="pos-label">模型名称</text>
          <input class="pos-input" v-model="form.model" placeholder="如 deepseek-chat" placeholder-class="pos-ph" />
        </view>
        <view class="pos-field">
          <text class="pos-label">API Key</text>
          <input class="pos-input" v-model="form.apiKey" password placeholder="仅保存在本机" placeholder-class="pos-ph" />
        </view>
        <text v-if="formError" class="md-form-error">{{ formError }}</text>

        <view class="md-test-row">
          <view class="md-test-btn" :class="{ 'is-disabled': testing }" hover-class="card-press" :hover-stay-time="80" @click="runTest">
            {{ testing ? '测试中…' : '测试连接' }}
          </view>
          <text v-if="testResult" class="md-test-result" :class="testResult.ok ? 'is-ok' : 'is-bad'">{{ testResult.text }}</text>
        </view>
      </view>

      <view v-if="form.id" class="md-remove" @click="removePreset">删除该配置</view>
    </view>

    <!-- 吸底操作（仅表单视图） -->
    <view v-if="view === 'form'" class="md-foot">
      <view class="pos-btn pos-btn--lg md-foot__save" @click="submitPreset">
        <pos-icon name="check" :size="18" color="#FFFFFF" />
        保存并启用
      </view>
    </view>

    <pos-feedback />
  </view>
</template>

<script>
import { showModal, showToast } from '@/utils/feedback.js'
import {
  listPresets, savePreset, deletePreset,
  getActiveId, setActiveId,
  validatePresetInput, maskApiKey, testConnection, defaultPresetForm
} from '@/utils/ai-settings.js'

/** 功能中心 → 模型管理：多套 AI 服务预设的导入、切换、编辑、删除与连通性测试 */
export default {
  data() {
    return {
      view: 'list',
      presets: [],
      activeId: '',
      form: defaultPresetForm(),
      formError: '',
      testing: false,
      testResult: null
    }
  },
  onShow() {
    this.load()
  },
  methods: {
    maskApiKey,
    goBack() {
      if (this.view === 'form') {
        this.backToList()
        return
      }
      uni.navigateBack()
    },
    load() {
      this.presets = listPresets()
      this.activeId = getActiveId()
    },
    activate(p) {
      if (p.id === this.activeId) return
      setActiveId(p.id)
      this.load()
      showToast({ title: `已切换为「${p.name}」`, icon: 'success' })
    },
    addPreset() {
      this.form = defaultPresetForm()
      this.formError = ''
      this.testResult = null
      this.view = 'form'
    },
    editPreset(p) {
      this.form = { id: p.id, name: p.name, baseUrl: p.baseUrl, model: p.model, apiKey: p.apiKey }
      this.formError = ''
      this.testResult = null
      this.view = 'form'
    },
    backToList() {
      this.view = 'list'
      this.load()
    },
    submitPreset() {
      this.formError = validatePresetInput(this.form)
      if (this.formError) return
      try {
        const preset = savePreset(this.form)
        this.backToList()
        showToast({ title: `已保存并启用「${preset.name}」`, icon: 'success' })
      } catch (e) {
        this.formError = e && e.message ? e.message : '保存失败，请重试'
      }
    },
    async runTest() {
      if (this.testing) return
      const err = validatePresetInput(this.form)
      if (err) {
        this.formError = err
        this.testResult = null
        return
      }
      this.testing = true
      this.testResult = null
      try {
        await testConnection(this.form)
        this.testResult = { ok: true, text: '连接成功，模型可用' }
      } catch (e) {
        this.testResult = { ok: false, text: e && e.message ? e.message : '连接失败' }
      } finally {
        this.testing = false
      }
    },
    removePreset() {
      showModal({
        title: '删除配置',
        content: `确定删除「${this.form.name}」？删除后 AI 将无法使用该配置。`,
        success: ({ confirm }) => {
          if (!confirm) return
          deletePreset(this.form.id)
          this.backToList()
          showToast({ title: '已删除', icon: 'success' })
        }
      })
    }
  }
}
</script>

<style lang="scss" scoped>
.md-body { padding-bottom: 48rpx; }
/* 表单视图有吸底保存条，底部预留比对齐商品编辑页 */
.md-body--form { padding-bottom: calc(180rpx + env(safe-area-inset-bottom)); }
.md-card { margin-top: 24rpx; }

/* 空状态 */
.md-empty { padding: 40rpx 8rpx 24rpx; display: flex; flex-direction: column; gap: 12rpx; }
.md-empty__title { font-size: 33rpx; font-weight: 600; color: $color-ink; }
.md-empty__desc { font-size: 27rpx; color: $c-ink-500; line-height: 1.5; }

/* 预设行卡：主信息 + 编辑入口，整行可点击切换生效 */
.md-row {
  display: flex; align-items: center; gap: 20rpx;
  min-height: 84rpx;
  padding: 24rpx 0;
  border-bottom: $line;
}
.md-row:last-child { border-bottom: none; }
.md-row__main { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 8rpx; }
.md-row__name-line { display: flex; align-items: center; gap: 16rpx; }
.md-row__name { font-size: 33rpx; font-weight: 600; color: $color-ink; }
.md-row__desc { font-size: 27rpx; color: $c-ink-500; }
.md-row__edit {
  width: 64rpx; height: 84rpx; flex: 0 0 64rpx;
  display: flex; align-items: center; justify-content: flex-end;
}

.md-add {
  margin-top: 32rpx;
  display: flex; align-items: center; justify-content: center; gap: 12rpx;
}
.md-tip { display: block; margin: 24rpx 4rpx 0; font-size: 25rpx; color: $c-ink-500; line-height: 1.5; }

/* 表单：校验错误紧贴输入区，测试连接次级按钮 + 行内结果 */
.md-form-error { display: block; margin-top: 8rpx; font-size: 27rpx; color: $c-error; }
.md-test-row { display: flex; align-items: center; gap: 20rpx; margin-top: 28rpx; flex-wrap: wrap; }
.md-test-btn {
  min-height: 84rpx;
  padding: 0 28rpx;
  display: flex; align-items: center;
  background: $c-primary-50;
  border: 1rpx solid $c-primary-200;
  border-radius: $r-sm;
  color: $c-primary-700;
  font-size: 31rpx;
}
.md-test-btn.is-disabled { opacity: 0.6; }
.md-test-result { font-size: 27rpx; }
.md-test-result.is-ok { color: $c-success; }
.md-test-result.is-bad { color: $c-error; }

.md-remove { margin-top: 32rpx; padding: 28rpx 0; text-align: center; font-size: 31rpx; color: $c-error; }

/* 吸底保存 */
.md-foot {
  position: fixed; left: 0; right: 0; bottom: 0;
  padding: 20rpx 32rpx;
  padding-bottom: calc(20rpx + env(safe-area-inset-bottom));
  background: $c-paper;
  box-shadow: $shadow-float;
}
.md-foot__save {
  width: 100%;
  display: flex; align-items: center; justify-content: center; gap: 12rpx;
  background: $c-primary-600;
  color: #FFFFFF;
}
</style>
