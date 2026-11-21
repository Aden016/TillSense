# 模型管理（AI 配置导入）设计文档

日期：2026-11-21
状态：已与用户确认设计，待实施

## 背景与目标

当前 AI 功能的接入配置硬编码在 `app/config/ai.js`，API Key 若填入该文件会被打包进 APK，存在泄漏风险（反编译即可提取）。本设计在功能中心新增「模型管理」入口，支持用户在设备上自行导入并管理多套模型服务预设（接口地址 + 模型名 + API Key），APK 内不再包含任何 Key。

目标：

1. API Key 永不进入代码仓库与安装包，仅存于应用私有本地存储
2. 支持多套预设保存、切换、编辑、删除，当前生效一套
3. 保存前可用「测试连接」验证配置可用性
4. AI 页未配置时提供引导入口，替代原有报错提示

## 方案选型

- 采用**单页面管理页**方案：一个新页面内以「列表视图 / 表单视图」切换承载列表与编辑，改动最小、导航层级浅（备选的列表页+独立编辑页、AI 页内弹层方案已否决）
- 存储采用 **uni 本地存储**（`uni.getStorageSync`），与项目现有设置类数据一致；不进 SQLite，因此不会被「数据导出 CSV」带出

## 架构与数据模型

### 新模块 `app/utils/ai-settings.js`

配置唯一读写层，页面与 `utils/ai.js` 均只依赖它。uni 依赖部分与纯函数分离，便于 Node 测试。

存储结构（storage key：`tillsense_ai_settings`）：

```js
{
  presets: [
    {
      id: 'p_<timestamp>_<rand>',
      name: 'DeepSeek 官方',
      baseUrl: 'https://api.deepseek.com',
      model: 'deepseek-chat',
      apiKey: 'sk-...',
      createdAt: 1732000000000
    }
  ],
  activeId: 'p_<timestamp>_<rand>'
}
```

对外接口：

| 接口 | 说明 |
|---|---|
| `listPresets()` | 返回预设列表 |
| `savePreset(preset)` | 新增或更新，自动补 `id` / `createdAt` |
| `deletePreset(id)` | 删除预设；若删除的是当前生效项，自动切换到剩余第一个，无剩余则清空 `activeId` |
| `getActiveId()` / `setActiveId(id)` | 读取 / 切换当前生效预设 |
| `resolveActiveConfig()` | 返回生效预设的 `{ apiKey, baseUrl, model }`；无生效预设返回 `null` |
| `validatePresetInput(input)` | 纯函数：名称 / 接口地址 / 模型名 / API Key 均必填，地址须以 `http(s)://` 开头；返回错误文案或 `null` |
| `maskApiKey(key)` | 展示脱敏，如 `sk-****last4` |
| `testConnection({ baseUrl, apiKey, model })` | 向 `{baseUrl}/chat/completions` 发送 `max_tokens: 1` 的最小请求，返回成功或归一化错误；HTTP 错误归一化函数从 `utils/ai.js` 导出复用，保证测试连接与正式请求文案一致 |

异常兜底：storage 数据解析失败或结构不符时，视为空配置并自动重置存储，不抛错不崩溃。

### `app/utils/ai.js` 改动（仅换数据来源，行为模式不变）

- `isAiConfigured()` → `Boolean(resolveActiveConfig())`
- `requestAiAnalysis()` → apiKey / baseUrl / model 从 `resolveActiveConfig()` 读取；未配置时报错文案改为「请先在模型管理中导入 AI 配置」（错误码沿用 `AI_KEY_MISSING`）
- `REQUEST_TIMEOUT` / `MAX_TOKENS` 仍取自 `AI_CONFIG`，不开放自定义（用户已确认只做三项基础字段）

### `app/config/ai.js` 改动

- `API_KEY` 保持空字符串，删除「临时填 Key」引导注释，改为指向模型管理页
- `BASE_URL` / `MODEL` 保留，仅作为新建预设表单的默认填充值

### AI 页引导（`app/pages/ai/ai.vue`）

未配置（`isAiConfigured()` 为 false）时，在聊天区显示引导卡片：说明文案 + 「去导入模型配置」按钮，跳转模型管理页；替代现有「请先填写 AI API Key」的报错路径。

## 页面与交互（对齐项目统一风格）

### 新页面 `app/pages/ai/models.vue`（模型管理）

复用项目全局组件与类名体系（同 `pages/products/edit.vue` 范式）：

- 页面骨架：`pos-app pos-app--safe` + `pos-topbar`（`pos-icon chevron-left` 返回键 + `pos-page-title`「模型管理」）+ `pos-body`
- 列表视图：`pos-card` 行卡 + `hover-class="card-press"`，行高 ≥ 84.5rpx（44pt）触控标准；当前生效预设带 `pos-chip--on`「使用中」徽标；点击行切换生效并以 `showToast`（`utils/feedback.js`）提示；行内「编辑」入口进入表单视图
- 表单视图（同页切换）：`pos-card` + `pos-field` / `pos-label` / `pos-input` / `placeholder-class="pos-ph"`；API Key 用 `password` 输入框；字段校验错误以输入框下方 `$c-error` 色错误文案呈现，不只标红边框；新建时名称留空，接口地址 / 模型名用 `AI_CONFIG` 默认值预填
- 吸底操作：`pos-btn pos-btn--lg`「保存并启用」，成功后 showToast 并返回列表视图；编辑态卡片底部提供警示样式「删除该配置」（同 edit.vue 的 `remove` 模式），删除前 `showModal` 确认
- 测试连接：表单内次级按钮（描边样式），测试中显示 loading 并禁用防重复提交，结果以行内文字展示（成功 `$c-success` / 失败 `$c-error`，含具体原因）
- 动效 / 阴影 / 圆角 / 字号：全部使用 `uni.scss` 设计令牌（`$shadow-card`、`$r-md`、5 级字号层级），不硬编码颜色；辅助文字对比度满足 WCAG 4.5:1（正文级用 `$c-ink-500`）

### 功能中心入口（`app/pages/more/more.vue`）

新增分组「AI 辅助」，行卡沿用现有 `nav-row` 模式（uni-icons + 名称/描述 + 右箭头）：

- `{ name: '模型管理', desc: '导入 API Key · 管理模型服务', icon: 'gear', url: '/pages/ai/models' }`

`pages.json` 注册新页面（标题「模型管理」，导航栏模式与其他二级页一致）。

## 错误处理

错误归一化（测试连接与正式请求共用，收敛在 `utils/ai.js` 现有错误处理处）：

| 场景 | 文案方向 |
|---|---|
| 401 / 403 | 鉴权失败，请检查 API Key |
| 404 / 400 | 地址或模型名不正确 |
| 402 / 429 | 额度不足或请求频率超限 |
| 5xx | 服务暂时不可用，请稍后重试 |
| 网络失败 | 检查接口地址与网络连接 |

## 安全边界

- Key 仅存应用私有 storage，不进 SQLite、不进导出 CSV、不写日志
- 所有展示场景（列表、AI 页等）一律用 `maskApiKey()` 脱敏，明文只出现在输入框编辑时
- 配置数据不参与任何备份 / 导出功能

## 测试

沿用现有 `tests/` 下 Node 测试模式：

- 新增 `tests/ai-settings.test.js`：
  - 预设 CRUD（新增补 id/createdAt、更新保留原 id）
  - 删除生效预设时自动转移、清空列表后 activeId 复位
  - `validatePresetInput` 各校验规则（必填、URL 格式）
  - `maskApiKey` 脱敏格式
  - storage 数据损坏时重置为空配置
- 补充 `tests/ai.test.js`：`isAiConfigured` 与请求参数（url / Authorization / model）随运行时配置变化的断言

## 不做的事（YAGNI）

- 不做多套预设的导入导出（Key 导出即泄漏面）
- 不做超时 / max tokens 等高级参数自定义
- 不做模型在线列表拉取（`/v1/models`）
- 不保留任何内置演示 Key
