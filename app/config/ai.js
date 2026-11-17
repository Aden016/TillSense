/**
 * AI 接入配置。
 *
 * 比赛演示可临时把 API Key 填在下面；演示结束后请立即在模型服务商后台
 * 删除或禁用该 Key，并重新构建不含 Key 的安装包。
 */
export const AI_CONFIG = {
  // 只在这里填写 Key，其他代码会直接读取该值。
  // 注意：不要把真实 Key 提交到仓库（远程演示/答辩时临时填写，用完即删）。
  API_KEY: '',

  // 使用 openagents 网关的 OpenAI 兼容 Chat Completions 接口。
  // 网关可用模型仅有 deepseek-v4.1-flash（/v1/models 实测确认）。
  BASE_URL: 'https://api-gateway.openagents.org/v1',
  MODEL: 'deepseek-v4.1-flash',

  // 备用：DeepSeek 官方直连（启用前需重新生成 Key）
  // API_KEY: '',
  // BASE_URL: 'https://api.deepseek.com',

  // 网关模型为推理模型：思维链会消耗大量 token（实测约 2500），上限必须留足，
  // 否则 content 为空导致全部请求失败；推理耗时较长，超时也需相应放大。
  REQUEST_TIMEOUT: 120000,
  MAX_TOKENS: 4000
}
