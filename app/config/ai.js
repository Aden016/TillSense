/**
 * AI 接入配置（仅保留非敏感默认值）。
 *
 * API Key 不再写进代码：请在 App 内「功能 → 模型管理」导入接口地址、
 * 模型名与 API Key，配置仅存设备本地，不会打包进安装包或随备份导出。
 * 这里的 BASE_URL / MODEL 仅作为新建配置时的表单默认值。
 */
export const AI_CONFIG = {
  API_KEY: '',
  BASE_URL: 'https://api-gateway.openagents.org/v1',
  MODEL: 'deepseek-v4.1-flash',
  REQUEST_TIMEOUT: 120000,
  MAX_TOKENS: 4000
}
