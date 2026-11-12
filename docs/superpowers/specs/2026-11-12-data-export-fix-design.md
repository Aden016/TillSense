# 数据导出分享失败修复设计（方案 A：公共下载目录 + 系统分享）

> **修订（2026-11-12 第二轮真机反馈）**：方案 A 初版用 `plus.share.sendWithSystem` 分享，真机上其 `pictures` 参数按**图片**类型分享，微信收到的不是文件。修正为：分享改回 `uni.shareWithSystem`，但传 `_downloads/export/<文件名>` 相对路径（官方支持的路径形式；最初"获取资源失败"的根因是传了 `file://` 协议的 `toLocalURL()` 路径，而非 `_doc` 目录本身）。落盘公共目录 `_downloads/export/` 保持不变，兜底收益不变。

日期：2026-11-12
状态：已确认

## 背景

Android 真机上点击"导出商品/库存/订单"后报"获取资源失败"，无法分享 CSV 文件。

根因：`app/pages/data/data.vue` 的 `writeCSV` 将 CSV 写入 `_doc/export/`（应用私有目录），随后 `uni.shareWithSystem` 让系统分享面板去读取该私有文件。在部分 Android 10+ 机型上，FileProvider 无法访问应用私有目录，导致分享失败（"获取资源失败"为系统分享组件抛出的错误，非项目代码文案）。

## 目标

- 点击导出 → 静默写盘 → 立即弹出系统分享面板 → 选微信/QQ 发送文件，对方可打开且中文不乱码
- 文件同时落在公共下载目录（Download/export），作为分享失败时的兜底

## 方案选型

| 方案 | 说明 | 结论 |
| --- | --- | --- |
| A | 写入 `_downloads/export/` 公共目录 + `plus.share.sendWithSystem` 分享真实绝对路径 | **采用**：改动最小，微信/QQ 可直接读取，文件管理器兜底 |
| B | 保留 `_doc` 写入，仅 `convertLocalFileSystemURL` 转绝对路径分享 | 否：私有目录 FileProvider 限制仍在，部分 ROM 修不好 |
| C | 只保存到下载目录、不弹分享 | 否：交互退化，不满足"分享面板发文件"的期望 |

说明：系统分享的对象必须是设备上已存在的文件路径，"先写盘再分享"不可避免；`_downloads` 落盘对用户透明（自动完成、无需额外操作）。

## 改动点（仅 `app/pages/data/data.vue`）

### 1. writeCSV：写入目录改为 `_downloads/export/`

- `plus.io.resolveLocalFileSystemURL('_doc/')` → `'_downloads/'`
- 建目录、建文件、createWriter 写入的嵌套逻辑不变
- 返回值由 `fileEntry.toLocalURL()` 改为 `plus.io.convertLocalFileSystemURL(fileEntry.fullPath)`，得到真实绝对路径（如 `/storage/emulated/0/Download/export/商品-20261112-1532.csv`）

### 2. doExport：分享改用 `plus.share.sendWithSystem`

- `uni.shareWithSystem({ filePath })` → `plus.share.sendWithSystem({ pictures: [absolutePath], href: '', title: '' })`
- 成功：静默，不弹提示
- 失败：toast"分享面板调起失败，文件已保存到 下载/export 目录"（不算导出失败，文件已落盘）

### 3. 不变的部分

- 三个导出按钮 → SQL 查询 → `toCSV` + BOM → `writeCSV` → 分享面板，数据流不变
- 列定义（PRODUCT_COLS / STOCK_COLS / ORDER_COLS）、中文表头、时间与支付方式格式化不变
- 空数据提示"暂无数据可导出"不变

## 错误处理

| 环节 | 失败表现 | 处理 |
| --- | --- | --- |
| 写盘 | catch 捕获 | toast"导出失败"，console.error 记录 |
| 分享 | sendWithSystem fail 回调 | toast"分享面板调起失败，文件已保存到 下载/export 目录" |
| 空数据 | rows.length === 0 | toast"暂无数据可导出"，不写盘 |

## 测试与验收

- 现有 `toCSV` 纯函数测试保持通过；路径拼接不提取纯函数，`_downloads` 落盘行为由真机验收覆盖
- 真机验收清单：
  1. 导出商品/库存/订单各一次，分享面板均能弹出
  2. 微信发送 CSV 给好友，对方可下载打开，中文表头无乱码（BOM 生效）
  3. 文件管理器 → Download/export 目录可见对应 CSV
  4. 空库（如清空订单）时提示"暂无数据可导出"
