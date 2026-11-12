# 数据导出分享失败修复设计（Android 公共下载目录 + 原生文件分享）

> **最终修订（2026-11-12 第三轮真机反馈）**：`uni.shareWithSystem` 的 App 端参数只有 `type/summary/href/imageUrl`，没有 `filePath`；传 `filePath` 会被忽略，系统分享拿不到资源，因此仍报"获取资源失败"。`plus.share.sendWithSystem` 的 `pictures` 又只会按图片分享。最终改为写公共下载目录后，通过 Android `FileProvider` 生成 `content://` URI，并用 `Intent.ACTION_SEND` 分享 CSV 附件。

日期：2026-11-12
状态：已实现，待真机验收

## 背景

Android 真机上点击"导出商品/库存/订单"后报"获取资源失败"，无法分享 CSV 文件。

根因：项目此前使用了并不存在的 `uni.shareWithSystem({ filePath })` 文件分享能力。DCloud 该 API 仅支持文字或本地图片，CSV 文件没有被传给微信，导致微信侧提示"获取资源失败"。

## 目标

- 点击导出 → 静默写盘 → 立即弹出系统分享面板 → 选微信/QQ 发送文件，对方可打开且中文不乱码
- 文件同时落在公共下载目录（Download/export），作为分享失败时的兜底

## 方案选型

| 方案 | 说明 | 结论 |
| --- | --- | --- |
| A | 写入 `_downloads/export/` + Android FileProvider `content://` + `Intent.ACTION_SEND` | **采用**：微信/QQ 收到真实 CSV 附件，Android 7+ 可安全读取，公共下载目录同时兜底 |
| B | `uni.shareWithSystem({ filePath })` | 否：官方无 `filePath` 参数，调用会被忽略 |
| C | `plus.share.sendWithSystem({ pictures: [absPath] })` | 否：会把 CSV 当图片分享 |

说明：系统分享的对象必须是设备上已存在的文件，"先写盘再分享"不可避免；`_downloads` 落盘对用户透明。

## 改动点（仅 `app/pages/data/data.vue`）

### 1. writeCSV：写入公共目录并返回绝对路径

- 写入 `_downloads/export/<文件名>`，文件名时间精确到秒，避免连续导出互相覆盖
- 写入完成后用 `plus.io.convertLocalFileSystemURL(fileEntry.fullPath)` 返回真实绝对路径
- 文件继续保留在公共下载目录，分享失败时用户可从文件管理器获取

### 2. shareExportFile：Android 原生文件分享

- 使用 `plus.android.runtimeMainActivity()` 获取当前 Activity
- authority 使用 `context.getPackageName() + '.dc.fileprovider'`，对应 DCloud 基础运行库已声明的 FileProvider
- 用 `FileProvider.getUriForFile(...)` 生成 `content://` URI
- 创建 `Intent.ACTION_SEND`，MIME 为 `text/csv`，把 URI 放入 `EXTRA_STREAM`
- 添加 `FLAG_GRANT_READ_URI_PERMISSION` 并通过 `ClipData` 传播临时读取权限
- 使用 `Intent.createChooser(...)` 调起系统分享面板，用户选择微信发送 CSV 文件
- 分享失败：toast"分享面板调起失败，文件已保存到 下载/export 目录"（文件已落盘，不算导出失败）

### 3. 不变的部分

- 三个导出按钮 → SQL 查询 → `toCSV` + BOM → `writeCSV` → 原生分享面板
- 列定义（PRODUCT_COLS / STOCK_COLS / ORDER_COLS）、中文表头、时间与支付方式格式化不变
- 空数据提示"暂无数据可导出"不变

## 错误处理

| 环节 | 失败表现 | 处理 |
| --- | --- | --- |
| 写盘 | catch 捕获 | toast"导出失败"，console.error 记录 |
| 分享 | Intent/FileProvider 抛错 | toast"分享面板调起失败，文件已保存到 下载/export 目录" |
| 空数据 | rows.length === 0 | toast"暂无数据可导出"，不写盘 |

## 测试与验收

- 现有 `toCSV` 纯函数测试保持通过；路径拼接不提取纯函数，`_downloads` 落盘行为由真机验收覆盖
- 真机验收清单：
  1. 导出商品/库存/订单各一次，分享面板均能弹出
  2. 微信收到的消息类型为文件而非图片，好友可下载打开 CSV，中文表头无乱码（BOM 生效）
  3. 文件管理器 → Download/export 目录可见对应 CSV
  4. 空库（如清空订单）时提示"暂无数据可导出"
