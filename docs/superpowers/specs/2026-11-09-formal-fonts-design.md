# 设计文档：前端界面正式字体优化

- 日期：2026-11-09
- 状态：已确认（用户逐项选定后批准）

## 目标

将全站字体从系统默认字体栈切换为正式商务风格的内嵌字体，提升收银 POS 界面的专业感，同时保持现有排版层级（字号/行高/字重）完全不变。

## 用户决策记录

1. 中文字体：**思源黑体 Source Han Sans SC**（正式商务、免费商用）
2. 数字字体：**DIN 类专用字体**（设计选型为 D-DIN，因源站不可达，实施时改用同为 DIN 风格的开源免费商用字体 **Barlow**，来自 Google Fonts），金额/订单号等数字更硬朗
3. 字重内嵌：**Regular + Bold 两档**（标题/金额加粗，正文常规）
4. 覆盖范围：**完整字体**（全汉字覆盖，任意商品名不缺字，接受 APK 约 +16MB）
5. 接入方式：**方案 A —— 全局 @font-face + 字体令牌**（声明一次全页面生效，无 JS 时序问题）

## 方案（选定：A）

- 字体文件放入 `app/static/fonts/`，随离线打包内嵌（经 jsDelivr CDN 下载）：
  - `SourceHanSansSC-Regular.otf`（~16.5MB，Adobe 官方 GitHub）
  - `SourceHanSansSC-Bold.otf`（~14.8MB，同上）
  - `Barlow-Regular.ttf` / `Barlow-Bold.ttf`（各 ~105KB，Google Fonts 官方仓库）
- `app/uni.scss`：新增 `$font-cn` 中文主字体令牌；`$font-number` 改为 `'Barlow'` 优先，保留系统字体回退链
- `app/App.vue`：全局声明 4 个 `@font-face`；`page/.pos-app` 的 `font-family` 换为 `$font-cn`

## 明确不做（YAGNI）

- 不调整任何字号、行高、字重、letter-spacing 层级
- 不做字体子集化
- 不引入 uni.loadFontFace 或原生资源注入
- 不改动 `pos-icon` 图标字体（独立 @font-face，互不影响）

## 影响范围

- 全部页面经全局令牌自动生效，页面级样式零改动
- 数字继续保留 `font-variant-numeric: tabular-nums`
- 首帧极短时间可能闪系统字体（本地 static 加载，可接受）

## 测试与验证

- 现有全部测试（tests/*.js，共 17 个文件）保持通过
- 新增字体测试（tests/fonts.test.js）：字体资产文件存在、体积合理、魔数校验格式正确；uni.scss 含 `$font-cn` 令牌且 `$font-number` 以 Barlow 优先；App.vue 含 4 个 @font-face 且 font-family 应用 `$font-cn`
- 完成后创建 git commit（字体二进制随仓库提交，符合本地离线打包约束）
- 真机观感验证交由用户在 HBuilderX 运行确认
