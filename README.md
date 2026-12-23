# 弦境 FretFlow

**五件乐器，一首歌里轮流当主角。** 选木吉他、钢琴、小提琴、尤克里里或架子鼓，在曲库打开原创器乐曲《一爪定拍》。先听五件合奏，再切到「乐队伴奏」，让出自己的声部。换声部时可以接着练同一小节。

## 下载 2.2.0

| 平台 | 2026-12-23 发布 | 大小 |
| --- | --- | ---: |
| Windows x64 便携版 | [FretFlow-2.2.0-Windows-x64-Portable.zip](https://github.com/aurorarain/GuitarFollower/releases/download/v2.2.0/FretFlow-2.2.0-Windows-x64-Portable.zip) | 619.70 MiB |
| 安卓精简版 | [FretFlow-2.2.0-Android-Lite.zip](https://github.com/aurorarain/GuitarFollower/releases/download/v2.2.0/FretFlow-2.2.0-Android-Lite.zip) | 4.74 MiB |

[版本说明与全部附件](https://github.com/aurorarain/GuitarFollower/releases/tag/v2.2.0) · [Windows 使用说明](弦境便携版/使用说明.txt) · [安卓安装说明](Android/安装说明.txt)

- **Windows** 请先全部解压，再运行 `启动弦境.exe`。已有 2.1 的用户可点「? → 检查更新」。核心组件相同时，下载不含核心组件的更新包（本次约 13.16 MiB），核验后只替换变化文件并备份旧文件。核心不匹配时请下载完整 ZIP。两个 `FretFlow-update` 附件由程序读取。
- **安卓 7.0 及以上** 解压后安装 APK。沿用 2.1.0 签名，升级前建议先导出重要曲谱。点「? → 检查更新 → 打开发布页」在系统浏览器里手动下载更新。建议使用较新的系统 WebView。

<details>
<summary>下载校验值（SHA-256）</summary>

- Windows `3b47090a682d491ede8406ebbf046d28a5fe14c0ac13d1534f9a8356676a5039`
- 安卓 `e412df90a9a0c0d4e960cc5ddc13865e9985a484d3292d6a7891d5cb80145950`

</details>

## 跟练

1. 在曲库的「一爪定拍 · 五件合奏」中选择声部。这首曲子共 32 小节，E 小调、4/4 拍、122.5 BPM。开头两小节只有架子鼓。木吉他从第 3 小节进，尤克里里在反拍扫弦，钢琴和小提琴接着加入。
2. 在波形上拖出循环段，先降到 75% 速度。选「五件合奏」听配合，选「乐队伴奏」自己上，选示范只听当前声部。试试第 16 小节的五下鼓点和最后四小节的齐奏。
3. 练架子鼓可只看鼓身或镲片。点「敲击跟练」，按屏幕鼓垫或字母键敲齐当前一组后再前进，敲错可复练。无需麦克风，练习判断鼓件与顺序，不评价击打时差。八件鼓镲各有两档力度采样。
4. 其他乐器可用麦克风听弹。木吉他有三维指板，钢琴用下落音符和双手指法，小提琴提供指位与弓法，尤克里里带四弦和弦图。支持分段、逐轮提速、35%–150% 变速、改谱和撤销。

| 能力 | Windows | 安卓精简版 |
| --- | --- | --- |
| 内置五件合奏、分练、改谱 | 支持 | 支持，手机竖屏独立布局 |
| 导入已有谱面 | 弦境工程 `.fretflow` | `.fretflow` 或 `score.json` |
| 从音频或视频自动扒谱 | 支持本机离线识别，可先分离声部 | **不支持离线自动识别** |
| AI 校对 | 可选，使用自己的 OpenAI 兼容接口，仅发送谱面文字 | 暂不支持 |
| 更新 | 从 GitHub 检查，可选择启动时检查 | 用外部浏览器打开 GitHub 发布页 |
| 后台 | 可缩到托盘，支持媒体键、任务栏控制 | 支持分屏和后台播放，具体行为受系统限制 |

**扒鼓** 时选「架子鼓」。完整歌曲先分出鼓轨，再根据起音和频带能量生成鼓谱初稿。镲片暂时都记作闭踩镲。请对照原声修改鼓件、力度和时间，尤其留意密集连击和多个鼓件重叠的位置。AI 校对只适用于导入的有音高乐谱，不用于鼓谱或内置练习曲。

两端都能导出工程、文本谱、MIDI、MusicXML 和 PDF（安卓通过系统打印）。鼓谱 MIDI 使用通道 10，MusicXML 使用无固定音高打击乐记谱。把 Windows 导出的工程传到手机，点「导入谱子」即可带上已有的录音、分轨和伴奏。后续会根据需求评估安卓 AI 在线识别。

桌面回归使用离屏 WebView2、采样信号和本地模拟 AI 接口。安卓在签名 APK 解出的页面上做了 41 项无头浏览器检查，尚未用真机或模拟器验证原生功能。详见[验证记录](Project/checks/portable-test.json)和[构建说明](Project/制作与验证.md)。

![弦境封面](Film/弦境%20·%20封面.jpg)

## 跟练资料

《一爪定拍》五份分谱随两端内置。分谱、合奏混音、离屏拍摄和验片脚本见 [Project/reels/paw](Project/reels/paw/制作说明.md)。软件包与仓库均不含本期短视频原片和成片。

2.1 的三条竖屏跟练片（钢琴《City of Stars》、尤克里里《Can't Help Falling in Love》、小提琴《My Heart Will Go On》）录的是软件内置练习曲，制作脚本在 [Project/reels](Project/reels/制作说明.md)，成片没有放进仓库。

《流行的云》的跟练资料在 [Film/抖音版-流行的云/跟练资料](Film/抖音版-流行的云/跟练资料)：校订六线谱 PDF、可直接拖进弦境的 `.fretflow` 工程、MIDI 和 MusicXML。展示视频没有放进仓库。

## 仓库结构

```text
Project/                 构建、打包、测试和制片脚本
├── desktop/             C# WinForms + WebView2 桌面外壳（Launch.cs、Studio.cs、Updater.cs、Shell.cs）
├── model/               「暮汐」木吉他的参数化源码与 Sculta 工程
├── film/                展示片的渲染、剪辑、配乐与验片脚本
├── clouds/              《流行的云》实测片的全部生成脚本
├── reels/               多乐器竖屏跟练片的乐谱、配乐、剪辑与验片脚本
├── test/                桌面回归与导出校验
├── checks/              发布校验记录
├── build.ps1            编译桌面主程序
└── portable.py          打包 ZIP 并核对解压副本
弦境便携版/
├── FretFlow/web/        界面、播放器、音准估计、五种乐器的谱面、排指与鼓组、内置曲目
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
- 《一爪定拍》为弦境原创器乐练习曲。鼓组采用 Karoryfer Big Rusty Drums（Audizer 整理，CC0），尤克里里沿用尼龙弦采样。
- 软件制作与原创编配有 AI 辅助。

## 许可证

作者尚未指定本项目自有代码的开源许可证，保留所有权利。第三方组件（Basic Pitch、HTDemucs、FFmpeg、FluidR3、VSCO 2 CE、Three.js、WebView2 等）各自的许可见 [FretFlow/licenses](弦境便携版/FretFlow/licenses)。
