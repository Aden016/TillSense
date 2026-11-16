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
      <view class="ai-intro pos-card">
        <view class="ai-intro__icon">
          <pos-icon name="bar-chart-3" :size="18" color="#1D4ED8" />
        </view>
        <view class="pos-grow">
          <view class="ai-intro__title">问经营，不只看数字</view>
          <view class="ai-intro__desc">我会读取今天、近 7 日和近 30 日的销售、库存、毛利与退货数据，再整理成可执行建议。</view>
        </view>
      </view>

      <scroll-view scroll-x class="ai-suggest" :show-scrollbar="false">
        <view class="ai-suggest__row">
          <view
            v-for="q in suggestions"
            :key="q"
            class="pos-chip ai-suggest__chip"
            @click="ask(q)"
          >{{ q }}</view>
        </view>
      </scroll-view>

      <view class="ai-chat">
        <view
          v-for="m in messages"
          :key="m.id"
          class="ai-msg"
          :class="m.role === 'user' ? 'ai-msg--user' : 'ai-msg--assistant'"
        >
          <view v-if="m.role === 'assistant'" class="ai-avatar">
            <pos-icon name="sparkles" :size="15" color="#1D4ED8" />
          </view>
          <view class="ai-bubble" :class="{ 'ai-bubble--loading': m.typing }">
            <text class="ai-text">{{ m.text }}</text>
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
        </view>
        <view id="ai-scroll-end" class="ai-scroll-end"></view>
      </view>
    </view>

    <view class="ai-compose">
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
        <pos-icon name="arrow-right" :size="18" color="#FFFFFF" />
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
  loadBusinessContext
} from '@/utils/ai.js'

let nextMessageId = 1

function message(role, text, extra = {}) {
  return { id: nextMessageId++, role, text, cards: [], ...extra }
}

export default {
  data() {
    return {
      input: '',
      loading: false,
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
    this.consumeRestockResult()
  },
  methods: {
    async ask(preset) {
      if (this.loading) return
      const question = String(preset == null ? this.input : preset).trim()
      if (!question) return

      const history = this.messages
        .filter(m => !m.typing && (m.role === 'user' || m.role === 'assistant'))
        .map(m => ({ role: m.role, text: m.text }))

      this.messages.push(message('user', question))
      this.input = ''
      this.loading = true
      const typing = message('assistant', '正在读取经营数据并分析…', { typing: true })
      this.messages.push(typing)
      this.scrollToEnd()

      try {
        const context = await loadBusinessContext()
        const result = await analyzeBusinessQuestion({ question, context, history })
        this.removeTyping(typing.id)
        this.messages.push(message('assistant', result.analysis, { cards: result.cards }))
      } catch (e) {
        this.removeTyping(typing.id)
        let text = e && e.message ? e.message : 'AI 分析失败，请稍后重试'
        if (e && e.code === 'AI_KEY_MISSING') {
          text = '尚未配置 API Key。请在 app/config/ai.js 中填写 AI_CONFIG.API_KEY 后再试。'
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
  padding-bottom: calc(224rpx + env(safe-area-inset-bottom));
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
  gap: 18rpx;
  padding: 0 27rpx;
}
.ai-intro {
  display: flex;
  gap: 18rpx;
  padding: 23rpx;
  background: linear-gradient(135deg, #FFFFFF 0%, #F5F8FF 100%);
}
.ai-intro__icon {
  width: 58rpx;
  height: 58rpx;
  border-radius: 19rpx;
  background: var(--pos-primary-50);
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}
.ai-intro__title {
  font-size: 29rpx;
  font-weight: 700;
  color: var(--pos-ink-900);
  line-height: 1.4;
}
.ai-intro__desc {
  margin-top: 6rpx;
  font-size: 25rpx;
  line-height: 1.55;
  color: var(--pos-ink-500);
}
.ai-suggest {
  white-space: nowrap;
}
.ai-suggest__row {
  display: flex;
  gap: 12rpx;
  padding: 2rpx 2rpx 4rpx;
}
.ai-suggest__chip {
  flex-shrink: 0;
  position: relative;
}
.ai-suggest__chip::after {
  content: '';
  position: absolute;
  left: 0;
  right: 0;
  top: -12rpx;
  bottom: -12rpx;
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
  align-items: center;
  gap: 12rpx;
  padding: 15rpx 27rpx;
  background: rgba(255, 255, 255, 0.97);
  border-top: 1rpx solid var(--pos-line-soft);
  box-sizing: border-box;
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
</style>
