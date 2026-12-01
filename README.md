# 唯读书与健康不可辜负 · 书柜与药箱二合一家庭管家

一个纯本地存储的家庭管理小程序：**书柜**扫码记书、跟踪阅读进度；**药箱**扫码记药、效期到期提醒。一个产品，三种形态（微信小程序 / 安卓 APP / 网页版），功能一致、数据互通。

> 这是我的第一款独立开发产品，由本人与 AI 协作、约两周业余时间完成——从需求、编码、打包到发布。

<p align="center">
  <img src="assets/screenshots/01.png" width="220" alt="首页">
  <img src="assets/screenshots/02.png" width="220" alt="书架列表">
  <img src="assets/screenshots/05.png" width="220" alt="药箱列表">
</p>

## 功能特性

**书柜**
- 扫 ISBN 条码录书，自动识别书名、作者、出版社、页数、定价、装帧、分类与封面（自建多源书目识别：豆瓣为主源、当当兜底、OpenLibrary 国际兜底）
- 阅读状态三态管理（未读 / 在读 / 已读），自动记录开始与读完时间
- 阅读统计：藏书总量、状态分布、分类分布、存放位置分布、最近读完
- 存放位置管理（默认位置 + 自定义增删）
- 书库 JSON 导出 / 导入

**药箱**
- 扫药品条码录入，自动带出药品名称、品牌、厂商、规格与图片
- 有效期三档提醒：已过期（不要再服用）/ 7 天内到期（优先处理）/ 30 天内到期（留意采购）
- 药品数据 JSON 备份，设备间转移

**通用**
- 拍封面：页内相机竖屏 3:4 取景，所见即所得（预览框即成片），自动压缩存本机
- 全部数据保存在设备本地，不上传任何服务器；导出 JSON 文件即可在三形态之间互导迁移

## 体验方式

| 形态 | 方式 |
|------|------|
| 微信小程序 | 微信扫描下方体验二维码（体验版，**有效期至 2026-12-08**）。小程序端名称为「唯读书与身体不可辜负」——因微信小程序名称审核未通过"健康"一词，仅小程序端使用此名 |
| 网页版 | 打开 <https://workbuddy.link/p/PQJidsRjii1vbIUVCTELKg>（单文件应用，手机、电脑浏览器均可） |
| 安卓 APP | 从 [Releases](https://github.com/Monkey-D-Young/reading-and-health/releases) 下载 [reading-and-health-v1.10.apk](https://github.com/Monkey-D-Young/reading-and-health/releases/download/v1.10/reading-and-health-v1.10.apk)（versionCode 11），允许安装未知来源应用即可；同签名覆盖安装数据保留 |

<p align="center">
  <img src="assets/qr-miniprogram-trial.png" width="240" alt="微信小程序体验二维码（有效期至 2026-12-08）">
</p>

## 目录结构

```text
├── miniprogram/     # 微信小程序源码（7 个页面，原生框架，无第三方依赖）
├── web/             # 网页版源码（单文件 HTML 应用 + 条码识别库 + 组装脚本）
├── android/         # 安卓壳工程（WebView + 相机桥，命令行打包说明见 BUILD.md）
├── dist/            # 可直接安装的 APK
└── assets/          # 体验二维码与界面截图
```

## 本地运行与构建

**网页版**（零依赖）：

```bash
cd web
node build.js   # 组装出单文件 读书与健康.html，浏览器直接打开即可
```

**微信小程序**：用微信开发者工具导入 `miniprogram/` 目录即可编译预览（appid 需换成你自己的；ISBN / 条码查询域名需在小程序后台配置为 request 合法域名，开发阶段可关闭域名校验）。

**安卓 APP**：见 [android/BUILD.md](android/BUILD.md)，使用 aapt2 / d8 / apksigner 命令行完成打包，无需 Android Studio。

## 技术说明

- ISBN 识别与药品条码查询使用本项目自建的演示代理服务（内嵌于源码常量中，仅供本项目演示使用，请勿高并发滥用）
- 条码识别库为 jsQR（网页版页内识别）；小程序端使用微信原生 `wx.scanCode`
- 安卓壳通过 `appHandleBack` JS 桥实现"弹层 → 空间 → 首页 → 退出"的层级返回

## 隐私

所有数据（书目、药品、封面照片）仅保存在设备本地存储中，本项目不含任何数据上传逻辑。

## 许可证

[MIT](LICENSE)
