# 弦境 FretFlow 2.2.0 · 安卓精简版

使用 Windows 版同一套乐器、播放器、曲库和谱面代码。手机竖屏将工具栏与播放控件分行。打开曲库里的《一爪定拍》可选五个声部，切换五件合奏、留出当前声部的乐队伴奏和独奏示范。鼓垫跟练无需麦克风。

- 支持导入 `.fretflow` 和 `score.json`，验证工程内容和 ZIP 校验值。曲库与音轨保存在 IndexedDB。页面拦截对录音虚拟地址的请求，直接读取本地数据。
- 导出文件保存到「下载/弦境」，PDF 调用系统打印。分屏、小窗由原生层传递可用尺寸，后台播放由 PlaybackService 管理。
- **不支持离线自动识别或 AI 校对**。如需处理音频，请先在 Windows 版导出工程。用户需要时，后续会评估在线 AI 识别。练习内容随包提供，「检查更新」通过外部浏览器打开 GitHub 发布页，手动下载更新。

## 构建

在 Windows 上准备 Python、Pillow、Temurin JDK 17、Android Build Tools 34 和 platform android-34。运行 `python -B -X utf8 Android/build.py`。脚本依次调用 aapt2、javac、d8、zipalign 与 apksigner，无需 Gradle。

- `FRETFLOW_ANDROID_TOOLS` 下放置 `jdk/<JDK目录>/bin`、`bt/android-14`、`pf/android-34/android.jar`。
- `FRETFLOW_ANDROID_WORK` 指向独立构建目录，输出为 `out/FretFlow-Lite.apk`。脚本会清空这个目录下的 build 子目录。
- `FRETFLOW_KEYS` 指向已有的私有签名目录。密钥及其口令不入库，覆盖安装必须沿用同一证书。当前包名为 `com.fretflow.lite`，versionCode 3，minSdk 24，targetSdk 34。
- APK 与安装说明、第三方许可一起打包为 `FretFlow-2.2.0-Android-Lite.zip`，与 Windows 便携包放在同一个 Release 中。

## 验证

```powershell
python -B -X utf8 Android/test/mobile.py <签名APK> <带原声和分轨的工程> <五份分谱所在目录> <测试输出目录>
```

测试脚本从 APK 解出实际页面，使用独立的无头 Edge 和 Node.js 驱动测试，退出后清理临时配置。2.2.0 的 [41 项检查](../Project/checks/android.json) 覆盖五种窗口尺寸、触控点鼓、乐队播放、工程往返、曲库与手动更新入口。签名 v2、v3、对齐及与 2.1.0 的证书一致性另行核对。尚未使用安卓真机或模拟器验证安装、原生权限、系统打印与后台行为。
