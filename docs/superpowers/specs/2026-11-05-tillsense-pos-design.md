# TillSense 安卓收银台 App 设计文档

日期：2026-11-05
状态：已与用户逐节确认

## 1. 背景与目标

为个人小生意做一个安装在自己安卓手机上的收银台 App，自用自装，不上架应用商店。全程本地开发、真机调试、本地离线打包 APK，不使用任何云打包或付费服务。

核心诉求：

- 手机摄像头扫商品条码识别商品
- 扫码自动加入收银列表并算总价
- 结算扣减库存，并管理商品库存
- 统计盈余（毛利）
- 简单经营建议：低库存提醒、畅销/滞销参考

## 2. 已确认的关键决策

| 问题 | 决策 |
|------|------|
| 数据存储 | 单机本地（SQLite），无同步、无后端 |
| 收款 | 只记账不接支付：App 记录应收金额与收款方式标记（现金/收款码），实际收款在 App 外完成 |
| 商品建档 | 扫到未知条码时现场建档，条码号自动预填 |
| 扫码实现 | `uni.scanCode`（系统原生扫码，免费），不使用第三方插件 |
| 本地存储 | `plus.sqlite` SQLite 数据库 |
| 打包方式 | uni-app 官方离线打包：HBuilderX 生成 App 资源 + Android Studio 出 APK |

现有环境：HBuilderX、IDEA、VSCode、JDK 已装；需新装 Android Studio（含 Android SDK）。

## 3. 技术架构

- uni-app（Vue 3）单项目，仅面向 Android App 端（不做 H5/小程序适配）
- 扫码：`uni.scanCode`，返回条码字符串
- 存储：`plus.sqlite`，数据库名 `tillsense.db`
- 统计与建议逻辑：封装为纯函数模块（输入查询结果、输出统计与建议文案），不依赖 uni API，便于用 Node 跑断言测试
- 全部功能离线可用，无登录、无账号体系

## 4. 页面结构（底部 Tab ×4）

### 4.0 视觉设计（简约风 clean minimal）

审美方向：**卡片式设计（Card-based Design）× 简约（clean minimal）**——**卡片是界面信息的基本容器单元**：每块信息（商品、指标、清单、建议）都是一个独立、自包含的模块，白卡浮在暖浅底色上，主按钮是大面积的深色圆角块。

设计令牌（定义于 `uni.scss`，全 App 引用）：

```scss
:root {
  --color-paper: #F5F3EE;  // 底色：页面背景
  --color-bone:  #E8E4DD;  // 浅块：次级按钮/输入框底
  --color-ink:   #2D2D2D;  // 主文字、图标
  --color-coal:  #0D0D0D;  // 主按钮底色、强调金额
}
```

- **配色规则**：paper 铺底；卡片用白色（#fff）+ 16rpx 圆角 + 轻投影（`0 2rpx 12rpx rgba(13,13,13,0.05)`）；ink 承担正文；coal 只出现在主行动按钮和关键金额上；bone 做次级按钮和输入框底。库存告急等警示状态用文字下划线/加粗强调，不引入大红大绿，保持画面安静；毛利为负同样只用加粗+下划线强调。
- **字体**：全 App 统一系统字体栈（PingFang/微软雅黑）；数字用 `tabular-nums` 等宽数字对齐即可，不用衬线体。
- **版式（核心范式：卡片式）**：界面信息一律拆成"独立卡片"——收银页购物车是一张清单卡，商品页每件商品一张商品卡，统计页指标是 2 列指标卡网格（销售额/毛利/订单数/件数共 4 张独立小卡）+ 畅销榜一张卡 + 滞销一张卡，建议页每条低库存商品一张补货卡；卡片 = 白底 + 16rpx 圆角 + 轻投影（`0 2rpx 12rpx rgba(13,13,13,0.05)`），卡内条目间用 1px 极淡分隔线（`rgba(45,45,45,0.08)`）；页头是"大标题 + 灰色小副题"，无装饰边框；大量留白。
- **间距系统**：遵循 8pt 网格——页面左右留白 32rpx、卡片间距 20rpx、卡内留白 24rpx、条目上下 16rpx，统一取 8 的倍数，不写零散间距值。
- **触控与反馈**：所有可点元素热区 ≥ 44px（88rpx）；按钮/卡片按压态 `transform: scale(0.97)` + 投影减弱，`transition: 120ms ease`；主按钮 coal 底白字、圆角 24rpx。
- **动效**：克制——页面加载时卡片 staggered fade-up（每张延迟约 30ms，时长 200ms，`cubic-bezier(0.2, 0, 0, 1)`），均为 CSS transition，不引动画库。
- **明确不要**：纸纹/噪点、双细线"账本合计"、衬线数字、报纸刊头式排版、彩虹渐变、廉价重阴影。

### 4.1 收银（首页）

- 大按钮"扫码"，点击调 `uni.scanCode`
- 购物车列表：商品名、单价、数量（可 +/−/手输）、行小计、删除
- 底部合计金额；"清空"、"去结算"按钮
- 扫码结果处理：库内有商品 → 数量+1 加入购物车；库内无 → 跳转新建商品页并预填条码
- 购物车中"库存小于购物车数量"的商品标红提示，结算时二次校验拦截

### 4.2 商品管理

- 商品列表：名称搜索、点击进编辑、可删除（有销售记录的商品删除仅隐藏/停售，保留历史明细引用）
- 新建/编辑表单：条码（可手动改）、名称、售价、成本价、库存数、低库存阈值（默认 5）
- 支持在编辑页直接手动加减库存（补货入口）
- 提交时校验条码重复

### 4.3 统计

- 时间范围切换：今日 / 近 7 日 / 近 30 日
- 指标：销售额、毛利、销售件数、订单数
- 畅销榜：按销量（SUM qty）降序前 5
- 滞销参考：近 7 日无销量的商品列表

### 4.4 提醒/建议

- 低库存清单：`stock <= low_stock_threshold` 的商品，可在列表内直接输入补货数量
- 规则化建议文案，例如："3 件商品库存≤阈值，建议补货"；"5 个商品近 7 日无销量，可考虑促销"

## 5. 数据模型（SQLite 三张表）

```sql
CREATE TABLE products (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  barcode TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  price REAL NOT NULL,          -- 售价（元）
  cost REAL DEFAULT 0,          -- 成本价（元）
  stock INTEGER DEFAULT 0,
  low_stock_threshold INTEGER DEFAULT 5,
  is_active INTEGER DEFAULT 1,  -- 1 正常；0 停售（删除有销售记录的商品时置 0，保留历史引用）
  created_at INTEGER,
  updated_at INTEGER
);

CREATE TABLE orders (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  total REAL NOT NULL,          -- 实收合计（元）
  cost_total REAL NOT NULL,     -- 成本合计（元）
  pay_type TEXT,                -- 'cash' | 'qrcode'，仅记账标记
  item_count INTEGER,
  created_at INTEGER            -- Unix 毫秒时间戳
);

CREATE TABLE order_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  order_id INTEGER NOT NULL REFERENCES orders(id),
  product_id INTEGER NOT NULL REFERENCES products(id),
  name TEXT NOT NULL,           -- 成交时商品名快照
  price REAL NOT NULL,          -- 成交时价格快照
  cost REAL NOT NULL,           -- 成交时成本快照
  qty INTEGER NOT NULL
);
```

## 6. 核心流程

### 6.1 扫码加车

`uni.scanCode` → 得条码 → `SELECT ... FROM products WHERE barcode = ? AND is_active = 1` → 命中：购物车该商品数量 +1（不存在则新增一行）；未命中：`navigateTo` 新建商品页，URL 参数携带条码。

### 6.2 结算（单个 SQLite 事务）

1. 校验购物车内每项库存 ≥ 数量，不足则拦截并列出商品
2. INSERT orders（total、cost_total、pay_type、item_count、created_at）
3. 逐条 INSERT order_items（名称/价格/成本取成交快照）
4. `UPDATE products SET stock = stock - ?, updated_at = ? WHERE id = ?` 批量扣减
5. COMMIT → 清空购物车，提示完成；任何一步失败 ROLLBACK，购物车保留

### 6.3 毛利统计

毛利在订单写入时即固化为 `total - cost_total` 快照，统计直接对 orders/order_items 聚合（SUM），不受后续改价影响。

### 6.4 经营建议（规则拼接，非智能预测）

- 低库存：`stock <= low_stock_threshold` → "n 件商品库存≤阈值，建议补货"
- 畅销：近 7 日 `order_items` 按 SUM(qty) 降序前 5
- 滞销：有档案但近 7 日 SUM(qty) 为 0 或从未售出 → "n 个商品近 7 日无销量，可考虑促销"

## 7. 金额与数值处理

- 界面输入与展示保留两位小数
- 计算（合计、毛利）先把元转成整数"分"（×100，四舍五入）再做整数运算，避免浮点误差；存库前转回元

## 8. 错误处理

| 场景 | 处理 |
|------|------|
| 扫码取消/失败 | 静默返回，不弹错误 |
| 扫到库存为 0 的商品 | 允许加入购物车并标红，结算时统一拦截 |
| 结算中途失败 | 事务回滚，购物车不丢 |
| 新建商品条码重复 | 提交时查重并提示 |
| 数据库打开失败 | 提示重启 App（自用设备，不做自动修复） |

## 9. 开发调试与离线打包流程

1. 日常开发：HBuilderX"运行到手机"（USB 真机），改动实时生效；数据库与扫码 API 仅 App 端可用，不做浏览器调试
2. 环境搭建（一次性）：安装 Android Studio + Android SDK
3. 下载与 HBuilderX 版本对齐的 uni-app **App 离线 SDK**（官方免费）
4. HBuilderX → 发行 → 生成本地打包 App 资源 → 拷入离线工程
5. 配置离线工程：appid、包名、应用名、图标、`dcloud_control.xml`
6. Android Studio Build APK → 传手机安装

## 10. 测试策略

- 统计/金额/建议逻辑抽成纯函数模块，用 Node 脚本跑断言测试（不依赖 uni API）
- 业务主链路真机手工验收清单：扫码→加车→改数量→结算→库存扣减→统计更新→低库存提醒出现

## 11. 明确不做（YAGNI）

多设备同步、用户体系、小票打印、真实支付对接、退货单流程、自动修复/云端备份、iOS 端。
