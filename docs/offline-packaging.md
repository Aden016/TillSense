# TillSense 收银台 App 离线打包指南

> 适用平台：Android。流程基于 uni 官方文档
> [Android 离线打包](https://nativesupport.dcloud.net.cn/AppDocs/usesdk/android.html)，
> 版本以官方文档为准，本文记录本项目实际操作步骤。

## 一、安装 Android Studio

1. 下载并安装 Android Studio（需 3GB+ 磁盘空间）。
2. 安装完成后，打开 **SDK Manager**，确认以下组件已安装：
   - Android SDK Platform（API 30+）
   - 对应的 SDK Platform-Tools / Build-Tools

## 二、下载离线 SDK

1. 前往 uni 官网「**SDK 下载 → App 离线 SDK**」。
2. 选择与本地 HBuilderX 版本一致的 **Android 版**离线 SDK（版本不一致会导致运行异常）。
3. 解压得到 `HBuilder-Integrate-AS` 离线工程。

## 三、生成 App 资源

1. 用 HBuilderX 打开本项目 `app/` 目录。
2. 菜单：**发行 → 原生 App-本地打包 → 生成本地打包 App 资源**。
3. 资源输出目录：`app/unpackage/resources/<appid>/`。

## 四、配置离线工程

1. 把上一步的资源拷贝到离线工程：
   `HBuilder-Integrate-AS/app/src/main/assets/apps/<appid>/www/`
2. 修改 `dcloud_control.xml`：`appid` 改为自己的 appid。
3. 修改 `AndroidManifest.xml`：
   - 包名改为 `com.tillsense.pos`
   - 应用名改为「TillSense 收银台」（或实际店招名）
4. `dcloud_properties.xml` 保持 SDK 默认，不动。
5. 替换 `app/src/main/res` 下的应用图标（各分辨率 mipmap 目录）。

## 五、出包

1. Android Studio 打开 `HBuilder-Integrate-AS` 工程。
2. 菜单：**Build → Build Bundle(s)/APK(s) → Build APK(s)**。
3. APK 输出路径：`app/build/outputs/apk/`。

## 六、安装

- 连接手机后执行：`adb install -r xxx.apk`
- 或直接把 APK 传到手机，点开安装（需允许「未知来源」）。

---

## 真机验收清单（每次出包前过一遍）

- [ ] 启动无报错（控制台看到「数据库就绪」）
- [ ] 新建商品：保存后出现在商品列表
- [ ] 扫已知条码 → 购物车出现商品且数量正确
- [ ] 重复扫同一商品 → 数量 +1
- [ ] 扫未知条码 → 跳建档页且条码预填
- [ ] 数量 − 到 0 → 行自动移除
- [ ] 购物车数量超库存 → 标红 + 结算拦截弹窗
- [ ] 结算（现金记账）→ 提示已结算、购物车清空
- [ ] 商品页库存 = 结算前库存 − 购买数量
- [ ] 统计页今日销售额/毛利/订单数/件数正确
- [ ] 建议页低库存商品出现且补货后立即刷新
- [ ] 商品删除（停售）→ 扫码扫不到、统计历史不受影响

### 补充验收点（历次代码审查累积）

- [ ] 扫码加车 → 结算成功 → 订单 / 明细 / 库存落库正确（orders、order_items、products 三表核对）
- [ ] 事务中途失败回滚：购物车保留、无半笔订单（可临时注入异常触发验证）
- [ ] 结算中连点「去结算」只产生一笔订单（防重入遮罩生效）
- [ ] 扫码加车后改小库存再结算：不产生负库存且弹「库存不足」
- [ ] 收银页 op 按钮 64rpx 热区是否够用（裁决：如真机误触多，加大到 88rpx）
- [ ] 删除商品二次确认、编辑页补货步进、建议页补货增量正确
- [ ] 统计页「今日」口径 = 自然日、负毛利下划线显示
