<div align="center">

# 💰 TillSense 收银台

**为个人小店打造的离线安卓收银 App · Scan to Sell, Sell to Know**

扫码收银 · 库存管理 · 毛利统计 · AI 经营助手 —— 全程离线，数据不出手机

[![Platform](https://img.shields.io/badge/platform-Android-3DDC84?logo=android&logoColor=white)](https://www.android.com/)
[![uni-app](https://img.shields.io/badge/uni--app-Vue%203-2B9939?logo=vuedotjs&logoColor=white)](https://uniapp.dcloud.net.cn/)
[![Storage](https://img.shields.io/badge/storage-SQLite-003B57?logo=sqlite&logoColor=white)](https://www.sqlite.org/)
[![AI](https://img.shields.io/badge/AI-Chat%20Completions-6D28D9?logo=openai&logoColor=white)](https://uniapp.dcloud.net.cn/)
[![Tests](https://img.shields.io/badge/tests-22%20suites-blue)](tests/)
[![Cost](https://img.shields.io/badge/cloud%20cost-¥0-success)](#)

*一部手机就是一家店的收银台。*

</div>

---

## 📖 简介 / Introduction

**中文**：TillSense 是一个安装在自己安卓手机上的单机收银台 App，为个人小店设计。手机摄像头扫商品条码自动加购算价，结算扣库存，自动统计毛利，并给出补货、临期、滞销等经营提醒。全程离线可用，不接支付接口、无后端、不上架应用商店，数据全部保存在手机本地 SQLite。

**English**: TillSense is a self-hosted Android POS (Point of Sale) app for small shop owners. Scan product barcodes with the phone camera to build the cart automatically, deduct stock on checkout, track gross profit, and get restock / shelf-life / slow-mover advice — all offline, with data stored in on-device SQLite. No payment gateway, no backend, no app store.

## ✨ 功能特性 Features

| 模块 | 能力 |
|------|------|
| 🧾 **收银 Cashier** | 连续扫码购物车、快捷商品键、手动输码、称重商品（含称重条码解析）、整单折扣/抹零/改价、现金找零计算器、挂单、小票图片分享 |
| 📦 **商品与库存 Products & Stock** | 扫未知条码快速建档（条码自动预填）、采购入库（批次进价）、低库存阈值标红、保质期临期提醒、分类/货架号、CSV 批量导入导出 |
| 📊 **经营分析 Analytics** | 日/周/月结、毛利排行、畅销/滞销榜、保本营业额、日目标进度条、客单价/连带率、利润计算器、规则化经营建议 |
| 🤖 **AI 助手 AI Assistant** | 基于本地真实数据的经营问答与补货建议卡片，卡片**一键入库**；模型不可用自动回退本地摘要，断网也能用 |
| 🏪 **小店场景 Shop Scene** | 赊账本（欠款记账/收款/退款联动冲减）、供应商汇总、敏感操作日志 |
| 🔒 **数据安全 Data Safety** | 全部写操作 SQLite 事务化，失败回滚；改价/退货/作废等操作留痕；CSV 导出（BOM 兼容中文） |

## 🏗 架构一览 Architecture

```text
┌──────────────────────  uni-app (Vue 3) ──────────────────────┐
│  页面层 pages/        收银 · 商品 · 经营 · AI · 结算 · 赊账…    │
│  组件层 components/   pos-feedback · pos-icon · pos-picker …  │
│  逻辑层 utils/        纯函数：结算 · 退货 · 统计 · 赊账 · AI…  │←── Node 断言测试
├──────────────────────────────────────────────────────────────┤
│  plus.sqlite（tillsense.db）   事务：落单+扣库存+日志 原子生效   │
│  uni.scanCode（系统原生扫码）   uni.request（AI 网关，可兜底）   │
└──────────────────────────────────────────────────────────────┘
```

- 业务逻辑全部抽成**不依赖 uni API 的纯函数**（`app/utils/`），22 个测试套件用 Node 原生断言直跑，零框架依赖；
- 所有写操作包进**单个 SQLite 事务**——"结算失败购物车不丢"是可承诺的行为；
- 订单逐单记录**成交快照**（价格/成本/原价），毛利落单即固化，事后改价不影响历史报表。

## 🚀 快速开始 Getting Started

### 环境要求 Prerequisites

| 工具 | 用途 |
|------|------|
| HBuilderX | 业务编码、真机运行、生成打包资源 |
| Android Studio（SDK API 30+） | 本地离线打包 APK |
| Node.js 18+ | 运行纯函数单元测试 |
| 安卓真机 | 数据库与扫码 API 仅 App 端可用，不做浏览器调试 |

### 运行单元测试

```powershell
cd tests
node stats.test.js      # 统计口径
node checkout.test.js   # 结算 SQL 生成
node ai.test.js         # AI 快照与解析
# …共 22 个套件，node <name>.test.js 直跑
```

### 打包安装 APK

<details>
<summary><b>📦 本地离线打包五步（点击展开）</b></summary>

完整步骤与真机验收清单见 [docs/offline-packaging.md](docs/offline-packaging.md)：

1. 下载与 HBuilderX 版本一致的 uni-app **Android 离线 SDK**（官方免费），解压得到 `HBuilder-Integrate-AS` 工程；
2. HBuilderX：**发行 → 原生 App-本地打包 → 生成本地打包 App 资源**，输出到 `app/unpackage/resources/<appid>/`；
3. 资源拷入离线工程 `app/src/main/assets/apps/<appid>/www/`，改 `dcloud_control.xml`（appid）与 `AndroidManifest.xml`（包名 `com.tillsense.pos`）；
4. Android Studio：**Build → Build APK(s)**，产物在 `app/build/outputs/apk/`；
5. 安装：`adb install -r xxx.apk`，或传 APK 到手机直接安装（允许「未知来源」）。

</details>

<details>
<summary><b>🖥 日常开发调试（点击展开）</b></summary>

1. HBuilderX 打开 `app/` 目录；
2. 手机 USB 连接并开启开发者模式；
3. **运行 → 运行到手机或基座 → 运行到 Android App 基座**，改动实时生效。

</details>

## 💡 使用示例 Usage

### 基本收银流程

> 扫码加购 → 改价/折扣/找零 → 选支付方式记账 → 落单扣库存 → 小票分享

1. 打开 App 落在**收银台**，点「扫码」对准条码——命中即加购，重复扫自动累加；
2. 扫到未知条码跳转建档页（条码已预填），填完保存直接加购；
3. 购物车中调数量、单商品改价、整单折扣/抹零；
4. 点「去结算」：现金（自动算找零）/ 微信 / 支付宝 / 赊账（必填客户名）四选一记账；
5. 确认结算——订单落库、库存扣减、购物车清空，可保存/转发小票图片。

### 常见用例

<details>
<summary><b>📋 更多场景（点击展开）</b></summary>

| 场景 | 操作 |
|------|------|
| 进货补货 | 商品页 → 商品卡「入库」→ 填数量/进价/供应商，库存即时增加 |
| 顾客临时不结 | 结算前挂单；「功能中心 → 挂单」取单继续结算，长按删除 |
| 顾客退货 | 「经营」页 → 订单记录 → 订单详情 → 整单退/作废或单商品退（库存回加、报表冲减） |
| 记赊账 | 结算选「赊账」填客户名；「功能中心 → 赊账本」看欠款总览、收款结清 |
| 今天够不够本 | 「经营」页设每日固定开支与营业额目标，看保本线与进度条 |
| 问 AI 补货 | 「AI」Tab 输入"该补什么货？"→ 分析文字 + 补货卡片 → 一键入库 |
| 电脑批量建档 | 商品页「导入导出」按条码 upsert 导入 CSV（不覆盖已有库存） |

</details>

## ⚙️ 配置 Configuration

### AI 接入（`app/config/ai.js`）

| 配置项 | 作用 | 默认值 |
|--------|------|--------|
| `API_KEY` | 模型服务鉴权 Key，留空则 AI 提示未配置 | 演示 Key（演示后请删除） |
| `BASE_URL` | OpenAI 兼容接口地址（自动补 `/chat/completions`） | `https://api-gateway.openagents.org/v1` |
| `MODEL` | 网关可用模型名 | `deepseek-v4.1-flash` |
| `REQUEST_TIMEOUT` | 请求超时（ms），推理模型思维链耗时长，不宜过小 | `120000` |
| `MAX_TOKENS` | 单次生成上限，须覆盖思维链消耗 | `4000` |

> ⚠️ **安全提示**：当前 Key 明文写在配置文件中，仅适用于比赛演示。拿到安装包即可提取 Key；演示结束后请在服务商后台删除该 Key，并重新构建不含 Key 的安装包。

### 其他内置参数

- 商品低库存阈值：每商品单独设置，默认 5；临期线固定 7 天（到期当天即过期）；
- 日营业额目标 / 每日固定开支：经营页设置，目标设 0 隐藏进度条；
- 数据库：`tillsense.db`，首次启动自动建表。

## 📂 目录结构 Project Layout

```text
TillSense/
├── app/                  # uni-app 主工程（HBuilderX 打开此目录）
│   ├── pages/            # 收银/商品/经营/AI/结算/赊账/挂单等页面
│   ├── components/       # pos-feedback / pos-icon / pos-picker 等组件
│   ├── utils/            # 业务纯函数（结算、退货、统计、赊账、AI 快照…）
│   ├── config/ai.js      # AI 接入配置
│   └── pages.json        # 页面注册与 TabBar
├── docs/                 # 设计稿、离线打包指南、PRD、项目介绍
│   ├── PRD.md / PRD.html
│   ├── offline-packaging.md
│   └── 项目介绍.md
├── tests/                # Node 纯函数断言测试（node xxx.test.js）
└── Feature.md            # 30 项功能清单与完成状态
```

## 📚 相关文档 Documentation

| 文档 | 内容 |
|------|------|
| [PRD 产品需求文档](docs/PRD.md) | 15 项功能需求、对象状态模型、8 条共享规则、待确认问题 |
| [离线打包指南](docs/offline-packaging.md) | 完整打包流程 + 真机验收清单（20+ 检查项） |
| [项目介绍](docs/项目介绍.md) | 技术选型、3 分钟演示脚本、难点与亮点 |
| [功能清单](Feature.md) | 30 项功能及完成进度（MVP → 批次 A–D） |

## 🛣 演进路线 Evolution

```text
MVP（扫码→结算→扣库存→统计）→ 批次 A（收银体验）→ 批次 B（数据运营）
→ 批次 C（经营分析）→ 批次 D（小店场景）→ AI 助手与口径统一 → UI 工程化
```

30 项功能全部落地，详见 [Feature.md](Feature.md) 与 [PRD](docs/PRD.md)。

## 📄 许可 License

自用项目，未上架、不对外分发。字体资源（LXGW Neo XiHei / Source Han Sans / Barlow）随包附带，遵守各自开源许可（见 `app/static/fonts/` 下的 LICENSE 文件）。

---

<div align="center">

**TillSense · 让小店老板一部手机管好一家店** 🏪

</div>
