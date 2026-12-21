# 弦境 FretFlow · GuitarFollower

木吉他离线练习室。导入一段音频或视频，本机自动分离吉他、识别音符、生成六线谱，再配合三维指板、慢速循环和麦克风听弹来跟练。

![弦境封面](Film/弦境%20·%20封面.jpg)

Windows x64 · 完全离线 · 不上传任何文件

## 功能

| 功能 | 说明 |
|---|---|
| 一键扒谱 | 导入本机音频或视频，完整歌曲先分离吉他，再识别音高与起音，自动排出弦和品 |
| 三维指法 | 模拟指板和完整三维木吉他，显示当前手位与下一手预告 |
| 三种练法 | 弹唱、指弹、单音 |
| 智能跟练 | 麦克风听弹，弹对继续，错音记入复练 |
| 难句训练 | 自动分段，A–B 循环，35%–150% 变速并保持音高，逐轮提速 |
| 自由改谱 | 改弦品、指法、节拍，同音换弦，「待核对」逐处对照原声 |
| 导出 | PDF 六线谱、MIDI、MusicXML、完整弦境工程 |

扒谱使用本地模型，复杂混音仍可能漏音或多音，需要人工校对。听弹已用吉他采样信号测试，尚未用实体吉他逐一实测。

## 下载使用

软件本体包含 Python 运行时、WebView2、FFmpeg 和识谱模型，合计约 1.3 GB，超过 Git 单文件上限，因此没有放进仓库。请到 Releases 下载便携版 ZIP：

**[FretFlow-1.0-Windows-x64-Portable.zip](https://github.com/aurorarain/GuitarFollower/releases/download/v1.0/FretFlow-1.0-Windows-x64-Portable.zip)**（约 616 MB，[发布页](https://github.com/aurorarain/GuitarFollower/releases/tag/v1.0)）

SHA-256：`eb2a01ce788951866306fdbd614390d3da3b2e784a7bd0e1b2f21bbb5c8fb34a`

右键「全部解压」，进入文件夹双击 `启动弦境.exe`。详细用法见 [使用说明](弦境便携版/使用说明.txt)。

## 跟练资料

《流行的云》的跟练资料在 [Film/抖音版-流行的云/跟练资料](Film/抖音版-流行的云/跟练资料)：校订六线谱 PDF、可直接拖进弦境的 `.fretflow` 工程、MIDI 和 MusicXML。展示视频没有放进仓库。
## 仓库结构

```text
Project/                 构建、打包、测试和制片脚本
├── desktop/             C# WinForms + WebView2 桌面外壳（Launch.cs、Studio.cs）
├── model/               「暮汐」木吉他的参数化源码与 Sculta 工程
├── film/                展示片的渲染、剪辑、配乐与验片脚本
├── clouds/              《流行的云》实测片的全部生成脚本
├── test/                桌面回归与导出校验
├── checks/              发布校验记录
├── build.ps1            编译桌面主程序
└── portable.py          打包 ZIP 并核对解压副本
弦境便携版/
├── FretFlow/web/        界面、播放器、音准估计、排指、乐谱、内置曲目
├── FretFlow/engine/     本地解码、分轨、音高识别、和声与分段（Python）
├── FretFlow/models/     notes.onnx（音符模型）
├── FretFlow/licenses/   第三方许可证
├── 练习素材/             练习曲 MP3 与可打印六线谱
└── 使用说明.txt
Film/                    封面、发布文案、《流行的云》跟练资料
```

## 从源码构建

仓库只含源码和小文件。需要从 Release 的便携版 ZIP 中取回以下未入库的部分，放回 `弦境便携版/FretFlow/` 对应位置：

- `bin/ffmpeg.exe`
- `models/guitar.onnx`（吉他分轨模型）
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
- 软件制作有 AI 辅助。

## 许可证

作者尚未指定本项目自有代码的开源许可证，保留所有权利。第三方组件（Basic Pitch、HTDemucs、FFmpeg、FluidR3、Three.js、WebView2 等）各自的许可见 [FretFlow/licenses](弦境便携版/FretFlow/licenses)。
