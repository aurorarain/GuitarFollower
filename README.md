# 弦境 FretFlow · GuitarFollower

扒谱跟练室，支持木吉他、钢琴、小提琴、尤克里里。导入一段音频或视频，本机分离声部、识别音符，按乐器生成六线谱、钢琴卷帘谱、小提琴指位谱或尤克里里四线谱，再配合指板与琴键动画、慢速循环和麦克风听弹来跟练。

![弦境封面](Film/弦境%20·%20封面.jpg)

Windows x64 · 安卓精简版 · 默认完全离线 · 轻薄本核显即可 · 可选用自己的 AI 密钥校对 · 软件内增量更新

## 功能

| 功能 | 说明 |
|---|---|
| 四种乐器 | 木吉他（三维指板）、钢琴（下落音符 + 双手指法）、小提琴（指位贴条 + 简谱 + 弓法）、尤克里里（四弦和弦图），各带一首精选练习曲 |
| 一键扒谱 | 导入本机音频或视频，选择要扒的乐器，完整歌曲先分离对应声部，再识别音高与起音，自动排出指法 |
| AI 校对（可选） | 填入自己的 OpenAI 兼容接口与密钥（DeepSeek、通义千问、Kimi、OpenAI、本机 Ollama 等），只发送谱面文字，复核调性、和弦与误识别音，确认后才写入 |
| 三维指法 | 模拟指板和完整三维木吉他，显示当前手位与下一手预告 |
| 多种练法 | 吉他与尤克里里：弹唱、指弹、单音；钢琴：双手、右手旋律、和弦伴奏；小提琴：旋律、双音 |
| 智能跟练 | 麦克风听弹，弹对继续，错音记入复练 |
| 难句训练 | 自动分段，A–B 循环，35%–150% 变速并保持音高，逐轮提速 |
| 自由改谱 | 改弦品、指法、节拍，同音换弦，「待核对」逐处对照原声 |
| 软件内更新 | 帮助 → 检查更新：从 GitHub Releases 只下载有变化的文件，逐个核对 SHA-256，重启后替换并备份旧文件；运行库或模型变化时提示下载完整版 |
| 导出 | PDF 谱、MIDI、MusicXML（钢琴双谱表、小提琴五线谱带指法、弦乐 TAB）、完整弦境工程 |
| 窗口与后台 | 自由缩放和贴边，点 × 可选最小化到托盘；托盘显示曲名与扒谱进度，键盘媒体键和任务栏缩略图按钮控制播放与切乐句；可一键添加桌面和开始菜单快捷方式 |

扒谱使用本地模型，复杂混音仍可能漏音或多音，需要人工校对。听弹已用乐器采样信号测试，尚未用实体乐器逐一实测。AI 校对只用本机模拟接口测试过。

## 下载使用

软件本体包含 Python 运行时、WebView2、FFmpeg 和识谱模型，合计约 1.3 GB，超过 Git 单文件上限，因此没有放进仓库。请到 Releases 下载便携版 ZIP：

**[FretFlow-2.1.0-Windows-x64-Portable.zip](https://github.com/aurorarain/GuitarFollower/releases/download/v2.1.0/FretFlow-2.1.0-Windows-x64-Portable.zip)**（约 619 MB，[发布页](https://github.com/aurorarain/GuitarFollower/releases/tag/v2.1.0)）

SHA-256：`ed7d4fbd063ba90a353b11c203506f6e0f53bc1794c40b21a3eafa7b84ab5304`

从 2.1 起，以后的版本在软件里点「?」→「检查更新」即可，只下载有变化的文件。发布页上的 `FretFlow-update.json`、`FretFlow-update.zip` 供软件内更新使用，不用手动下载。

右键「全部解压」，进入文件夹双击 `启动弦境.exe`。详细用法见 [使用说明](弦境便携版/使用说明.txt)。

### 安卓精简版

**[FretFlow-2.1.0-Android-Lite.zip](https://github.com/aurorarain/GuitarFollower/releases/download/v2.1.0/FretFlow-2.1.0-Android-Lite.zip)**（约 4.6 MB，同在 [v2.1.0 发布页](https://github.com/aurorarain/GuitarFollower/releases/tag/v2.1.0)）

SHA-256：`65875971bda6cea6c80159daf37fff1bd87b3628bb71f0733dbe9848b44f6eed`

压缩包里是 APK 和安装说明，安卓 7.0 及以上。和电脑版用同一套界面，内置曲、四种乐器的指板与键位、慢练循环、听弹跟练、改谱和导出都能用，支持分屏、小窗和后台播放。

- **不支持离线自动识别**：手机上不能把音频或视频扒成谱。请在电脑版扒好后「导出 → 弦境工程」，把 `.fretflow` 文件传到手机，在安卓版点「导入谱子」。也能导入 `score.json`。需要的人多的话，以后会接入 AI 在线识别。
- 不含 AI 校对。应用本身完全不联网；「?」→「检查更新」会在手机浏览器里打开发布页，下载新版本覆盖安装，曲库保留。
- 目前只在电脑浏览器里验证过页面和导入导出，还没有在真机上实测。源码和构建方法见 [Android/](Android/README.md)。

## 跟练资料

2.1 的三条竖屏跟练片（钢琴《City of Stars》、尤克里里《Can't Help Falling in Love》、小提琴《My Heart Will Go On》）录的是软件内置练习曲，制作脚本在 [Project/reels](Project/reels/制作说明.md)，成片没有放进仓库。

《流行的云》的跟练资料在 [Film/抖音版-流行的云/跟练资料](Film/抖音版-流行的云/跟练资料)：校订六线谱 PDF、可直接拖进弦境的 `.fretflow` 工程、MIDI 和 MusicXML。展示视频没有放进仓库。
## 仓库结构

```text
Project/                 构建、打包、测试和制片脚本
├── desktop/             C# WinForms + WebView2 桌面外壳（Launch.cs、Studio.cs、Updater.cs、Shell.cs）
├── model/               「暮汐」木吉他的参数化源码与 Sculta 工程
├── film/                展示片的渲染、剪辑、配乐与验片脚本
├── clouds/              《流行的云》实测片的全部生成脚本
├── reels/               2.0 多乐器竖屏跟练片的截图、配音、剪辑与验片脚本
├── test/                桌面回归与导出校验
├── checks/              发布校验记录
├── build.ps1            编译桌面主程序
└── portable.py          打包 ZIP 并核对解压副本
弦境便携版/
├── FretFlow/web/        界面、播放器、音准估计、四种乐器的排指与谱面、内置曲目
├── FretFlow/engine/     本地解码、分轨、音高识别、和声与分段（Python）
├── FretFlow/models/     notes.onnx（音符模型）
├── FretFlow/licenses/   第三方许可证
├── 练习素材/             练习曲 MP3 与可打印六线谱
└── 使用说明.txt
Android/                 安卓精简版：WebView 外壳、页面适配脚本、构建与发布脚本
Film/                    封面、发布文案、《流行的云》跟练资料
```

## 从源码构建

仓库只含源码和小文件。需要从 Release 的便携版 ZIP 中取回以下未入库的部分，放回 `弦境便携版/FretFlow/` 对应位置：

- `bin/ffmpeg.exe`
- `models/guitar.onnx`（HTDemucs 六分轨模型，吉他、钢琴等声部分离）
- `runtime/`（嵌入式 Python 与 VC++ 运行库）
- `WebView2/` 以及 `Microsoft.Web.WebView2.*.dll`、`WebView2Loader.dll`

然后在 `Project` 目录运行：

```powershell
.\build.ps1          # 用系统 csc.exe 编译 启动弦境.exe
```

需要 Windows 11 x64 和 .NET Framework 4.8。打包与验证流程见 [制作与验证](Project/制作与验证.md)，其中脚本里的 `D:\TestForAI\...` 是作者本机路径，换机器时请改成自己的路径。

《流行的云》实测片的复现说明见 [Project/clouds/制作说明.md](Project/clouds/制作说明.md)。整曲 WAV 和 40 份原始吉他采样没有入库，前者可由 `sound.py` 重新生成，后者来自 [Meta Steel Guitar v1.0.0](https://github.com/facebookincubator/Meta-open-sound/releases/tag/meta-steel-guitar-v1.0.0)，指纹见 `Project/clouds/checks/sample_sources.json`。

## 曲目与版权说明

- 内置《我不难过》为参考原曲调性自行编写的副歌练习段，不含商业录音。
- 《晚风来信》《木窗边的雨》《沿着海岸》为本项目编写的练习曲，曲名可能与其他作品重名。
- 《流行的云》为岸部真明作曲，本仓库中的是用钢弦吉他采样自行编排的纯木吉他版本，仅用于演示软件，未获得原曲的传播授权。
- 钢琴《City of Stars》（Justin Hurwitz）、尤克里里《Can't Help Falling in Love》（Weiss、Peretti、Creatore）、小提琴《My Heart Will Go On》（James Horner）为弦境的练习改编，旋律参考公开字母谱，不含商业录音，未获原曲传播授权。
- 钢琴与小提琴示范音色来自 VSCO 2 社区版（tonejs-instruments 整理，CC BY 3.0）。
- 软件制作有 AI 辅助。

## 许可证

作者尚未指定本项目自有代码的开源许可证，保留所有权利。第三方组件（Basic Pitch、HTDemucs、FFmpeg、FluidR3、VSCO 2 CE、Three.js、WebView2 等）各自的许可见 [FretFlow/licenses](弦境便携版/FretFlow/licenses)。
