<template>
  <view class="pos-app pos-app--safe ai-page">
    <view class="pos-topbar">
      <view class="pos-topbar__left">
        <view class="ai-mark">
          <pos-icon name="sparkles" :size="20" color="#FFFFFF" />
        </view>
        <view class="pos-topbar__titles">
          <view class="pos-page-title">AI 经营助手</view>
          <view class="pos-page-sub">读取本地经营数据，给出重点分析与行动建议</view>
        </view>
      </view>
    </view>

    <view class="ai-body">
      <view class="ai-chat">
        <view v-if="!configured" class="ai-guide">
          <view class="ai-guide__head">
            <pos-icon name="sparkles" :size="16" color="#1D4ED8" />
            <text class="ai-guide__title">尚未导入模型配置</text>
          </view>
          <text class="ai-guide__desc">请在「功能 → 模型管理」中添加接口地址、模型名与 API Key，配置仅保存在本机。</text>
          <view class="ai-guide__btn" hover-class="card-press" @click="goModels">去导入模型配置</view>
        </view>
        <view
          v-for="m in messages"
          :key="m.id"
          class="ai-msg"
          :class="m.role === 'user' ? 'ai-msg--user' : 'ai-msg--assistant'"
        >
          <view v-if="m.role === 'assistant'" class="ai-avatar">
            <pos-icon name="sparkles" :size="15" color="#1D4ED8" />
          </view>
          <view class="ai-msg__col">
            <view class="ai-bubble" :class="{ 'ai-bubble--loading': m.typing }">
            <rich-text v-if="m.role === 'assistant'" class="ai-text" :nodes="analysisNodes(m.text)"></rich-text>
            <text v-else class="ai-text">{{ m.text }}</text>
            <view
              v-for="c in m.cards || []"
              :key="c.productId"
              class="ai-restock"
              :class="{ 'ai-restock--done': c.completed }"
              :hover-class="c.completed ? 'none' : 'card-press'"
              @click="goRestock(c, m.id)"
            >
              <view class="ai-restock__head">
                <view class="ai-restock__badge" :class="{ 'is-done': c.completed }">
                  <pos-icon :name="c.completed ? 'check-circle' : 'package'" :size="15" :color="c.completed ? '#16A34A' : '#1D4ED8'" />
                  <text>{{ c.completed ? '补货已完成' : '补货建议' }}</text>
                </view>
                <pos-icon v-if="!c.completed" name="chevron-right" :size="17" color="#6B7280" />
              </view>
              <view class="ai-restock__name">{{ c.productName }}</view>
              <view class="ai-restock__metrics">
                <view class="ai-metric">
                  <text class="ai-metric__label">当前库存</text>
                  <text class="ai-metric__value">{{ c.currentStock }} {{ c.unit }}</text>
                </view>
                <view class="ai-metric">
                  <text class="ai-metric__label">{{ c.completed ? '本次补货' : '建议补货' }}</text>
                  <text class="ai-metric__value ai-metric__value--main">{{ c.completed ? c.completedQty : c.suggestedQty }} {{ c.unit }}</text>
                </view>
                <view class="ai-metric">
                  <text class="ai-metric__label">补后库存</text>
                  <text class="ai-metric__value">{{ c.afterStock }} {{ c.unit }}</text>
                </view>
              </view>
              <view class="ai-restock__reason">{{ c.reason }}</view>
              <view v-if="c.completed" class="ai-restock__success">
                已补货 {{ c.completedQty }} {{ c.unit }}，当前库存已更新为 {{ c.currentStock }} {{ c.unit }}
              </view>
              <view v-else class="ai-restock__foot">
                <text>进入补货确认</text>
                <pos-icon name="arrow-right" :size="16" color="#1D4ED8" />
              </view>
            </view>
          </view>
            <view v-if="!m.typing" class="ai-copy" hover-class="none" @click="copyMessage(m)">
              <pos-icon :name="m.id === copiedId ? 'check' : 'copy'" :size="14" color="#94A3B8" />
            </view>
          </view>
        </view>
        <view id="ai-scroll-end" class="ai-scroll-end"></view>
      </view>
    </view>

    <view class="ai-compose">
      <scroll-view scroll-x class="ai-compose__suggest" :show-scrollbar="false">
        <view class="ai-compose__suggest-row">
          <view
            v-for="q in suggestions"
            :key="q"
            class="pos-chip ai-compose__chip"
            @click="ask(q)"
          >{{ q }}</view>
        </view>
      </scroll-view>
      <view class="ai-compose__row">
        <input
          v-model="input"
          class="ai-compose__input"
          :disabled="loading"
          confirm-type="send"
          placeholder="例如：分析最近7天经营情况"
          placeholder-class="pos-ph"
          @confirm="ask()"
        />
        <view class="ai-compose__send" :class="{ 'is-disabled': loading || !input.trim() }" hover-class="card-press" @click="ask()">
          <pos-icon name="arrow-up" :size="18" color="#FFFFFF" />
        </view>
      </view>
    </view>

    <pos-nav active="ai" />
    <pos-feedback />
  </view>
</template>

<script>
import {
  AI_RESTOCK_RESULT_KEY,
  analyzeBusinessQuestion,
  applyRestockCompletion,
  isAiConfigured,
  loadBusinessContext
} from '@/utils/ai.js'

let nextMessageId = 1

function message(role, text, extra = {}) {
  return { id: nextMessageId++, role, text, cards: [], ...extra }
}

/* ===== AI 回答的轻量 Markdown 渲染 =====
   模型可能输出 **加粗**、- 分点、1. 编号等符号；纯文本展示会漏出星号井号。
   这里转成 rich-text 节点：加粗走真实 Bold 字重，分点悬挂缩进，编号保留原样。
   rich-text 内部节点不吃页面 scoped 样式，只能用内联 style（px 单位）。 */
const RICH_PARA = 'margin:0 0 7px;font-size:14px;line-height:1.75;color:inherit;'
const RICH_BULLET = 'margin:0 0 6px;padding-left:20px;text-indent:-20px;font-size:14px;line-height:1.75;color:inherit;'
const RICH_BOLD = 'font-weight:700;'

/** 行内解析：**加粗** 转为加粗 span，其余保持纯文本节点。 */
function inlineRichNodes(text) {
  const segs = String(text).split(/\*\*([^*]+)\*\*/g)
  const nodes = []
  segs.forEach((seg, i) => {
    if (!seg) return
    nodes.push(i % 2
      ? { name: 'span', attrs: { style: RICH_BOLD }, children: [{ type: 'text', text: seg }] }
      : { type: 'text', text: seg })
  })
  return nodes
}

function richPara(style, children) {
  return { name: 'div', attrs: { style }, children }
}

/** 逐行分类：标题/分点/编号/普通段落，空行跳过（间距由 margin 提供）。 */
function analysisRichNodes(text) {
  const lines = String(text || '').split('\n').map(l => l.trim())
  const nodes = []
  for (const line of lines) {
    if (!line) continue
    const heading = line.match(/^#{1,4}\s+(.*)$/)
    const bullet = line.match(/^[-*•]\s+(.*)$/)
    const numbered = line.match(/^(\d+(?:[.、)）]))\s*(.*)$/)
    if (heading) {
      nodes.push(richPara(RICH_PARA, [{ name: 'span', attrs: { style: RICH_BOLD }, children: [{ type: 'text', text: heading[1] }] }]))
    } else if (bullet) {
      nodes.push(richPara(RICH_BULLET, [{ type: 'text', text: '• ' }, ...inlineRichNodes(bullet[1])]))
    } else if (numbered) {
      nodes.push(richPara(RICH_BULLET, [{ type: 'text', text: `${numbered[1]} ` }, ...inlineRichNodes(numbered[2])]))
    } else {
      nodes.push(richPara(RICH_PARA, inlineRichNodes(line)))
    }
  }
  // 兜底：非结构化内容也能显示（例如 typing 提示语）
  return nodes.length ? nodes : [{ type: 'text', text: String(text || '') }]
}

export default {
  data() {
    return {
      input: '',
      loading: false,
      configured: false,
      copiedId: null,
      suggestions: [
        '分析最近7天经营情况',
        '哪些商品需要补货？',
        '最近什么卖得最好？'
      ],
      messages: [
        message('assistant', '你好，我是 AI 经营助手。可以直接问我最近的销售表现、库存风险或补货建议。')
      ]
    }
  },
  onShow() {
    this.configured = isAiConfigured()
    this.consumeRestockResult()
  },
  methods: {
    analysisNodes(text) {
      return analysisRichNodes(text)
    },
    async ask(preset) {
      if (this.loading) return
      const question = String(preset == null ? this.input : preset).trim()
      if (!question) return

      this.messages.push(message('user', question))
      this.input = ''
      this.loading = true
      const typing = message('assistant', '正在读取经营数据并分析…', { typing: true })
      this.messages.push(typing)
      this.scrollToEnd()

      try {
        const context = await loadBusinessContext()
        const result = await analyzeBusinessQuestion({ question, context })
        this.removeTyping(typing.id)
        this.messages.push(message('assistant', result.analysis, { cards: result.cards }))
      } catch (e) {
        this.removeTyping(typing.id)
        let text = e && e.message ? e.message : 'AI 分析失败，请稍后重试'
        if (e && e.code === 'AI_KEY_MISSING') {
          this.configured = false
          text = '尚未导入模型配置，请到「功能 → 模型管理」添加后再试。'
        }
        this.messages.push(message('assistant', text))
      } finally {
        this.loading = false
        this.scrollToEnd()
      }
    },
    removeTyping(id) {
      this.messages = this.messages.filter(m => m.id !== id)
    },
    goModels() {
      uni.navigateTo({ url: '/pages/ai/models' })
    },
    goRestock(card, messageId) {
      if (card.completed) return
      const qty = encodeURIComponent(String(card.suggestedQty))
      const cardKey = encodeURIComponent(`${messageId}:${card.productId}`)
      uni.removeStorageSync(AI_RESTOCK_RESULT_KEY)
      uni.navigateTo({ url: `/pages/ai/restock?id=${card.productId}&qty=${qty}&cardKey=${cardKey}` })
    },
    consumeRestockResult() {
      let result = uni.getStorageSync(AI_RESTOCK_RESULT_KEY)
      if (!result) return
      uni.removeStorageSync(AI_RESTOCK_RESULT_KEY)
      if (typeof result === 'string') {
        try { result = JSON.parse(result) } catch (e) { return }
      }
      this.messages = applyRestockCompletion(this.messages, result)
    },
    copyMessage(m) {
      const text = String(m.text || '').trim()
      if (!text) return
      uni.setClipboardData({
        data: text,
        // App/小程序默认会弹"内容已复制"提示，这里立即隐藏，改用图标打勾反馈
        success() { uni.hideToast() }
      })
      this.copiedId = m.id
      setTimeout(() => {
        if (this.copiedId === m.id) this.copiedId = null
      }, 1000)
    },
    scrollToEnd() {
      setTimeout(() => {
        uni.pageScrollTo({ selector: '#ai-scroll-end', duration: 180 })
      }, 30)
    }
  }
}
</script>

<style lang="scss" scoped>
.ai-page {
  min-height: 100vh;
  padding-bottom: calc(322rpx + env(safe-area-inset-bottom));
  box-sizing: border-box;
}
.ai-mark {
  width: 72rpx;
  height: 72rpx;
  border-radius: 23rpx;
  background: var(--pos-primary-500);
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  box-shadow: var(--pos-shadow-card);
}
.ai-body {
  display: flex;
  flex-direction: column;
  padding: 0 27rpx;
}
.ai-chat {
  display: flex;
  flex-direction: column;
  gap: 20rpx;
}
.ai-msg {
  display: flex;
  align-items: flex-start;
  gap: 12rpx;
}
.ai-msg--user {
  justify-content: flex-end;
}
.ai-avatar {
  width: 48rpx;
  height: 48rpx;
  border-radius: 16rpx;
  background: var(--pos-primary-50);
  border: 1rpx solid var(--pos-primary-100);
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}
.ai-bubble {
  max-width: 580rpx;
  padding: 19rpx 21rpx;
  border-radius: 23rpx;
  background: var(--pos-card);
  border: 1rpx solid var(--pos-border);
  box-shadow: var(--pos-shadow-card);
  box-sizing: border-box;
}
.ai-bubble--loading {
  color: var(--pos-ink-500);
}
.ai-msg--user .ai-bubble {
  background: var(--pos-primary-600);
  border-color: var(--pos-primary-600);
  color: #FFFFFF;
  border-bottom-right-radius: 8rpx;
}
.ai-msg--assistant .ai-bubble {
  border-bottom-left-radius: 8rpx;
}
.ai-text {
  display: block;
  font-size: 27rpx;
  line-height: 1.68;
  white-space: pre-wrap;
  word-break: break-word;
}
.ai-msg__col {
  display: flex;
  flex-direction: column;
  min-width: 0;
  max-width: 100%;
}
.ai-copy {
  display: flex;
  align-items: center;
  margin-top: 6rpx;
  opacity: 0.72;
}
.ai-msg--user .ai-copy {
  justify-content: flex-end;
}
.ai-restock {
  margin-top: 18rpx;
  padding: 18rpx;
  border: 1rpx solid var(--pos-primary-100);
  border-radius: 19rpx;
  background: #F8FAFF;
}
.ai-restock__head,
.ai-restock__foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
}
.ai-restock__badge {
  display: flex;
  align-items: center;
  gap: 8rpx;
  font-size: 25rpx;
  font-weight: 700;
  color: var(--pos-primary-700);
}
.ai-restock__badge.is-done {
  background: #E8F7EE;
  color: var(--pos-state-success);
}
.ai-restock--done {
  background: #F7FCF8;
  border-color: #CDEED9;
}
.ai-restock__name {
  margin-top: 12rpx;
  font-size: 29rpx;
  font-weight: 700;
  color: var(--pos-ink-900);
}
.ai-restock__metrics {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 10rpx;
  margin-top: 15rpx;
}
.ai-metric {
  padding: 12rpx 10rpx;
  border-radius: 12rpx;
  background: #FFFFFF;
  border: 1rpx solid var(--pos-line-soft);
}
.ai-metric__label,
.ai-metric__value {
  display: block;
}
.ai-metric__label {
  font-size: 25rpx;
  color: var(--pos-ink-500);
}
.ai-metric__value {
  margin-top: 4rpx;
  font-size: 26rpx;
  font-weight: 700;
  color: var(--pos-ink-900);
  font-family: $font-number;
  font-variant-numeric: tabular-nums;
}
.ai-metric__value--main {
  color: var(--pos-primary-700);
}
.ai-restock__reason {
  margin-top: 13rpx;
  font-size: 25rpx;
  line-height: 1.55;
  color: var(--pos-ink-500);
}
.ai-restock__foot {
  margin-top: 14rpx;
  padding-top: 13rpx;
  border-top: 1rpx solid var(--pos-primary-100);
  font-size: 25rpx;
  font-weight: 700;
  color: var(--pos-primary-700);
}
.ai-restock__success {
  margin-top: 14rpx;
  padding: 13rpx 15rpx;
  border-radius: 12rpx;
  background: #E8F7EE;
  color: var(--pos-state-success);
  font-size: 25rpx;
  font-weight: 600;
  line-height: 1.5;
}
.ai-scroll-end {
  height: 1rpx;
}
.ai-compose {
  position: fixed;
  z-index: 61;
  left: 0;
  right: 0;
  bottom: calc(108rpx + env(safe-area-inset-bottom));
  display: flex;
  flex-direction: column;
  gap: 12rpx;
  padding: 12rpx 27rpx 15rpx;
  background: rgba(255, 255, 255, 0.97);
  border-top: 1rpx solid var(--pos-line-soft);
  box-sizing: border-box;
}
.ai-compose__suggest {
  width: 100%;
  white-space: nowrap;
}
.ai-compose__suggest-row {
  display: flex;
  gap: 12rpx;
  padding: 2rpx 2rpx 4rpx;
}
.ai-compose__chip {
  flex-shrink: 0;
  position: relative;
}
.ai-compose__chip::after {
  content: '';
  position: absolute;
  left: 0;
  right: 0;
  top: -12rpx;
  bottom: -12rpx;
}
.ai-compose__row {
  display: flex;
  align-items: center;
  gap: 12rpx;
  width: 100%;
}
.ai-compose__input {
  flex: 1 1 auto;
  min-width: 0;
  height: 82rpx;
  padding: 0 23rpx;
  border: 1rpx solid var(--pos-border);
  border-radius: 23rpx;
  background: var(--pos-paper-soft);
  color: var(--pos-ink-900);
  font-size: 27rpx;
  box-sizing: border-box;
}
.ai-compose__send {
  width: 80rpx;
  height: 80rpx;
  border-radius: 23rpx;
  background: var(--pos-primary-500);
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  position: relative;
}
.ai-compose__send::after {
  content: '';
  position: absolute;
  inset: -5rpx;
}
.ai-compose__send.is-disabled {
  opacity: 0.42;
}
/* 未配置引导卡片 */
.ai-guide {
  margin: 24rpx 0 32rpx;
  padding: 32rpx;
  background: $c-primary-50;
  border: 1rpx solid $c-primary-100;
  border-radius: $r-md;
  display: flex; flex-direction: column; gap: 16rpx;
}
.ai-guide__head { display: flex; align-items: center; gap: 12rpx; }
.ai-guide__title { font-size: 31rpx; font-weight: 600; color: $color-ink; }
.ai-guide__desc { font-size: 27rpx; color: $c-ink-500; line-height: 1.5; }
.ai-guide__btn {
  margin-top: 8rpx; height: 84rpx;
  display: flex; align-items: center; justify-content: center;
  background: $c-primary-600;
  color: #FFFFFF;
  font-size: 31rpx;
  border-radius: $r-sm;
}
</style>
