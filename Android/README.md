# 弦境 FretFlow · 安卓精简版

电脑版的网页界面（`弦境便携版/FretFlow/web`）原样打包进一个全屏 WebView。`web-android/android.js` 用同一套 `chrome.webview` 消息协议代替电脑版的 C# 外壳：

- 曲库存在 IndexedDB；导入弦境工程 `.fretflow`（含原声、分轨、伴奏）或 `score.json`；录音通过页面内对 `https://audio.fretflow.local/` 的 fetch 代理从 IndexedDB 读取。
- 导出交给原生层 `FretFlowAndroid` 保存到「下载/弦境」；PDF 走系统打印。
- 不含离线自动识别（音频扒谱）、AI 校对和软件内更新；选择音频或视频时弹出说明。「检查更新」通过原生层 `openUrl` 用系统浏览器打开 GitHub 发布页，应用本身不联网。
- 原生层只从 APK 内读取页面，拦截并拒绝所有外部请求。
- 支持分屏和小窗缩放：`resizeableActivity`，原生层把真实窗口尺寸传给页面重新计算 viewport。
- 播放时退到后台（或锁屏），`PlaybackService` 前台服务让播放继续，通知栏可暂停。

## 构建

不用 Gradle，`build.py` 依次调用 aapt2、javac、d8、zipalign、apksigner：

- JDK 17（Temurin）、build-tools 34、platform android-34，路径写在 `build.py` 顶部。
- 签名密钥不在仓库里。以后的版本必须用同一把密钥签名，否则用户无法覆盖安装。
- 网页来自电脑版目录，构建时在 `index.html` 里插入 `android.css` 和 `android.js`。

## 测试

`test/selftest.html` 在电脑浏览器里验证导入、曲库、归档、保存、续开上次曲目、zip 往返和音频拒收；`test/cdp.mjs` 是一个用 Edge 调试端口驱动页面和截图的小脚本。需要自备一个 `ready.fretflow`（带原声）和 `small.fretflow` 放在 `test/` 下，用 `python -m http.server` 提供。真机未实测。
