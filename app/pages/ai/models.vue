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
      <view class="pos-card md-card md-card--list">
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
      <view class="pos-card md-card md-card--form">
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

        <view v-if="form.id" class="md-remove" hover-class="card-press" :hover-stay-time="80" @click="removePreset">
          <pos-icon name="trash-2" :size="16" />
          删除该配置
        </view>
      </view>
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
      // 已是生效配置：点行直接进入编辑表单（否则行点击无响应，用户会以为点不开）
      if (p.id === this.activeId) {
        this.editPreset(p)
        return
      }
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

/* 卡片内边距对齐项目范式：列表卡同功能中心 group-card（8/24），表单卡同商品编辑页 ed-card（19/23/21 + 19 间距） */
.md-card--list { padding: 8rpx 24rpx; }
.md-card--form { padding: 19rpx 23rpx 21rpx; display: flex; flex-direction: column; gap: 19rpx; }

/* 空状态 */
.md-empty { padding: 31rpx 4rpx 23rpx; display: flex; flex-direction: column; gap: 10rpx; }
.md-empty__title { font-size: 33rpx; font-weight: 600; color: $color-ink; }
.md-empty__desc { font-size: 27rpx; color: $c-ink-500; line-height: 1.6; }

/* 预设行卡：节奏同功能中心 nav-row（24rpx 垂直留白 + 33/27 字阶 + 6rpx 行内间距） */
.md-row {
  display: flex; align-items: center; gap: 20rpx;
  padding: 24rpx 0;
  border-bottom: $line;
}
.md-row:last-child { border-bottom: none; }
.md-row__main { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 6rpx; }
.md-row__name-line { display: flex; align-items: center; gap: 16rpx; }
.md-row__name { font-size: 33rpx; font-weight: 600; color: $color-ink; }
.md-row__desc { font-size: 27rpx; color: $c-ink-500; }
.md-row__edit {
  width: 88rpx; height: 84rpx; flex: 0 0 88rpx;
  display: flex; align-items: center; justify-content: flex-end;
}

.md-add {
  display: flex; align-items: center; justify-content: center; gap: 12rpx;
}
.md-tip { display: block; margin: 0 4rpx; font-size: 25rpx; color: $c-ink-500; line-height: 1.6; }

/* 表单：校验错误随卡片 19rpx 间距自然分隔；测试连接次级按钮对齐商品编辑页 code-scan（92rpx 高 + 19rpx 圆角） */
.md-form-error { font-size: 27rpx; color: $c-error; }
.md-test-row { display: flex; align-items: center; gap: 15rpx; flex-wrap: wrap; padding-top: 4rpx; }
.md-test-btn {
  height: 92rpx; padding: 0 23rpx;
  display: flex; align-items: center;
  background: $c-primary-50;
  border: 1rpx solid $c-primary-100;
  border-radius: 19rpx;
  color: $c-primary-700;
  font-size: 30rpx; font-weight: 600;
}
.md-test-btn.is-disabled { opacity: 0.6; }
.md-test-result { font-size: 27rpx; }
.md-test-result.is-ok { color: $c-success; }
.md-test-result.is-bad { color: $c-error; }

/* 删除入口：编辑态卡片底部的描边危险按钮，与测试连接按钮同族（92rpx 高 + 19rpx 圆角） */
.md-remove {
  height: 92rpx;
  display: flex; align-items: center; justify-content: center; gap: 10rpx;
  border: 1rpx solid $c-error;
  border-radius: 19rpx;
  color: $c-error;
  font-size: 30rpx; font-weight: 600;
}

/* 吸底保存：对齐商品编辑页悬浮操作条（左右留边的卡片式圆角浮层，非通栏贴边） */
.md-foot {
  position: fixed; left: 27rpx; right: 27rpx;
  bottom: calc(19rpx + env(safe-area-inset-bottom));
  z-index: 55;
  padding: 15rpx 19rpx;
  background: var(--pos-card);
  border: 1rpx solid var(--pos-border);
  border-radius: var(--pos-radius-large);
  box-shadow: var(--pos-shadow-float);
  box-sizing: border-box;
}
.md-foot__save {
  width: 100%; height: 88rpx;
}
</style>
