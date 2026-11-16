/**
 * AI 接入配置。
 *
 * 比赛演示可临时把 API Key 填在下面；演示结束后请立即在模型服务商后台
 * 删除或禁用该 Key，并重新构建不含 Key 的安装包。
 */
export const AI_CONFIG = {
  // 只在这里填写 Key，其他代码会直接读取该值。
  API_KEY: '',

  // 使用 DeepSeek 的 OpenAI 兼容 Chat Completions 接口。
  BASE_URL: 'https://api.deepseek.com',
  MODEL: 'deepseek-chat',

  REQUEST_TIMEOUT: 45000,
  MAX_TOKENS: 1200
}
